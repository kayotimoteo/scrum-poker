import { createServerFn } from "@tanstack/react-start"
import { decodeRoomData, encodeRoomData, expiredRoomStatus, type Wire } from "./room-compatibility"
import { DECKS, deckCards, generateRoomCode, normalizeRoomCode, type Deck } from "../domain/deck-code"
import type { RoomAction, RoomData, Role } from "../domain/room"
import { projectRoom } from "../domain/snapshot"
import type { CreatorData } from "../server/live-room"
import { roomDurable } from "../server/rooms"

export type CreateRoomRequest = { name: string; deck: Deck; creator: CreatorData }
export type RoomActionRequest = { code: string; action: RoomAction }
export type JoinRoomRequest = { code: string } & Omit<Extract<RoomAction, { kind: "join" }>, "kind">
export type RecreateRoomRequest = Omit<RoomData, "roundId">

function invalid(field: string): never {
  throw new Error(`Invalid field: ${field}`)
}

function objectValue(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) invalid(field)
  return value as Record<string, unknown>
}

function textValue(value: unknown, field: string): string {
  if (typeof value !== "string") invalid(field)
  return value
}

function requiredText(value: unknown, field: string): string {
  const stringValue = textValue(value, field)
  if (!stringValue.trim()) invalid(field)
  return stringValue
}

function validateRoomCode(value: unknown): string {
  return normalizeRoomCode(textValue(value, "code")) ?? invalid("code")
}

function validateDeck(value: unknown): Deck {
  return DECKS.find((deck) => deck === value) ?? invalid("deck")
}

function validateRole(value: unknown): Role {
  if (value !== "Voter" && value !== "Spectator") invalid("role")
  return value
}

function validateAction(value: unknown): RoomAction {
  const data = objectValue(value, "action")
  const base = {
    id: requiredText(data.id, "id"),
    deviceId: requiredText(data.deviceId, "deviceId"),
    roundId: requiredText(data.roundId, "roundId"),
  }
  const { kind } = data
  switch (kind) {
    case "join":
      return { ...base, kind, name: requiredText(data.name, "name"), role: validateRole(data.role) }
    case "remove":
      return { ...base, kind, targetId: requiredText(data.targetId, "targetId") }
    case "rename":
      return { ...base, kind, name: requiredText(data.name, "name") }
    case "changeRole":
      return { ...base, kind, role: validateRole(data.role) }
    case "vote": {
      const vote = deckCards(100).find((card) => card === data.vote) ?? invalid("vote")
      return { ...base, kind, vote }
    }
    case "changeTopic":
      return { ...base, kind, topic: textValue(data.topic, "topic") }
    case "changeDeck":
      return { ...base, kind, deck: validateDeck(data.deck) }
    case "leave":
    case "clearVote":
    case "toggleQuestion":
    case "toggleAway":
    case "reveal":
    case "newRound":
      return { ...base, kind }
    default:
      return invalid("kind")
  }
}

const createRoomRpc = createServerFn({ method: "POST" })
  .validator((entry: Wire<CreateRoomRequest>): CreateRoomRequest => {
    const data = objectValue(decodeRoomData(entry), "room")
    const creator = objectValue(data.creator, "creator")
    return {
      name: requiredText(data.name, "name"),
      deck: validateDeck(data.deck),
      creator: {
        deviceId: requiredText(creator.deviceId, "deviceId"),
        name: requiredText(creator.name, "name"),
        role: validateRole(creator.role),
      },
    }
  })
  .handler(async ({ data: { name, deck, creator } }) => {
    // Try another code if the Durable Object rejects a code already in use or reserved.
    for (;;) {
      const code = generateRoomCode(Math.random)
      if (await roomDurable(code).create({ code, name, deck, topic: "" }, creator)) return code
    }
  })

const joinRpc = createServerFn({ method: "POST" })
  .validator((entry: Wire<JoinRoomRequest>) => {
    const data = objectValue(decodeRoomData(entry), "entry")
    return { code: validateRoomCode(data.code), action: validateAction({ ...data, kind: "join" }) }
  })
  .handler(async ({ data: { code, action } }) => {
    const response = await roomDurable(code).apply(action)
    return encodeRoomData(response.status === "ok"
      ? { status: "ok" as const, snapshot: projectRoom(response.room, action.deviceId, Date.now()) }
      : { status: response.status })
  })

const sendActionRpc = createServerFn({ method: "POST" })
  .validator((entry: Wire<RoomActionRequest>): RoomActionRequest => {
    const data = objectValue(decodeRoomData(entry), "entry")
    return { code: validateRoomCode(data.code), action: validateAction(data.action) }
  })
  .handler(async ({ data: { code, action } }) => {
    const response = await roomDurable(code).apply(action)
    if (response.status !== "ok") return encodeRoomData({ status: response.status })
    const { room } = response
    return encodeRoomData({
      status: "ok" as const,
      ...(action.kind === "leave" ? { leftRoom: !room.participants.some((p) => p.deviceId === action.deviceId) } : {}),
    })
  })

const recreateRoomRpc = createServerFn({ method: "POST" })
  .validator((entry: Wire<RecreateRoomRequest>): RecreateRoomRequest => {
    const data = objectValue(decodeRoomData(entry), "room")
    return {
      code: validateRoomCode(data.code),
      name: requiredText(data.name, "name"),
      deck: validateDeck(data.deck),
      topic: textValue(data.topic, "topic"),
    }
  })
  .handler(async ({ data }) => {
    const room = await roomDurable(data.code).recreateIfLost(data)
    return encodeRoomData(room
      ? { status: "ok" as const, code: room.code, roundId: room.round.id }
      : { status: "room-expired" as const })
  })

export const roomExists = createServerFn({ method: "GET" })
  .validator((code: string) => validateRoomCode(code))
  .handler(async ({ data: code }) => (await roomDurable(code).getRoom()).status === "ok")

const checkInviteRpc = createServerFn({ method: "GET" })
  .validator((code: string) => validateRoomCode(code))
  .handler(async ({ data: code }) => {
    const response = await roomDurable(code).getRoom()
    if (response.status !== "ok") return response.status === "room-expired" ? expiredRoomStatus : null
    const { room } = response
    const { participants, round } = projectRoom(room, null, Date.now())
    return encodeRoomData({
      name: room.name,
      revealed: round.revealed,
      participants: await Promise.all(participants.map(
        async ({ deviceId, name, role, voted, disconnected, hasQuestion, away }) => ({
          key: await sha256(deviceId),
          name, role, voted, disconnected, hasQuestion, away,
        }),
      )),
    })
  })

async function sha256(textValue: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(textValue))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

export function createRoom({ data }: { data: CreateRoomRequest }) {
  return createRoomRpc({ data: encodeRoomData(data) })
}

export async function join({ data }: { data: JoinRoomRequest }) {
  return decodeRoomData(await joinRpc({ data: encodeRoomData(data) }))
}

export async function sendAction({ data }: { data: RoomActionRequest }) {
  return decodeRoomData(await sendActionRpc({ data: encodeRoomData(data) }))
}

export async function recreateRoom({ data }: { data: RecreateRoomRequest }) {
  return decodeRoomData(await recreateRoomRpc({ data: encodeRoomData(data) }))
}

export async function checkInvite(options: { data: string }) {
  const invite = await checkInviteRpc(options)
  return invite === expiredRoomStatus ? "room-expired" as const : decodeRoomData(invite)
}
