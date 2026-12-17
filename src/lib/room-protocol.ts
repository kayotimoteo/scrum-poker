import type { RoomSnapshot } from "../domain/snapshot"

export const HEARTBEAT_INTERVAL_MS = 15_000
export const HEARTBEAT_TIMEOUT_MS = 35_000

export type MissingRoomReason = "room-lost" | "room-expired"

export type RoomEvents = {
  snapshot: RoomSnapshot
  "heartbeat": Record<string, never>
  "room-lost": Record<string, never>
  "room-expired": Record<string, never>
}

export type RoomMessage = {
  [Event in keyof RoomEvents]: { event: Event; data: RoomEvents[Event] }
}[keyof RoomEvents]

// Public WebSocket query parameter used by deployed clients.
export const DEVICE_QUERY_PARAMETER = "aparelho"
