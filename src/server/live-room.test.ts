import { expect, test } from "bun:test"
import { ROOM_EXPIRATION_MS } from "../domain/room"
import { decodeRoomData, type Wire } from "../lib/room-compatibility"
import type { RoomMessage } from "../lib/room-protocol"
import type { RoomSnapshot } from "../domain/snapshot"
import { EXPIRED_CODE_RETENTION_MS, LiveRoom, type RoomConnection } from "./live-room"

const data = { code: "ABC234", name: "Planning", deck: 13, topic: "" } as const

class Tab implements RoomConnection {
  received: { event: string; data: unknown }[] = []
  lastMessage = ""
  closed = false
  constructor(readonly deviceId: string) {}
  send(message: string) {
    this.lastMessage = message
    this.received.push(decodeRoomData(JSON.parse(message) as Wire<RoomMessage>))
  }
  close() { this.closed = true }
  lastSnapshot() {
    return this.received.filter((m) => m.event === "snapshot").at(-1)?.data as RoomSnapshot | undefined
  }
}

function setup() {
  let time = 1_000
  let ids = 0
  const saved = new Map<string, unknown>()
  let onAlarm: number | null = null
  const tabs: Tab[] = []
  const storage = {
    read: <T,>(key: string) => saved.get(key) as T | undefined,
    write: (key: string, value: unknown) => { saved.set(key, structuredClone(value)) },
    remove: (key: string) => { saved.delete(key) },
    clearAll: () => { saved.clear() },
    schedule: (timestamp: number | null) => { onAlarm = timestamp },
  }
  const openTabs = () => tabs.filter((a) => !a.closed)
  const options = { now: () => time, newId: () => `id-${++ids}` }
  const createRoom = () => new LiveRoom(storage, openTabs, options)
  return {
    room: createRoom(),
    /** Simulate a Durable Object restart. */
    restart: createRoom,
    saved,
    onAlarm: () => onAlarm,
    advance(ms: number) { time += ms },
    now: () => time,
    open(room: LiveRoom, deviceId: string) {
      const tab = new Tab(deviceId)
      tabs.push(tab)
      room.connect(tab)
      return tab
    },
  }
}

const creator = { deviceId: "ana", name: "Ana", role: "Voter" } as const

test("creates a room once and rejects duplicate codes", () => {
  const { room } = setup()
  expect(room.create(data, creator)).toBe(true)
  expect(room.create(data, creator)).toBe(false)
  expect(room.getRoom()?.participants.map((p) => p.name)).toEqual(["Ana"])
})

test("sends each tab its device-specific snapshot after each change", () => {
  const t = setup()
  t.room.create(data, creator)
  const ana = t.open(t.room, "ana")
  const bia = t.open(t.room, "bia")
  const roundId = t.room.getRoom()!.round.id
  t.room.apply({ id: "1", kind: "join", deviceId: "bia", roundId, name: "Bia", role: "Voter" })
  t.room.apply({ id: "2", kind: "vote", deviceId: "bia", roundId, vote: 5 })

  expect(ana.lastSnapshot()?.participants.find((p) => p.name === "Bia")?.voted).toBe(true)
  expect(bia.lastSnapshot()?.participants.map((p) => p.name).sort()).toEqual(["Ana", "Bia"])
  // The deployed WebSocket envelope and snapshot fields are still Portuguese.
  expect(JSON.parse(bia.lastMessage)).toMatchObject({
    evento: "snapshot",
    dados: {
      codigo: "ABC234", rodada: { id: roundId, revelada: false },
      participantes: [
        { aparelhoId: "ana", nome: "Ana", papel: "Votante" },
        { aparelhoId: "bia", nome: "Bia", papel: "Votante", voto: 5 },
      ],
    },
  })
})

test("marks devices disconnected and republishes after the grace period", () => {
  const t = setup()
  t.room.create(data, creator)
  const ana = t.open(t.room, "ana")
  t.open(t.room, "bia")
  t.room.disconnect("ana")
  const graceEnds = t.onAlarm()!
  expect(graceEnds).toBeLessThan(t.now() + ROOM_EXPIRATION_MS)

  const before = ana.received.length
  t.advance(graceEnds - t.now())
  t.room.onAlarm()
  expect(ana.received.length).toBe(before + 1)
  expect(t.onAlarm()).toBe(t.room.getRoom()!.lastActionAt + ROOM_EXPIRATION_MS)
})

test("expires rooms, notifies tabs, reserves codes, and clears storage after retention", () => {
  const t = setup()
  t.room.create(data, creator)
  const ana = t.open(t.room, "ana")
  t.advance(ROOM_EXPIRATION_MS)
  t.room.onAlarm()

  expect(ana.received.at(-1)?.event).toBe("room-expired")
  expect(JSON.parse(ana.lastMessage)).toEqual({ evento: "sala-expirada", dados: {} })
  expect(t.saved.get("expiradaEm")).toBe(t.now())
  expect(ana.closed).toBe(true)
  expect(t.room.missingReason()).toBe("room-expired")
  expect(t.room.create(data, creator)).toBe(false)
  expect(t.room.recreateIfLost(data)).toBeUndefined()
  expect(t.onAlarm()).toBe(t.now() + EXPIRED_CODE_RETENTION_MS)

  t.advance(EXPIRED_CODE_RETENTION_MS)
  t.room.onAlarm()
  expect(t.saved.size).toBe(0)
  expect(t.onAlarm()).toBeNull()
  expect(t.room.missingReason()).toBe("room-lost")
})

test("reports a lost room for an unused code and allows recreation", () => {
  const t = setup()
  const tab = t.open(t.room, "ana")
  expect(tab.received).toEqual([{ event: "room-lost", data: {} }])
  expect(tab.closed).toBe(true)
  expect(t.room.recreateIfLost(data)?.code).toBe("ABC234")
})

test("marks devices without an open tab disconnected after a restart", () => {
  const t = setup()
  // Simulate SQLite state left by the previously deployed Durable Object.
  t.saved.set("sala", {
    codigo: "ABC234", nome: "Planning", baralho: 13, itemEmDiscussao: "",
    rodada: { id: "round-1", revelada: false }, ultimaAcaoEm: t.now(),
    acoesRecentes: [], historico: [],
    participantes: [{
      aparelhoId: "ana", nome: "Ana", papel: "Votante", voto: 5,
      tenhoDuvida: false, jaVolto: false, conectado: true, vistoEm: t.now(),
    }],
  })
  t.advance(5)
  const returned = t.restart()
  const withAna = returned.getRoom()!.participants.find((p) => p.deviceId === "ana")!
  expect(withAna.connected).toBe(false)
  expect(withAna.seenAt).toBe(t.now())
  expect(withAna.vote).toBe(5)
  expect(t.saved.get("sala")).toMatchObject({ participantes: [{ conectado: false, voto: 5 }] })
})
