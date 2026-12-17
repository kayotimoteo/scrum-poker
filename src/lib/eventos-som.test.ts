import { expect, test } from "bun:test"
import { apply, recriarSala, registrarConexao, type Comando, type Sala } from "../domain/sala"
import { projetarSala, TOLERANCIA_DESCONEXAO_MS } from "../domain/snapshot"
import { sonsDoSnapshot } from "./eventos-som"

const eu = "Ana"
const agora = TOLERANCIA_DESCONEXAO_MS + 2
const snapshot = (sala: Sala) => projetarSala(sala, eu, agora)

function agir(sala: Sala, aparelhoId: string, comando: Comando) {
  return apply(sala, { ...comando, aparelhoId, id: String(sala.acoesRecentes.length), rodadaId: sala.rodada.id }, 1)
}

function entrar(sala: Sala, nome: string) {
  return agir(sala, nome, { tipo: "entrar", nome, papel: "Votante" })
}

function prepararSala() {
  const vazia = recriarSala({ codigo: "ABC234", nome: "Time", rodadaId: "primeira", baralho: 13, itemEmDiscussao: "" }, 0)
  const ana = entrar(vazia, eu)
  return { vazia, ana, dupla: entrar(ana, "Bia") }
}

function sons(antes: Sala, depois: Sala) {
  return sonsDoSnapshot(snapshot(antes), snapshot(depois), eu)
}

test("saúda a própria entrada e novos Participantes sem repetir em snapshots idênticos ou reconexões", () => {
  const { vazia, ana, dupla } = prepararSala()
  expect(sonsDoSnapshot(null, snapshot(vazia), eu)).toEqual([])
  expect(sonsDoSnapshot(null, snapshot(ana), eu)).toEqual(["entrou"])
  expect(sons(vazia, ana)).toEqual(["entrou"])
  expect(sons(ana, dupla)).toEqual(["entrou"])
  expect(sons(dupla, dupla)).toEqual([])
  const desconectada = registrarConexao(dupla, "Bia", false, 1)
  expect(sons(desconectada, registrarConexao(desconectada, "Bia", true, agora))).toEqual([])
})

test("distingue novo Voto remoto, troca de Voto, confirmação local e último Pendente", () => {
  const { dupla } = prepararSala()
  const biaVotou = agir(dupla, "Bia", { tipo: "votar", voto: 5 })
  expect(sons(dupla, biaVotou)).toEqual([])
  expect(sons(biaVotou, agir(biaVotou, "Bia", { tipo: "votar", voto: 8 }))).toEqual([])
  expect(sons(biaVotou, agir(biaVotou, "Bia", { tipo: "desfazerVoto" }))).toEqual([])
  expect(sons(biaVotou, agir(biaVotou, eu, { tipo: "votar", voto: 5 }))).toEqual(["todos-votaram"])
  const anaVotou = agir(dupla, eu, { tipo: "votar", voto: 5 })
  expect(sons(dupla, anaVotou)).toEqual([])
  expect(sons(anaVotou, agir(anaVotou, "Bia", { tipo: "votar", voto: 8 }))).toEqual(["todos-votaram"])
})

test("Tenho dúvida, Já volto e perda de conexão não soam como Votos", () => {
  const { dupla } = prepararSala()
  const anaVotou = agir(dupla, eu, { tipo: "votar", voto: 5 })
  expect(sons(anaVotou, agir(anaVotou, "Bia", { tipo: "alternarJaVolto" }))).toEqual([])
  expect(sons(anaVotou, registrarConexao(anaVotou, "Bia", false, 1))).toEqual([])
  const todosVotaram = agir(anaVotou, "Bia", { tipo: "votar", voto: 5 })
  const duvida = agir(todosVotaram, "Bia", { tipo: "alternarTenhoDuvida" })
  expect(sons(todosVotaram, duvida)).toEqual([])
  expect(sons(duvida, agir(duvida, "Bia", { tipo: "alternarTenhoDuvida" }))).toEqual([])
})

test("toca a revelação adequada uma vez e reconhece Nova rodada e troca de Baralho", () => {
  const { dupla } = prepararSala()
  const comEspectador = agir(dupla, "Eva", { tipo: "entrar", nome: "Eva", papel: "Espectador" })
  const anaVotou = agir(comEspectador, eu, { tipo: "votar", voto: 5 })
  expect(sons(anaVotou, agir(anaVotou, "Eva", { tipo: "revelar" }))).toEqual(["revelar"])
  const iguais = agir(anaVotou, "Bia", { tipo: "votar", voto: 5 })
  const revelada = agir(iguais, "Eva", { tipo: "revelar" })
  expect(sons(iguais, revelada)).toEqual(["unanimidade"])
  expect(sons(revelada, revelada)).toEqual([])
  expect(sons(revelada, agir(revelada, eu, { tipo: "novaRodada" }))).toEqual(["nova-rodada"])
  expect(sons(iguais, agir(iguais, "Eva", { tipo: "trocarBaralho", baralho: 20 }))).toEqual(["nova-rodada"])
})
