import { expect, test } from "bun:test"
import { logPosition } from "./results"

test("distributes the original deck along the Doop logarithmic scale", () => {
  expect(logPosition(1, 1, 13)).toBe(0)
  expect(logPosition(2, 1, 13)).toBeCloseTo(27, 0)
  expect(logPosition(5, 1, 13)).toBeCloseTo(62.7, 1)
  expect(logPosition(13, 1, 13)).toBe(100)
})

test("adapts the scale for larger decks and centers a single position", () => {
  expect(logPosition(10, 1, 100)).toBeCloseTo(50)
  expect(logPosition(100, 1, 100)).toBe(100)
  expect(logPosition(8, 8, 8)).toBe(50)
})
