import { deckCards, normalizeRoomCode, type Deck, type Vote } from "./deck-code"

export type Role = "Voter" | "Spectator"

export interface Participant {
  readonly deviceId: string
  readonly name: string
  readonly role: Role
  readonly vote: Vote | null
  readonly hasQuestion: boolean
  readonly away: boolean
  readonly connected: boolean
  readonly seenAt: number
}

interface Round {
  readonly id: string
  readonly revealed: boolean
}

/** A snapshot of a round at the moment it was revealed. */
export interface RevealedRound {
  readonly id: string
  readonly topic: string
  readonly deck: Deck
  readonly revealedAt: number
  readonly votes: readonly { readonly deviceId: string; readonly name: string; readonly vote: Vote }[]
}

export interface Room {
  readonly code: string
  readonly name: string
  readonly deck: Deck
  readonly topic: string
  readonly round: Round
  readonly participants: readonly Participant[]
  readonly lastActionAt: number
  readonly recentActions: readonly string[]
  /** Revealed rounds, oldest first. */
  readonly history: readonly RevealedRound[]
}

export interface RoomData {
  code: string
  name: string
  deck: Deck
  topic: string
  /** A new, unique ID each time a room is created or recreated. */
  roundId: string
}

export type Command =
  | { kind: "join"; name: string; role: Role }
  | { kind: "leave" }
  | { kind: "remove"; targetId: string }
  | { kind: "rename"; name: string }
  | { kind: "changeRole"; role: Role }
  | { kind: "vote"; vote: Vote }
  | { kind: "clearVote" }
  | { kind: "toggleQuestion" }
  | { kind: "toggleAway" }
  | { kind: "reveal" }
  | { kind: "newRound" }
  | { kind: "changeTopic"; topic: string }
  | { kind: "changeDeck"; deck: Deck }

export type RoomAction = Command & {
  /** Unique action ID within the room. A new round uses the ID of the action that opened it. */
  readonly id: string
  readonly deviceId: string
  readonly roundId: string
}

const RECENT_ACTION_LIMIT = 256
const HISTORY_LIMIT = 30
export const ROOM_EXPIRATION_MS = 12 * 60 * 60 * 1_000

/** Create an empty room. Timestamps are in milliseconds. */
export function recreateRoom(data: RoomData, now: number): Room {
  const code = normalizeRoomCode(data.code)
  if (code === null) throw new Error("Invalid room code")

  return {
    code,
    name: data.name,
    deck: data.deck,
    topic: data.topic,
    round: { id: data.roundId, revealed: false },
    participants: [],
    lastActionAt: now,
    recentActions: [],
    history: [],
  }
}

function updateParticipant(room: Room, updated: Participant): Room {
  return {
    ...room,
    participants: room.participants.map((p) => p.deviceId === updated.deviceId ? updated : p),
  }
}

function removeParticipant(room: Room, deviceId: string): Room {
  const participants = room.participants.filter((p) => p.deviceId !== deviceId)
  return participants.length === room.participants.length ? room : { ...room, participants }
}

function openRound(room: Room, id: string, deck: Deck): Room {
  return {
    ...room,
    deck,
    round: { id, revealed: false },
    participants: room.participants.map((p) => ({ ...p, vote: null, hasQuestion: false })),
  }
}

function revealRound(room: Room, now: number): Room {
  const votes = room.participants.flatMap(({ deviceId, name, vote }) =>
    vote === null ? [] : [{ deviceId, name, vote }],
  )
  const record: RevealedRound = {
    id: room.round.id, topic: room.topic, deck: room.deck, revealedAt: now, votes,
  }
  return {
    ...room,
    round: { ...room.round, revealed: true },
    history: [...room.history.slice(1 - HISTORY_LIMIT), record],
  }
}

function execute(room: Room, action: RoomAction, participant: Participant, now: number): Room {
  const voter = participant.role === "Voter"
  const votingOpen = voter && !room.round.revealed
  switch (action.kind) {
    case "join":
      return updateParticipant(room, { ...participant, connected: true, seenAt: now })
    case "leave":
      return removeParticipant(room, action.deviceId)
    case "remove":
      return removeParticipant(room, action.targetId)
    case "rename":
      return updateParticipant(room, { ...participant, name: action.name })
    case "changeRole":
      return action.role === participant.role ? room : updateParticipant(room, {
        ...participant, role: action.role, vote: null, hasQuestion: false, away: false,
      })
    case "vote":
      return votingOpen && deckCards(room.deck).includes(action.vote)
        ? updateParticipant(room, { ...participant, vote: action.vote, hasQuestion: false })
        : room
    case "clearVote":
      return votingOpen && participant.vote !== null
        ? updateParticipant(room, { ...participant, vote: null })
        : room
    case "toggleQuestion":
      return votingOpen
        ? updateParticipant(room, { ...participant, hasQuestion: !participant.hasQuestion })
        : room
    case "toggleAway":
      return voter
        ? updateParticipant(room, { ...participant, away: !participant.away })
        : room
    case "reveal":
      return voter || room.round.revealed ? room : revealRound(room, now)
    case "newRound":
      return voter ? room : openRound(room, action.id, room.deck)
    case "changeTopic":
      return voter ? room : { ...room, topic: action.topic }
    case "changeDeck":
      return voter || action.deck === room.deck ? room : openRound(room, action.id, action.deck)
  }
}

export function hasRoomExpired(room: Room, now: number): boolean {
  return now - room.lastActionAt >= ROOM_EXPIRATION_MS
}

/** Update device presence without extending the room's lifetime. */
export function recordConnection(room: Room, deviceId: string, connected: boolean, now: number): Room {
  if (hasRoomExpired(room, now)) return room
  const participant = room.participants.find((p) => p.deviceId === deviceId)
  if (!participant || participant.connected === connected) return room
  return updateParticipant(room, { ...participant, connected, seenAt: now })
}

/**
 * Apply a command without mutating the room. Rejected participant commands
 * enter the deduplication window without extending the room's lifetime.
 */
export function apply(room: Room, action: RoomAction, now: number): Room {
  if (hasRoomExpired(room, now) || room.recentActions.includes(action.id)) return room

  const participant = room.participants.find((p) => p.deviceId === action.deviceId)
  if (!participant && action.kind !== "join") return room

  let updatedRoom = room
  if (participant) {
    if (action.kind === "join" || action.roundId === room.round.id) {
      updatedRoom = execute(room, action, participant, now)
    }
  } else if (action.kind === "join") {
    updatedRoom = {
      ...room,
      participants: [...room.participants, {
        deviceId: action.deviceId,
        name: action.name,
        role: action.role,
        vote: null,
        hasQuestion: false,
        away: false,
        connected: true,
        seenAt: now,
      }],
    }
  }

  return {
    ...updatedRoom,
    lastActionAt: updatedRoom === room ? room.lastActionAt : now,
    recentActions: [...room.recentActions.slice(1 - RECENT_ACTION_LIMIT), action.id],
  }
}
