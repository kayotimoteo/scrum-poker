import { expect, test } from "bun:test"
import { normalizarCodigoSala } from "../domain/codigo-baralho"
import { preencherCriacao } from "./entrada"
import { criarPrefs } from "./prefs"
import { entradaDireta } from "./room"

test("preenche a criação com as preferências do aparelho", () => {
  const preferencias = criarPrefs({ getItem: () => null, setItem() {}, removeItem() {} })
  expect(preencherCriacao(preferencias.getState())).toEqual({
    nomeSala: "", baralho: 13, nome: "", papel: "Votante",
  })
  preferencias.getState().atualizar({
    ultimoNomeSala: "Sprint 43 · Pagamentos", ultimoBaralho: 40, nome: "Marina", papel: "Espectador",
  })
  expect(preencherCriacao(preferencias.getState())).toEqual({
    nomeSala: "Sprint 43 · Pagamentos", baralho: 40, nome: "Marina", papel: "Espectador",
  })
})

test("aceita o código digitado em minúsculas e ignora espaços nas pontas", () => {
  expect(normalizarCodigoSala(" abc234 ")).toBe("ABC234")
  expect(normalizarCodigoSala("ABC23")).toBeNull()
  expect(normalizarCodigoSala("ABO234")).toBeNull()
  expect(normalizarCodigoSala("ABC2345")).toBeNull()
})

test("entra diretamente com o nome e o papel salvos ou abre o formulário", () => {
  expect(entradaDireta({ nome: "  Marina  ", papel: "Espectador" })).toEqual({
    tipo: "direta", identidade: { nome: "Marina", papel: "Espectador" },
  })
  expect(entradaDireta({ nome: "  ", papel: "Votante" })).toEqual({ tipo: "formulario" })
})
