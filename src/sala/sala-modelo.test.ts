import { expect, test } from "bun:test"
import { apply, recriarSala, registrarConexao, type Comando, type Sala } from "../domain/sala"
import { projetarSala, TOLERANCIA_DESCONEXAO_MS } from "../domain/snapshot"
import { cartasComAtalho, distribuicao, estadoParticipante, marcaResultado, resumirSala } from "./sala-modelo"

function agir(sala: Sala, aparelhoId: string, comando: Comando) {
  return apply(sala, { ...comando, aparelhoId, id: String(sala.acoesRecentes.length), rodadaId: sala.rodada.id }, 1)
}

function salaComVotos() {
  let sala = recriarSala({ codigo: "ABC234", nome: "Time", rodadaId: "primeira", baralho: 13, itemEmDiscussao: "" }, 0)
  for (const nome of ["Ana", "Bia", "Caio", "Duda", "Eva"]) {
    sala = agir(sala, nome, { tipo: "entrar", nome, papel: nome === "Eva" ? "Espectador" : "Votante" })
  }
  sala = agir(sala, "Ana", { tipo: "votar", voto: 5 })
  sala = agir(sala, "Bia", { tipo: "votar", voto: 5 })
  sala = agir(sala, "Caio", { tipo: "votar", voto: 13 })
  return sala
}

test("atalhos numeram as cartas do baralho pela posição", () => {
  expect(cartasComAtalho(8).map(({ atalho, voto }) => [atalho, voto])).toEqual([
    ["1", 1], ["2", 2], ["3", 3], ["4", 5], ["5", 8],
  ])
  expect(cartasComAtalho(20).at(-1)).toEqual({ atalho: "7", voto: 20 })
  expect(cartasComAtalho(100).at(-1)).toEqual({ atalho: "9", voto: 100 })
})

test("projeção da votação aberta combina voto otimista, papéis e presença", () => {
  let sala = salaComVotos()
  sala = agir(sala, "Bia", { tipo: "alternarTenhoDuvida" })
  sala = agir(sala, "Duda", { tipo: "alternarJaVolto" })
  sala = registrarConexao(sala, "Caio", false, 2)
  const antes = projetarSala(sala, "Ana", TOLERANCIA_DESCONEXAO_MS + 3)
  const [ana, bia, caio, duda, eva] = antes.participantes
  expect([ana, bia, caio, duda, eva].map((p) => estadoParticipante(p))).toEqual(["voted", "tenhoDuvida", "disconnected", "jaVolto", "espectador"])
  expect(resumirSala(antes, ana, null)).toMatchObject({ voto: null, votaram: 2, espectadores: [eva], emJaVolto: [duda], duvidas: [bia] })
  expect(resumirSala(antes, ana, 8)).toMatchObject({ voto: 8, votaram: 3 })
  expect(distribuicao(antes)).toEqual({ frequencias: {}, mediana: null })
})

test("resultado mantém o voto confirmado e as marcas calculadas pelo domínio", () => {
  const sala = agir(salaComVotos(), "Eva", { tipo: "revelar" })
  const depois = projetarSala(sala, "Ana", 1)
  const consenso = depois.resultado?.consenso ?? null
  expect(distribuicao(depois)).toEqual({ frequencias: { 5: 2, 13: 1 }, mediana: 5 })
  expect(resumirSala(depois, depois.participantes[0], 8)).toMatchObject({ voto: 5, votaram: 3 })
  expect(marcaResultado(consenso, "Ana")).toBe("consensus")
  expect(marcaResultado(consenso, "Caio")).toBe("outlier")
  expect(marcaResultado(consenso, "Duda")).toBe("none")
  const empate = agir(sala, "Duda", { tipo: "novaRodada" })
  const primeira = agir(empate, "Ana", { tipo: "votar", voto: 3 })
  const segunda = agir(primeira, "Bia", { tipo: "votar", voto: 8 })
  const revelada = projetarSala(agir(segunda, "Eva", { tipo: "revelar" }), "Ana", 1)
  expect(distribuicao(revelada).mediana).toBe(5.5)
  expect(revelada.resultado?.consenso).toBeNull()
})
