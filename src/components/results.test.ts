import { expect, test } from "bun:test"
import { logPosition } from "./results"

test("distribui o Baralho original no eixo logarítmico do Doop", () => {
  expect(logPosition(1, 1, 13)).toBe(0)
  expect(logPosition(2, 1, 13)).toBeCloseTo(27, 0)
  expect(logPosition(5, 1, 13)).toBeCloseTo(62.7, 1)
  expect(logPosition(13, 1, 13)).toBe(100)
})

test("adapta o eixo a baralhos maiores e centraliza uma única posição", () => {
  expect(logPosition(10, 1, 100)).toBeCloseTo(50)
  expect(logPosition(100, 1, 100)).toBe(100)
  expect(logPosition(8, 8, 8)).toBe(50)
})
