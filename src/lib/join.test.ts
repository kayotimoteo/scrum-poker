import { expect, test } from "bun:test"
import { normalizeRoomCode } from "../domain/deck-code"
import { preencherCriacao } from "./join"
import { createPrefs } from "./prefs"
import { directJoin } from "./room"

test("prefills room creation from device preferences", () => {
  const preferences = createPrefs({ getItem: () => null, setItem() {}, removeItem() {} })
  expect(preencherCriacao(preferences.getState())).toEqual({
    roomName: "", deck: 13, name: "", role: "Voter",
  })
  preferences.getState().update({
    lastRoomName: "Sprint 43 · Payments", lastDeck: 40, name: "Marina", role: "Spectator",
  })
  expect(preencherCriacao(preferences.getState())).toEqual({
    roomName: "Sprint 43 · Payments", deck: 40, name: "Marina", role: "Spectator",
  })
})

test("accepts lowercase codes and trims surrounding whitespace", () => {
  expect(normalizeRoomCode(" abc234 ")).toBe("ABC234")
  expect(normalizeRoomCode("ABC23")).toBeNull()
  expect(normalizeRoomCode("ABO234")).toBeNull()
  expect(normalizeRoomCode("ABC2345")).toBeNull()
})

test("joins directly with a saved name and role or opens the form", () => {
  expect(directJoin({ name: "  Marina  ", role: "Spectator" })).toEqual({
    kind: "direct", identity: { name: "Marina", role: "Spectator" },
  })
  expect(directJoin({ name: "  ", role: "Voter" })).toEqual({ kind: "form" })
})
