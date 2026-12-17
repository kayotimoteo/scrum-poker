import { expect, test } from "bun:test"
import { cartasDoBaralho, gerarCodigoSala, normalizarCodigoSala } from "./codigo-baralho"

test("gera seis caracteres do alfabeto do Código da sala", () => {
  const alfabeto = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
  const gerados = Array.from({ length: alfabeto.length }, (_, indice) =>
    gerarCodigoSala(() => (indice + 0.5) / alfabeto.length),
  )
  expect(gerados).toEqual(Array.from(alfabeto, (letra) => letra.repeat(6)))
})

test("normaliza o Código da sala sem aceitar caracteres ambíguos ou Unicode", () => {
  expect(normalizarCodigoSala("  ab23yz  ")).toBe("AB23YZ")
  for (const codigo of [
    "ABC2", "ABC2345", "AB-C23", "ABC230", "ABC23o", "ABC231",
    "ABC23l", "ABC23i", "Aß234", "ABC23ſ", "ABC23K",
  ]) {
    expect(normalizarCodigoSala(codigo)).toBeNull()
  }
})

test("o Baralho termina na carta escolhida", () => {
  expect(cartasDoBaralho(8)).toEqual([1, 2, 3, 5, 8])
  expect(cartasDoBaralho(13)).toEqual([1, 2, 3, 5, 8, 13])
  expect(cartasDoBaralho(20)).toEqual([1, 2, 3, 5, 8, 13, 20])
  expect(cartasDoBaralho(40)).toEqual([1, 2, 3, 5, 8, 13, 20, 40])
  expect(cartasDoBaralho(100)).toEqual([1, 2, 3, 5, 8, 13, 20, 40, 100])
})
