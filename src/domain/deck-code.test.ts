import { expect, test } from "bun:test"
import { deckCards, generateRoomCode, normalizeRoomCode } from "./deck-code"

test("generates six characters from the room code alphabet", () => {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
  const generated = Array.from({ length: alphabet.length }, (_, index) =>
    generateRoomCode(() => (index + 0.5) / alphabet.length),
  )
  expect(generated).toEqual(Array.from(alphabet, (character) => character.repeat(6)))
})

test("normalizes room codes and rejects ambiguous or Unicode characters", () => {
  expect(normalizeRoomCode("  ab23yz  ")).toBe("AB23YZ")
  for (const code of [
    "ABC2", "ABC2345", "AB-C23", "ABC230", "ABC23o", "ABC231",
    "ABC23l", "ABC23i", "Aß234", "ABC23ſ", "ABC23K",
  ]) {
    expect(normalizeRoomCode(code)).toBeNull()
  }
})

test("ends the deck at the selected card", () => {
  expect(deckCards(8)).toEqual([1, 2, 3, 5, 8])
  expect(deckCards(13)).toEqual([1, 2, 3, 5, 8, 13])
  expect(deckCards(20)).toEqual([1, 2, 3, 5, 8, 13, 20])
  expect(deckCards(40)).toEqual([1, 2, 3, 5, 8, 13, 20, 40])
  expect(deckCards(100)).toEqual([1, 2, 3, 5, 8, 13, 20, 40, 100])
})
