import { createStore } from "zustand/vanilla"
import { deckCards, normalizeRoomCode, type Vote } from "../domain/deck-code"
import type { RoomAction, Command, Role } from "../domain/room"
import type { RoomSnapshot } from "../domain/snapshot"
import type { connect, RoomConnectionStatus } from "./connect-room"
import type { RoomActionRequest, JoinRoomRequest, RecreateRoomRequest } from "./room-functions"
import type { prefs } from "./prefs"
import type { MissingRoomReason } from "./room-protocol"

export interface RoomTransport {
  connect: typeof connect
  join: (data: JoinRoomRequest) => Promise<
    { status: "ok"; snapshot: RoomSnapshot } | { status: MissingRoomReason }
  >
  sendAction: (data: RoomActionRequest) => Promise<{ status: "ok"; leftRoom?: boolean } | { status: MissingRoomReason }>
  recreateRoom: (data: RecreateRoomRequest) => Promise<
    { status: "ok"; code: string; roundId: string } | { status: "room-expired" }
  >
}

type JoinIdentity = { name: string; role: Role }

export function directJoin({ name, role }: JoinIdentity) {
  return name.trim()
    ? { kind: "direct" as const, identity: { name: name.trim(), role } }
    : { kind: "form" as const }
}

interface RoomState {
  snapshot: RoomSnapshot | null
  status: RoomConnectionStatus
  optimisticVote: Vote | null | undefined
  entry: "direct" | "form" | null
  roomLost: boolean
  roomExpired: boolean
  open: (code: string, expired?: boolean) => () => void
  joinAs: (identity: JoinIdentity) => void
  send: (command: Exclude<Command, { kind: "join" }>) => Promise<void>
}

const initialRoom = {
  snapshot: null,
  status: "connecting",
  optimisticVote: undefined,
  entry: null,
  roomLost: false,
  roomExpired: false,
} satisfies Partial<RoomState>

type Session = {
  code: string
  deviceId: string
  close?: () => void
  cancelRetry?: () => void
  version: number
  joined: boolean
  joining: boolean
  online: boolean
}

export function createRoomStore(preferences: typeof prefs, transport: RoomTransport) {
  return createStore<RoomState>((set, get) => {
    let session: Session | undefined
    let sending: Promise<void> | undefined

    function processQueue() {
      if (!sending) {
        sending = Promise.resolve().then(async () => {
          try {
            await drainQueue()
          } finally {
            sending = undefined
            // A new connection may have opened while the previous send was finishing.
            if (nextQueuedAction()) void processQueue()
          }
        })
      }
      return sending
    }

    function nextQueuedAction() {
      const current = session
      if (!current?.joined || !current.online) return
      const pending = preferences.getState().queue.find(({ code, action }) =>
        code === current.code && action.deviceId === current.deviceId,
      )
      if (pending) return { current, pending }
    }

    async function drainQueue() {
      for (let nextAction = nextQueuedAction(); nextAction; nextAction = nextQueuedAction()) {
        const { current, pending } = nextAction
        const version = current.version
        let response
        try {
          response = await transport.sendAction(pending)
        } catch {
          if (session === current && current.version === version) retry(current)
          return
        }
        if (response.status !== "ok") {
          if (session === current && current.version === version) handleMissingRoom(current, response.status)
          return
        }
        const currentPrefs = preferences.getState()
        currentPrefs.update({
          queue: currentPrefs.queue.filter(({ action }) => action.id !== pending.action.id),
          ...(response.leftRoom && currentPrefs.lastRoom?.code === pending.code
            ? { lastRoom: null } : {}),
        })
      }
    }

    function closeConnection(current: Session) {
      current.version++
      current.online = false
      current.joining = false
      current.close?.()
      current.cancelRetry?.()
      current.close = undefined
      current.cancelRetry = undefined
    }

    function rememberRoom(current: Session) {
      const snapshot = get().snapshot
      if (!snapshot?.participants.some((p) => p.deviceId === current.deviceId)) return
      const { code, name, deck, topic } = snapshot
      const { lastRoom, update } = preferences.getState()
      if (lastRoom?.code === code && lastRoom.name === name &&
          lastRoom.deck === deck && lastRoom.topic === topic) return
      update({ lastRoom: { code, name, deck, topic } })
    }

    function expireRoom(current: Session) {
      closeConnection(current)
      current.joined = false
      const { lastRoom, queue, update } = preferences.getState()
      update({
        queue: queue.filter(({ code }) => code !== current.code),
        ...(lastRoom?.code === current.code ? { lastRoom: null } : {}),
      })
      set({ ...initialRoom, roomExpired: true })
    }

    function handleMissingRoom(current: Session, reason: MissingRoomReason) {
      if (reason === "room-expired") expireRoom(current)
      else void recover(current)
    }

    function retry(current: Session) {
      closeConnection(current)
      set({ status: "reconnecting" })
      const timer = setTimeout(() => connect(current), 1_000)
      current.cancelRetry = () => clearTimeout(timer)
    }

    async function recover(current: Session) {
      closeConnection(current)
      current.joined = false
      set({ status: "reconnecting", snapshot: null, optimisticVote: undefined })
      const data = preferences.getState().lastRoom
      if (data?.code !== current.code) {
        set({ roomLost: true })
        return
      }
      const version = current.version
      const isCurrent = () => session === current && current.version === version
      try {
        const recreation = await transport.recreateRoom(data)
        if (!isCurrent()) return
        if (recreation.status === "room-expired") {
          expireRoom(current)
          return
        }
        const response = await requestJoin(current, recreation.roundId)
        if (!isCurrent()) return
        if (response.status === "ok") {
          current.joined = true
          connect(current)
        } else if (response.status === "room-expired") {
          expireRoom(current)
        } else {
          retry(current)
        }
      } catch {
        if (isCurrent()) retry(current)
      }
    }

    function requestJoin(current: Session, roundId: string) {
      const { name, role } = preferences.getState()
      return transport.join({
        code: current.code, deviceId: current.deviceId, id: crypto.randomUUID(),
        roundId, name: name.trim(), role,
      })
    }

    async function joinSession(current: Session, roundId: string) {
      current.joining = true
      const version = current.version
      const snapshotInicial = get().snapshot
      try {
        const response = await requestJoin(current, roundId)
        if (session !== current || current.version !== version) return
        current.joining = false
        if (response.status !== "ok") {
          handleMissingRoom(current, response.status)
          return
        }
        current.joined = true
        if (current.online) {
          // The join response can arrive before the WebSocket snapshot.
          if (get().snapshot === snapshotInicial) set({ snapshot: response.snapshot })
          rememberRoom(current)
          set({ status: "connected" })
          void processQueue()
        }
      } catch {
        if (session === current && current.version === version) retry(current)
      }
    }

    function connect(current: Session) {
      const version = ++current.version
      const isCurrent = () => session === current && current.version === version
      const close = transport.connect(current.code, current.deviceId, (snapshot) => {
        if (!isCurrent()) return
        current.online = true
        set({ snapshot, optimisticVote: undefined })
        if (current.joined) {
          rememberRoom(current)
          set({ status: "connected" })
          void processQueue()
        } else if (!current.joining) {
          void joinSession(current, snapshot.round.id)
        }
      }, (status) => {
        if (!isCurrent() || status === "connected") return
        current.online = false
        if (status === "reconnecting") set({ status })
      }, {
        onRoomLost: () => { if (isCurrent()) void recover(current) },
        onRoomExpired: () => { if (isCurrent()) expireRoom(current) },
      })
      if (isCurrent()) current.close = close
      else close()
    }

    return {
      ...initialRoom,
      open: (code, expired) => {
        if (session) closeConnection(session)
        session = undefined
        const canonical = normalizeRoomCode(code)
        if (!canonical) {
          set({ ...initialRoom, roomLost: true })
          return () => {}
        }
        const current: Session = {
          code: canonical, deviceId: preferences.getState().initialize(),
          version: 0, joined: false, joining: false, online: false,
        }
        session = current
        const entry = directJoin(preferences.getState())
        if (expired) {
          expireRoom(current)
        } else {
          set({ ...initialRoom, entry: entry.kind })
          if (entry.kind === "direct") connect(current)
        }
        return () => {
          if (session !== current) return
          session = undefined
          closeConnection(current)
          set(initialRoom)
        }
      },
      joinAs: (identity) => {
        const entry = directJoin(identity)
        if (!session || get().entry !== "form" || entry.kind !== "direct") return
        preferences.getState().update(entry.identity)
        set({ entry: "direct" })
        connect(session)
      },
      send: async (command) => {
        const current = session
        const snapshot = get().snapshot
        if (!current?.joined || !snapshot) return
        const participant = snapshot.participants.find((p) => p.deviceId === current.deviceId)
        if (!participant) return
        if (command.kind === "rename" && !command.name.trim()) return
        const action: RoomAction = {
          ...command, id: crypto.randomUUID(), roundId: snapshot.round.id, deviceId: current.deviceId,
        }
        const { queue, update } = preferences.getState()
        update({
          queue: [...queue, { code: current.code, action }],
          ...(action.kind === "rename" ? { name: action.name.trim() } : {}),
          ...(action.kind === "changeRole" ? { role: action.role } : {}),
        })
        if (participant.role === "Voter" && !snapshot.round.revealed) {
          if (action.kind === "vote" && deckCards(snapshot.deck).includes(action.vote)) {
            set({ optimisticVote: action.vote })
          } else if (action.kind === "clearVote") {
            set({ optimisticVote: null })
          }
        }
        if (current.online) await processQueue()
      },
    }
  })
}
