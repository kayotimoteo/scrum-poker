import { decodeRoomData, type Wire } from "./room-compatibility"
import type { RoomSnapshot } from "../domain/snapshot"
import { HEARTBEAT_INTERVAL_MS, HEARTBEAT_TIMEOUT_MS, DEVICE_QUERY_PARAMETER, type RoomMessage } from "./room-protocol"

export type RoomConnectionStatus = "connecting" | "connected" | "reconnecting"

type RoomSocket = Pick<EventTarget, "addEventListener"> & Pick<WebSocket, "send" | "close">

export interface RoomConnectionOptions {
  createSocket?: (path: string) => RoomSocket
  schedule?: (ms: number, execute: () => void) => () => void
  browserWindow?: Pick<Window, "addEventListener" | "removeEventListener">
  documentElement?: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">
  /** The caller can recreate the room and open a new connection. */
  onRoomLost?: () => void
  onRoomExpired?: () => void
}

/** How long to wait for a pong after returning to the tab. */
const PROBE_TIMEOUT_MS = 3_000

function openWebSocket(path: string): WebSocket {
  return new WebSocket(new URL(path, location.origin.replace(/^http/, "ws")))
}

export function connect(
  code: string,
  deviceId: string,
  onSnapshot: (snapshot: RoomSnapshot) => void,
  onStatus: (status: RoomConnectionStatus) => void,
  {
    createSocket = openWebSocket,
    schedule = (ms, execute) => {
      const timer = setTimeout(execute, ms)
      return () => clearTimeout(timer)
    },
    browserWindow = window,
    documentElement = document,
    onRoomLost,
    onRoomExpired,
  }: RoomConnectionOptions = {},
): () => void {
  const query = new URLSearchParams({ [DEVICE_QUERY_PARAMETER]: deviceId })
  // Keep the deployed WebSocket endpoint for existing clients.
  const path = `/api/salas/${encodeURIComponent(code)}/eventos?${query}`
  let socket: RoomSocket | undefined
  let openSocket = false
  let clearDeadline: (() => void) | undefined
  let stopHeartbeat: (() => void) | undefined
  let status: RoomConnectionStatus | undefined
  let closed = false

  function updateStatus(nextValue: RoomConnectionStatus) {
    if (status === nextValue) return
    status = nextValue
    onStatus(nextValue)
  }

  function releaseSocket() {
    clearDeadline?.()
    stopHeartbeat?.()
    clearDeadline = undefined
    stopHeartbeat = undefined
    const previous = socket
    socket = undefined
    openSocket = false
    try {
      previous?.close()
    } catch {
      // The socket has already closed.
    }
  }

  function armTimeout() {
    clearDeadline?.()
    clearDeadline = schedule(HEARTBEAT_TIMEOUT_MS, reconnect)
  }

  /** The runtime replies with "pong" without waking the room. */
  function pulse(current: RoomSocket) {
    stopHeartbeat = schedule(HEARTBEAT_INTERVAL_MS, () => {
      if (socket !== current) return
      try {
        current.send("ping")
      } catch {
        // The close handler will reconnect.
      }
      pulse(current)
    })
  }

  function receive(current: RoomSocket, message: RoomMessage) {
    switch (message.event) {
      case "snapshot":
        updateStatus("connected")
        // onStatus may have closed or replaced the connection.
        if (socket === current) onSnapshot(message.data)
        return
      case "heartbeat":
        armTimeout()
        return
      case "room-lost":
        close()
        updateStatus("reconnecting")
        onRoomLost?.()
        return
      case "room-expired":
        close()
        onRoomExpired?.()
        return
    }
  }

  function open() {
    if (closed || socket) return
    const current = createSocket(path)
    socket = current
    current.addEventListener("open", () => {
      if (socket === current) {
        openSocket = true
        pulse(current)
      }
    })
    current.addEventListener("message", (event) => {
      if (socket !== current || !(event instanceof MessageEvent) || typeof event.data !== "string") return
      if (event.data === "pong") {
        armTimeout()
        return
      }
      receive(current, decodeRoomData(JSON.parse(event.data) as Wire<RoomMessage>))
    })
    current.addEventListener("close", () => {
      if (socket !== current) return
      releaseSocket()
      clearDeadline = schedule(1_000, open)
      updateStatus("reconnecting")
    })
    armTimeout()
  }

  function reconnect() {
    if (closed) return
    releaseSocket()
    updateStatus("reconnecting")
    open()
  }

  /**
   * Probe the connection when the tab becomes visible again.
   * Reconnect if the socket fails to respond promptly.
   */
  function probe() {
    const current = socket
    if (closed || !current || !openSocket) return reconnect()
    try {
      current.send("ping")
    } catch {
      return reconnect()
    }
    clearDeadline?.()
    clearDeadline = schedule(PROBE_TIMEOUT_MS, reconnect)
  }

  function onVisibilityChange() {
    if (documentElement.visibilityState === "visible") probe()
  }

  function onPageShow(event: PageTransitionEvent) {
    if (event.persisted) reconnect()
  }

  function close() {
    if (closed) return
    closed = true
    releaseSocket()
    documentElement.removeEventListener("visibilitychange", onVisibilityChange)
    browserWindow.removeEventListener("online", reconnect)
    browserWindow.removeEventListener("pageshow", onPageShow)
  }

  documentElement.addEventListener("visibilitychange", onVisibilityChange)
  browserWindow.addEventListener("online", reconnect)
  browserWindow.addEventListener("pageshow", onPageShow)
  updateStatus("connecting")
  open()
  return close
}
