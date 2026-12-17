import { expect, mock, test } from "bun:test"
import { apply, recreateRoom } from "../domain/room"
import { projectRoom, type RoomSnapshot } from "../domain/snapshot"
import type { RoomConnectionStatus } from "./connect-room"
import { createPrefs } from "./prefs"
import { createRoomStore, type RoomTransport } from "./room"

const code = "ABC234"

function setup() {
  const data = new Map<string, string>()
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value) },
    removeItem: (key: string) => { data.delete(key) },
  }
  const prefs = createPrefs(storage)
  const deviceId = prefs.getState().initialize()
  prefs.getState().update({ name: "Ana" })
  const createRoom = (roundId: string) => recreateRoom({
    code, name: "Team", deck: 13, topic: "Review", roundId,
  }, 0)
  let roomData = createRoom("original-round")

  let publish!: (snapshot: RoomSnapshot) => void
  let status!: (status: RoomConnectionStatus) => void
  let loseRoom!: () => void
  let expireRoom!: () => void
  const snapshot = () => projectRoom(roomData, deviceId, 0)
  const transport = {
    connect: mock<RoomTransport["connect"]>((_, __, receive, changeStatus, options) => {
      publish = receive
      status = changeStatus
      loseRoom = () => options?.onRoomLost?.()
      expireRoom = () => options?.onRoomExpired?.()
      return mock(() => {})
    }),
    join: mock<RoomTransport["join"]>(async (entry) => {
      roomData = apply(roomData, { ...entry, kind: "join" }, 0)
      return { status: "ok", snapshot: snapshot() }
    }),
    sendAction: mock<RoomTransport["sendAction"]>(async ({ action }) => {
      roomData = apply(roomData, action, 0)
      return {
        status: "ok",
        ...(action.kind === "leave" ? { leftRoom: !roomData.participants.some((p) => p.deviceId === action.deviceId) } : {}),
      }
    }),
    recreateRoom: mock<RoomTransport["recreateRoom"]>(async () => {
      roomData = createRoom("new-round")
      return { status: "ok", code, roundId: roomData.round.id }
    }),
  } satisfies RoomTransport
  const room = createRoomStore(prefs, transport)
  return {
    prefs, storage, deviceId, room, transport,
    receive: () => {
      status("connected")
      publish(snapshot())
    },
    disconnect: () => status("reconnecting"),
    lose: () => loseRoom(),
    expire: () => expireRoom(),
  }
}

async function processEvents() {
  await new Promise<void>((resolve) => setTimeout(resolve, 0))
}

test("shows the local participant when the join response precedes the WebSocket snapshot", async () => {
  const { room, receive, deviceId, prefs } = setup()
  const close = room.getState().open(code)
  receive()
  expect(room.getState().snapshot?.participants).toEqual([])
  await processEvents()
  expect(room.getState().status).toBe("connected")
  expect(room.getState().snapshot?.participants[0]?.deviceId).toBe(deviceId)
  expect(prefs.getState().lastRoom?.code).toBe(code)
  close()
})

test("shows the local vote immediately and reconciles the overlay on the next snapshot", async () => {
  const { room, receive } = setup()
  room.getState().open(code)
  receive()
  await processEvents()
  receive()

  const submission = room.getState().send({ kind: "vote", vote: 5 })
  expect(room.getState().optimisticVote).toBe(5)
  expect(room.getState().snapshot?.participants[0].vote).toBeNull()
  await submission
  expect(room.getState().optimisticVote).toBe(5)

  receive()
  expect(room.getState().optimisticVote).toBeUndefined()
  expect(room.getState().snapshot?.participants[0].vote).toBe(5)
})

test("keeps action IDs, round, and order across failure and reload", async () => {
  const { room, receive, disconnect, transport, storage, deviceId } = setup()
  const close = room.getState().open(code)
  receive()
  await processEvents()
  receive()

  transport.sendAction.mockRejectedValueOnce(new Error("network unavailable"))
  await room.getState().send({ kind: "vote", vote: 3 })
  disconnect()
  await room.getState().send({ kind: "vote", vote: 8 })
  const firstAttempt = transport.sendAction.mock.calls[0][0]
  expect(transport.sendAction).toHaveBeenCalledTimes(1)
  close()

  const reloadedPrefs = createPrefs(storage)
  const reloaded = createRoomStore(reloadedPrefs, transport)
  reloaded.getState().open(code)
  receive()
  await processEvents()
  receive()

  expect(transport.sendAction).toHaveBeenCalledTimes(3)
  expect(transport.sendAction.mock.calls[1][0]).toEqual(firstAttempt)
  expect(transport.sendAction.mock.calls[2][0]).toMatchObject({
    code, action: { kind: "vote", vote: 8, deviceId, roundId: "original-round" },
  })
  expect(transport.sendAction.mock.calls[2][0].action.id).not.toBe(firstAttempt.action.id)
  expect(reloaded.getState().snapshot?.participants[0].vote).toBe(8)
  expect(reloadedPrefs.getState().queue).toEqual([])
})

test("recreates a lost room with no votes, then joins and reconnects", async () => {
  const { room, prefs, deviceId, receive, lose, transport } = setup()
  room.getState().open(code)
  receive()
  await processEvents()
  receive()
  await room.getState().send({ kind: "vote", vote: 5 })
  receive()
  expect(room.getState().snapshot?.participants[0].vote).toBe(5)

  lose()
  await processEvents()
  expect(transport.recreateRoom).toHaveBeenCalledWith({
    code, name: "Team", deck: 13, topic: "Review",
  })
  expect(transport.join).toHaveBeenLastCalledWith({
    code, deviceId, id: expect.any(String), roundId: "new-round", name: "Ana", role: "Voter",
  })
  expect(transport.connect).toHaveBeenCalledTimes(2)
  expect(room.getState().snapshot).toBeNull()

  receive()
  expect(room.getState().status).toBe("connected")
  expect(room.getState().snapshot?.participants[0].vote).toBeNull()
  expect(prefs.getState().lastRoom?.code).toBe(code)
})

test("waits for the form without a saved name and retains profile updates", async () => {
  const { room, prefs, storage, receive, transport } = setup()
  prefs.getState().update({ name: "" })
  const close = room.getState().open(code)
  expect(room.getState().entry).toBe("form")
  expect(transport.connect).not.toHaveBeenCalled()

  room.getState().joinAs({ name: "Ana", role: "Spectator" })
  receive()
  await processEvents()
  receive()
  expect(room.getState().snapshot?.participants[0]).toMatchObject({ name: "Ana", role: "Spectator" })

  await room.getState().send({ kind: "rename", name: "Jordan" })
  await room.getState().send({ kind: "changeRole", role: "Voter" })
  expect(transport.sendAction.mock.calls.map(([{ action }]) => [action.kind, action.roundId]))
    .toEqual([["rename", "original-round"], ["changeRole", "original-round"]])
  receive()
  expect(room.getState().snapshot?.participants[0]).toMatchObject({ name: "Jordan", role: "Voter" })
  const reloaded = createPrefs(storage)
  reloaded.getState().initialize()
  expect(reloaded.getState()).toMatchObject({ name: "Jordan", role: "Voter" })

  close()
  expect(room.getState().snapshot).toBeNull()
  expect(transport.connect.mock.results[0].value).toHaveBeenCalledTimes(1)
})

test.each(["WebSocket", "action", "join", "recreation"] as const)(
  "expiration through %s closes the room and clears preferences",
  async (source) => {
    const { room, prefs, receive, lose, expire, transport } = setup()
    prefs.getState().update({ lastRoom: { code, name: "Team", deck: 13, topic: "" } })
    room.getState().open(code)
    if (source === "join") transport.join.mockResolvedValueOnce({ status: "room-expired" })
    receive()
    await processEvents()

    if (source === "WebSocket") expire()
    if (source === "action") {
      transport.sendAction.mockResolvedValueOnce({ status: "room-expired" })
      await room.getState().send({ kind: "vote", vote: 5 })
    }
    if (source === "recreation") {
      transport.recreateRoom.mockResolvedValueOnce({ status: "room-expired" })
      lose()
      await processEvents()
    }

    expect(room.getState()).toMatchObject({ roomExpired: true, snapshot: null })
    expect(prefs.getState()).toMatchObject({ lastRoom: null, queue: [] })
    expect(transport.recreateRoom).toHaveBeenCalledTimes(source === "recreation" ? 1 : 0)
    expect(transport.connect).toHaveBeenCalledTimes(1)
  },
)

test("a rejected leave action keeps the last room and clears the action from the queue", async () => {
  const { room, prefs, receive, transport } = setup()
  room.getState().open(code)
  receive()
  await processEvents()

  transport.sendAction.mockResolvedValueOnce({ status: "ok", leftRoom: false })
  await room.getState().send({ kind: "leave" })

  expect(prefs.getState().lastRoom?.code).toBe(code)
  expect(prefs.getState().queue).toEqual([])
  await room.getState().send({ kind: "leave" })
  expect(prefs.getState().lastRoom).toBeNull()
})
