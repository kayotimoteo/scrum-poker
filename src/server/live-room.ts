import { decodeRoomData, encodeRoomData, type Wire } from "../lib/room-compatibility"
import {
  apply, ROOM_EXPIRATION_MS, recreateRoom, recordConnection, hasRoomExpired,
  type RoomAction, type RoomData, type Room,
} from "../domain/room"
import { projectRoom, DISCONNECT_GRACE_MS } from "../domain/snapshot"
import type { RoomEvents, MissingRoomReason } from "../lib/room-protocol"

/** How long an expired room code stays reserved. */
export const EXPIRED_CODE_RETENTION_MS = 7 * 24 * 60 * 60 * 1_000

// SQLite keys are shared with deployed Durable Objects.
const ROOM_KEY = "sala"
const EXPIRED_AT_KEY = "expiradaEm"

export type RoomCreationData = Omit<RoomData, "roundId">
export type CreatorData = Pick<Extract<RoomAction, { kind: "join" }>, "deviceId" | "name" | "role">

/** Storage for a single room, backed by Durable Object storage in production. */
export interface RoomStorage {
  read<T>(key: string): T | undefined
  write(key: string, value: unknown): void
  remove(key: string): void
  clearAll(): void
  /** Schedule the next alarm, or cancel it with `null`. */
  schedule(timestamp: number | null): void
}

/** A tab connected to the room. */
export interface RoomConnection {
  readonly deviceId: string
  send(message: string): void
  close(): void
}

export interface LiveRoomOptions {
  now?: () => number
  newId?: () => string
}

export function roomMessage<E extends keyof RoomEvents>(event: E, data: RoomEvents[E]): string {
  return JSON.stringify(encodeRoomData({ event, data }))
}

/**
 * A room and its connected tabs. All requests go through this instance
 * so the in-memory state stays current.
 */
export class LiveRoom {
  private room: Room | undefined
  private readonly now: () => number
  private readonly newId: () => string

  constructor(
    private readonly storage: RoomStorage,
    private readonly connections: () => RoomConnection[],
    options: LiveRoomOptions = {},
  ) {
    this.now = options.now ?? Date.now
    this.newId = options.newId ?? (() => crypto.randomUUID())
    this.room = decodeRoomData(storage.read<Wire<Room>>(ROOM_KEY))
    this.reconcilePresence()
  }

  /** Create a room. Return `false` if the code is in use or reserved. */
  create(data: RoomCreationData, creator?: CreatorData): boolean {
    const now = this.now()
    if (this.load(now) || this.expiredAt() !== undefined) return false
    const room = recreateRoom({ ...data, roundId: this.newId() }, now)
    this.save(creator ? apply(room, {
      ...creator, kind: "join", id: this.newId(), roundId: room.round.id,
    }, now) : room)
    return true
  }

  getRoom(): Room | undefined {
    return this.load(this.now())
  }

  missingReason(): MissingRoomReason {
    return this.expiredAt() === undefined ? "room-lost" : "room-expired"
  }

  apply(action: RoomAction): Room | undefined {
    return this.update((room, now) => apply(room, action, now))
  }

  recreateIfLost(data: RoomCreationData): Room | undefined {
    const now = this.now()
    const existing = this.load(now)
    if (existing) return existing
    if (this.expiredAt() !== undefined) return
    const room = recreateRoom({ ...data, roundId: this.newId() }, now)
    this.save(room)
    return room
  }

  /** Connect a tab. The connection must already be in `connections()`. */
  connect(connection: RoomConnection): void {
    const now = this.now()
    const room = this.load(now)
    if (!room) {
      connection.send(roomMessage(this.missingReason(), {}))
      connection.close()
      return
    }
    const updatedRoom = recordConnection(room, connection.deviceId, true, now)
    if (updatedRoom !== room) this.save(updatedRoom)
    else connection.send(roomMessage("snapshot", projectRoom(room, connection.deviceId, now)))
  }

  /** The device's last tab closed its connection. */
  disconnect(deviceId: string): void {
    this.update((room, now) => recordConnection(room, deviceId, false, now))
  }

  onAlarm(): void {
    const now = this.now()
    if (this.room) {
      // If the room is still active, a disconnected device's grace period ended.
      if (this.load(now)) {
        this.publish(this.room, now)
        this.schedule(now)
      }
      return
    }
    const expiredAt = this.expiredAt()
    if (expiredAt !== undefined && now >= expiredAt + EXPIRED_CODE_RETENTION_MS) {
      this.storage.clearAll()
      this.storage.schedule(null)
    } else {
      this.schedule(now)
    }
  }

  private expiredAt(): number | undefined {
    return this.storage.read<number>(EXPIRED_AT_KEY)
  }

  private load(now: number): Room | undefined {
    const room = this.room
    if (!room) return
    if (!hasRoomExpired(room, now)) return room
    this.expire(now)
  }

  private expire(now: number): void {
    this.room = undefined
    this.storage.remove(ROOM_KEY)
    this.storage.write(EXPIRED_AT_KEY, now)
    this.schedule(now)
    const message = roomMessage("room-expired", {})
    for (const connection of this.connections()) {
      connection.send(message)
      connection.close()
    }
  }

  private update(change: (room: Room, now: number) => Room): Room | undefined {
    const now = this.now()
    const room = this.load(now)
    if (!room) return
    const updatedRoom = change(room, now)
    if (updatedRoom !== room) this.save(updatedRoom)
    return updatedRoom
  }

  private save(room: Room): void {
    const now = this.now()
    this.room = room
    this.storage.remove(EXPIRED_AT_KEY)
    this.storage.write(ROOM_KEY, encodeRoomData(room))
    this.schedule(now)
    this.publish(room, now)
  }

  private publish(room: Room, now: number): void {
    for (const connection of this.connections()) {
      connection.send(roomMessage("snapshot", projectRoom(room, connection.deviceId, now)))
    }
  }

  /** One alarm covers expiry, the disconnect grace period, and code retention. */
  private schedule(now: number): void {
    const room = this.room
    if (!room) {
      const expiredAt = this.expiredAt()
      this.storage.schedule(expiredAt === undefined ? null : expiredAt + EXPIRED_CODE_RETENTION_MS)
      return
    }
    const timestamps = [room.lastActionAt + ROOM_EXPIRATION_MS]
    for (const p of room.participants) {
      const graceEnds = p.seenAt + DISCONNECT_GRACE_MS + 1
      if (!p.connected && graceEnds > now) timestamps.push(graceEnds)
    }
    this.storage.schedule(Math.min(...timestamps))
  }

  /** After a restart, mark devices without an open tab as disconnected. */
  private reconcilePresence(): void {
    const room = this.room
    if (!room) return
    const openSockets = new Set(this.connections().map((c) => c.deviceId))
    const now = this.now()
    let updatedRoom = room
    for (const p of room.participants) {
      if (p.connected && !openSockets.has(p.deviceId)) {
        updatedRoom = recordConnection(updatedRoom, p.deviceId, false, now)
      }
    }
    if (updatedRoom !== room) {
      this.room = updatedRoom
      this.storage.write(ROOM_KEY, encodeRoomData(updatedRoom))
      this.schedule(now)
    }
  }
}
