import { expect, test } from "bun:test"
import type { RoomSnapshot } from "../domain/snapshot"
import { connect, type RoomConnectionStatus } from "./connect-room"

class FakeSocket extends EventTarget {
  closed = false
  sentActions: string[] = []
  send(data: string) { this.sentActions.push(data) }
  close() { this.closed = true }
  emit(event: string, data = {}) {
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify({ evento: event, dados: data }) }))
  }
  pong() {
    this.dispatchEvent(new MessageEvent("message", { data: "pong" }))
  }
}

function setup() {
  let now = 0
  const scheduled = new Map<() => void, number>()
  const browserWindow = new EventTarget()
  const documentElement = Object.assign(new EventTarget(), { visibilityState: "hidden" as DocumentVisibilityState })
  const sockets: FakeSocket[] = []
  const addresses: string[] = []
  const statuses: RoomConnectionStatus[] = []
  const snapshots: RoomSnapshot[] = []
  let losses = 0
  const close = connect("ABC234", "ana and bia",
    (snapshot) => snapshots.push(snapshot),
    (state) => statuses.push(state), {
      browserWindow, documentElement,
      createSocket(url) {
        addresses.push(url)
        const font = new FakeSocket()
        sockets.push(font)
        return font
      },
      schedule(ms, execute) {
        scheduled.set(execute, now + ms)
        return () => { scheduled.delete(execute) }
      },
      onRoomLost: () => { losses++ },
    })
  return {
    sockets, addresses, statuses, snapshots, documentElement, browserWindow, close, losses: () => losses,
    advance(ms: number) {
      const destination = now + ms
      for (;;) {
        const next = [...scheduled].sort((a, b) => a[1] - b[1])[0]
        if (!next || next[1] > destination) break
        const [execute, timestamp] = next
        now = timestamp
        scheduled.delete(execute)
        execute()
      }
      now = destination
    },
  }
}

test("reconnects after 35 seconds without a pong, even while snapshots arrive", () => {
  const { sockets, advance, statuses, addresses, snapshots, close } = setup()
  expect(statuses).toEqual(["connecting"])
  expect(addresses).toEqual(["/api/salas/ABC234/eventos?aparelho=ana+and+bia"])
  sockets[0].emit("snapshot", { code: "ABC234" })
  expect(statuses).toEqual(["connecting", "connected"])
  sockets[0].dispatchEvent(new Event("open"))
  advance(15_000)
  expect(sockets[0].sentActions).toEqual(["ping"])
  sockets[0].pong()
  advance(34_999)
  sockets[0].emit("snapshot", { code: "ABC234" })
  expect(sockets).toHaveLength(1)
  advance(1)
  expect(sockets[0].closed).toBe(true)
  expect(sockets).toHaveLength(2)
  expect(statuses.at(-1)).toBe("reconnecting")
  sockets[0].emit("snapshot", { code: "ANTIGA" })
  sockets[1].emit("snapshot", { code: "ABC234" })
  expect(snapshots.map((s) => s.code)).toEqual(["ABC234", "ABC234", "ABC234"])
  expect(statuses.at(-1)).toBe("connected")
  close()
})

test("pings when visible and reconnects only when the pong is missing", () => {
  const { sockets, statuses, documentElement, advance } = setup()
  sockets[0]!.dispatchEvent(new Event("open"))
  sockets[0]!.emit("snapshot")
  documentElement.visibilityState = "visible"
  documentElement.dispatchEvent(new Event("visibilitychange"))
  expect(sockets[0]!.sentActions).toEqual(["ping"])
  sockets[0]!.pong()
  advance(3_000)
  expect(sockets).toHaveLength(1)
  expect(statuses.at(-1)).toBe("connected")

  documentElement.dispatchEvent(new Event("visibilitychange"))
  advance(2_999)
  expect(sockets).toHaveLength(1)
  expect(statuses.at(-1)).toBe("connected")
  advance(1)
  expect(sockets).toHaveLength(2)
  expect(statuses.at(-1)).toBe("reconnecting")
})

test("resumes immediately when the network returns or the page leaves the bfcache", () => {
  const { sockets, browserWindow, documentElement, close, advance } = setup()
  documentElement.dispatchEvent(new Event("visibilitychange"))
  browserWindow.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: false }))
  expect(sockets).toHaveLength(1)
  documentElement.visibilityState = "visible"
  documentElement.dispatchEvent(new Event("visibilitychange"))
  advance(3_000)
  expect(sockets).toHaveLength(2)
  browserWindow.dispatchEvent(new Event("online"))
  expect(sockets).toHaveLength(3)
  browserWindow.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }))
  expect(sockets).toHaveLength(4)
  close()
  browserWindow.dispatchEvent(new Event("online"))
  advance(35_000)
  expect(sockets).toHaveLength(4)
  expect(sockets.every((font) => font.closed)).toBe(true)
})

test("retries dropped connections and reports lost rooms for recreation", () => {
  const { sockets, statuses, advance, losses, browserWindow, close } = setup()
  sockets[0].dispatchEvent(new Event("close"))
  expect(statuses.at(-1)).toBe("reconnecting")
  expect(sockets[0].closed).toBe(true)
  advance(1_000)
  expect(sockets).toHaveLength(2)
  sockets[1].emit("sala-perdida")
  expect(losses()).toBe(1)
  expect(sockets[1].closed).toBe(true)
  browserWindow.dispatchEvent(new Event("online"))
  advance(35_000)
  expect(sockets).toHaveLength(2)
  close()
})
