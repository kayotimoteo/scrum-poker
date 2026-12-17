import { expect, test } from "bun:test"
import { apply, recriarSala, registrarConexao, salaExpirou, type Comando, type Sala } from "./sala"
import { projetarSala } from "./snapshot"

const inicio = 1_000

function salaInicial() {
  return recriarSala({
    codigo: "ab23yz",
    nome: "Equipe",
    baralho: 8,
    itemEmDiscussao: "https://example.com/item",
    rodadaId: "rodada-inicial",
  }, inicio)
}

function agir(
  sala: Sala,
  aparelhoId: string,
  comando: Comando,
  rodadaId = sala.rodada.id,
  id = String(sala.acoesRecentes.length),
  agora = sala.ultimaAcaoEm + 1,
) {
  return apply(sala, { ...comando, aparelhoId, rodadaId, id }, agora)
}

test("recria a Sala vazia com os dados compartilhados e uma Rodada aberta", () => {
  expect(salaInicial()).toMatchObject({
    codigo: "AB23YZ",
    nome: "Equipe",
    baralho: 8,
    itemEmDiscussao: "https://example.com/item",
    rodada: { id: "rodada-inicial", revelada: false },
    participantes: [],
    ultimaAcaoEm: inicio,
  })
  expect(() => recriarSala({
    codigo: "000000", nome: "Equipe", baralho: 8, itemEmDiscussao: "", rodadaId: "outra",
  }, inicio)).toThrow("Código da sala inválido")
})

test("só Espectadores podem revelar, trocar o Baralho ou editar o Item e só Votantes podem votar", () => {
  let sala = salaInicial()
  sala = agir(sala, "a", { tipo: "entrar", nome: "Ana", papel: "Votante" })
  sala = agir(sala, "b", { tipo: "entrar", nome: "Bia", papel: "Espectador" })
  sala = agir(sala, "c", { tipo: "entrar", nome: "Caio", papel: "Votante" })
  sala = agir(sala, "a", { tipo: "votar", voto: 13 })
  sala = agir(sala, "b", { tipo: "votar", voto: 5 })
  expect(sala.participantes.map(({ voto }) => voto)).toEqual([null, null, null])
  sala = agir(sala, "a", { tipo: "votar", voto: 5 })
  sala = agir(sala, "a", { tipo: "votar", voto: 3 })
  expect(sala.rodada.revelada).toBe(false)
  sala = agir(sala, "a", { tipo: "desfazerVoto" })
  expect(sala.participantes[0].voto).toBeNull()
  sala = agir(sala, "a", { tipo: "votar", voto: 8 })
  const rodada = sala.rodada
  sala = agir(sala, "a", { tipo: "trocarBaralho", baralho: 13 })
  sala = agir(sala, "a", { tipo: "trocarItemEmDiscussao", itemEmDiscussao: "Outro item" })
  sala = agir(sala, "a", { tipo: "revelar" })
  expect(sala).toMatchObject({ baralho: 8, rodada, historico: [], itemEmDiscussao: "https://example.com/item" })
  expect(sala.participantes[0].voto).toBe(8)
  sala = agir(sala, "b", { tipo: "revelar" })
  sala = agir(sala, "a", { tipo: "desfazerVoto" })
  sala = agir(sala, "a", { tipo: "votar", voto: 1 })
  expect(sala.rodada.revelada).toBe(true)
  expect(sala.participantes.map(({ voto }) => voto)).toEqual([8, null, null])
})

test("Nova rodada e troca de Baralho descartam comandos da Rodada anterior", () => {
  let sala = salaInicial()
  sala = agir(sala, "a", { tipo: "entrar", nome: "Ana", papel: "Votante" })
  sala = agir(sala, "c", { tipo: "entrar", nome: "Eva", papel: "Espectador" })
  sala = agir(sala, "a", { tipo: "votar", voto: 5 })
  sala = agir(sala, "a", { tipo: "alternarTenhoDuvida" })
  sala = agir(sala, "a", { tipo: "alternarJaVolto" })
  sala = agir(sala, "c", { tipo: "revelar" })
  sala = agir(sala, "a", { tipo: "novaRodada" })
  expect(sala.rodada.id).not.toBe("rodada-inicial")
  expect(sala.rodada.revelada).toBe(false)
  expect(sala.participantes[0]).toMatchObject({ voto: null, tenhoDuvida: false, jaVolto: true })
  sala = agir(sala, "a", { tipo: "votar", voto: 3 })
  const rodadaAnterior = sala.rodada.id
  sala = agir(sala, "c", { tipo: "trocarBaralho", baralho: 13 })
  expect(sala.baralho).toBe(13)
  expect(sala.rodada.id).not.toBe(rodadaAnterior)
  expect(sala.participantes[0].voto).toBeNull()
  sala = agir(sala, "a", { tipo: "votar", voto: 13 })
  sala = agir(sala, "a", { tipo: "votar", voto: 1 }, rodadaAnterior)
  sala = agir(sala, "a", { tipo: "desfazerVoto" }, rodadaAnterior)
  sala = agir(sala, "a", { tipo: "alternarTenhoDuvida" }, rodadaAnterior)
  sala = agir(sala, "c", { tipo: "revelar" }, rodadaAnterior)
  sala = agir(sala, "a", { tipo: "novaRodada" }, rodadaAnterior)
  sala = agir(sala, "c", { tipo: "trocarBaralho", baralho: 100 }, rodadaAnterior)
  sala = agir(sala, "c", { tipo: "trocarItemEmDiscussao", itemEmDiscussao: "antigo" }, rodadaAnterior)
  sala = agir(sala, "a", { tipo: "renomear", nome: "Ana Maria" }, rodadaAnterior)
  sala = agir(sala, "b", { tipo: "entrar", nome: "Bia", papel: "Votante" }, rodadaAnterior)
  sala = agir(sala, "a", { tipo: "alternarJaVolto" }, rodadaAnterior)
  sala = agir(sala, "a", { tipo: "trocarPapel", papel: "Espectador" }, rodadaAnterior)
  sala = agir(sala, "a", { tipo: "remover", alvoId: "b" }, rodadaAnterior)
  sala = agir(sala, "a", { tipo: "sair" }, rodadaAnterior)
  expect(sala.baralho).toBe(13)
  expect(sala.itemEmDiscussao).toBe("https://example.com/item")
  expect(sala.rodada.revelada).toBe(false)
  expect(sala.participantes).toMatchObject([
    { nome: "Ana", papel: "Votante", voto: 13, tenhoDuvida: false, jaVolto: true },
    { nome: "Eva", papel: "Espectador" },
    { nome: "Bia", papel: "Votante" },
  ])
})

test("participantes podem remover outras pessoas, trocar de papel e sair", () => {
  let sala = salaInicial()
  sala = agir(sala, "a", { tipo: "entrar", nome: "Ana", papel: "Votante" })
  sala = agir(sala, "b", { tipo: "entrar", nome: "Bia", papel: "Espectador" })
  sala = agir(sala, "a", { tipo: "votar", voto: 5 })
  sala = agir(sala, "a", { tipo: "alternarTenhoDuvida" })
  sala = agir(sala, "a", { tipo: "alternarJaVolto" })
  sala = agir(sala, "a", { tipo: "trocarPapel", papel: "Espectador" })
  expect(sala.participantes[0]).toMatchObject({ voto: null, tenhoDuvida: false, jaVolto: false })
  sala = agir(sala, "estranho", { tipo: "remover", alvoId: "a" })
  expect(sala.participantes).toHaveLength(2)
  sala = agir(sala, "b", { tipo: "trocarItemEmDiscussao", itemEmDiscussao: "Próximo item" })
  expect(sala.itemEmDiscussao).toBe("Próximo item")
  sala = agir(sala, "b", { tipo: "remover", alvoId: "a" })
  expect(sala.participantes.map(({ aparelhoId }) => aparelhoId)).toEqual(["b"])
  sala = agir(sala, "b", { tipo: "sair" })
  expect(sala.participantes).toEqual([])
})

test("reenvios não reaplicam comandos e a janela de deduplicação é limitada", () => {
  let sala = salaInicial()
  sala = agir(sala, "a", { tipo: "entrar", nome: "Ana", papel: "Votante" })
  sala = agir(sala, "a", { tipo: "alternarTenhoDuvida" }, sala.rodada.id, "duvida")
  expect(agir(sala, "a", { tipo: "alternarTenhoDuvida" }, sala.rodada.id, "duvida")).toBe(sala)
  sala = agir(sala, "a", { tipo: "votar", voto: 13 }, sala.rodada.id, "voto-invalido")
  expect(agir(sala, "a", { tipo: "votar", voto: 13 }, sala.rodada.id, "voto-invalido")).toBe(sala)
  for (let indice = 0; indice < 512; indice++) {
    sala = agir(sala, "a", { tipo: "renomear", nome: String(indice) }, sala.rodada.id, `nome-${indice}`)
  }
  expect(sala.acoesRecentes).toHaveLength(256)
  expect(sala.acoesRecentes).not.toContain("duvida")
})

test("antes de Revelar, cada aparelho só recebe o valor do próprio Voto", () => {
  let sala = salaInicial()
  sala = agir(sala, "a", { tipo: "entrar", nome: "Ana", papel: "Votante" })
  sala = agir(sala, "b", { tipo: "entrar", nome: "Bia", papel: "Votante" })
  sala = agir(sala, "a", { tipo: "votar", voto: 8 })
  sala = agir(sala, "b", { tipo: "votar", voto: 3 })
  const snapshot = projetarSala(sala, "a", sala.ultimaAcaoEm)
  expect(snapshot.resultado).toBeNull()
  expect(snapshot.participantes[0]).toMatchObject({ votou: true, voto: 8 })
  expect(snapshot.participantes[1]).toMatchObject({ votou: true })
  expect(snapshot.participantes[1]).not.toHaveProperty("voto")
  expect(snapshot).not.toHaveProperty("acoesRecentes")
  expect(projetarSala(sala, null, sala.ultimaAcaoEm).participantes.every((p) => !("voto" in p))).toBe(true)
})

test("Pendentes incluem quem tem dúvida e respeitam Já volto e os 10 s de desconexão", () => {
  let sala = salaInicial()
  for (const aparelhoId of ["a", "b", "c", "d"]) {
    sala = agir(sala, aparelhoId, {
      tipo: "entrar", nome: aparelhoId, papel: aparelhoId === "d" ? "Espectador" : "Votante",
    })
  }
  sala = agir(sala, "a", { tipo: "alternarTenhoDuvida" })
  sala = agir(sala, "b", { tipo: "alternarJaVolto" })
  const desconexao = sala.ultimaAcaoEm + 1
  sala = registrarConexao(sala, "c", false, desconexao)
  sala = registrarConexao(sala, "c", false, desconexao + 5_000)
  expect(projetarSala(sala, null, desconexao + 10_000).pendentes).toEqual(["a", "c"])
  const depois = projetarSala(sala, null, desconexao + 10_001)
  expect(depois.pendentes).toEqual(["a"])
  expect(depois.participantes[2].desconectado).toBe(true)
  sala = agir(sala, "a", { tipo: "votar", voto: 8 })
  const depoisDoVoto = projetarSala(sala, null, desconexao + 10_001)
  expect(depoisDoVoto.participantes[0]).toMatchObject({ votou: true, tenhoDuvida: false })
  expect(depoisDoVoto.pendentes).toEqual([])
  expect(depoisDoVoto.avisoRevelacao).toBe(false)
  sala = registrarConexao(sala, "c", true, desconexao + 10_002)
  expect(projetarSala(sala, null, desconexao + 10_002).pendentes).toEqual(["c"])
})

test("Tenho dúvida deixa de avisar ao Revelar durante Já volto ou após desconectar", () => {
  let sala = salaInicial()
  sala = agir(sala, "a", { tipo: "entrar", nome: "Ana", papel: "Votante" })
  sala = agir(sala, "a", { tipo: "alternarTenhoDuvida" })
  expect(projetarSala(sala, null, sala.ultimaAcaoEm).avisoRevelacao).toBe(true)

  sala = agir(sala, "a", { tipo: "alternarJaVolto" })
  expect(projetarSala(sala, null, sala.ultimaAcaoEm)).toMatchObject({
    avisoRevelacao: false, pendentes: [],
  })
  sala = agir(sala, "a", { tipo: "alternarJaVolto" })
  const desconexao = sala.ultimaAcaoEm + 1
  sala = registrarConexao(sala, "a", false, desconexao)
  expect(projetarSala(sala, null, desconexao + 10_001)).toMatchObject({
    avisoRevelacao: false, pendentes: [],
  })
})

test("reconexão conserva voto e perfil e presença não renova a expiração", () => {
  let sala = salaInicial()
  sala = agir(sala, "a", { tipo: "entrar", nome: "Ana", papel: "Votante" })
  sala = agir(sala, "a", { tipo: "votar", voto: 5 })
  const ultimaAcao = sala.ultimaAcaoEm
  const expiracao = ultimaAcao + 12 * 60 * 60 * 1_000
  sala = registrarConexao(sala, "a", false, ultimaAcao + 1)
  expect(projetarSala(sala, "a", ultimaAcao + 10_002).participantes[0]).toMatchObject({
    desconectado: true, voto: 5,
  })
  sala = registrarConexao(sala, "a", true, expiracao - 1)
  expect(sala.ultimaAcaoEm).toBe(ultimaAcao)
  expect(salaExpirou(sala, expiracao - 1)).toBe(false)
  expect(salaExpirou(sala, expiracao)).toBe(true)
  expect(agir(sala, "a", { tipo: "renomear", nome: "Outro" }, sala.rodada.id, "tardia", expiracao)).toBe(sala)

  sala = agir(sala, "a", { tipo: "entrar", nome: "Outro", papel: "Espectador" })
  expect(sala.participantes).toHaveLength(1)
  expect(sala.participantes[0]).toMatchObject({ nome: "Ana", papel: "Votante", voto: 5, conectado: true })
})

test("resultado inclui métricas, Consenso e quem se afastou pelo menos duas cartas", () => {
  let sala = salaInicial()
  for (const [aparelhoId, voto] of [["a", 8], ["b", 8], ["c", 5], ["d", 3]] as const) {
    sala = agir(sala, aparelhoId, { tipo: "entrar", nome: aparelhoId, papel: "Votante" })
    sala = agir(sala, aparelhoId, { tipo: "votar", voto })
  }
  sala = agir(sala, "e", { tipo: "entrar", nome: "Eva", papel: "Espectador" })
  sala = agir(sala, "e", { tipo: "revelar" })
  const snapshot = projetarSala(sala, null, sala.ultimaAcaoEm)
  expect(snapshot.participantes.filter((p) => p.papel === "Votante").map(({ voto }) => voto)).toEqual([8, 8, 5, 3])
  expect(snapshot.resultado).toEqual({
    metricas: { media: 6, minimo: 3, maximo: 8, quantidade: 4 },
    consenso: { voto: 8, noConsenso: ["a", "b"], foraDaCurva: ["d"] },
    unanimidade: false,
  })
})

test("resultado sem votos, empate e Unanimidade têm projeções distintas", () => {
  let sala = salaInicial()
  sala = agir(sala, "a", { tipo: "entrar", nome: "Ana", papel: "Votante" })
  sala = agir(sala, "b", { tipo: "entrar", nome: "Bia", papel: "Votante" })
  sala = agir(sala, "c", { tipo: "entrar", nome: "Caio", papel: "Votante" })
  sala = agir(sala, "e", { tipo: "entrar", nome: "Eva", papel: "Espectador" })
  sala = agir(sala, "e", { tipo: "revelar" })
  expect(projetarSala(sala, null, sala.ultimaAcaoEm).resultado).toEqual({
    metricas: { media: null, minimo: null, maximo: null, quantidade: 0 },
    consenso: null,
    unanimidade: false,
  })
  sala = agir(sala, "a", { tipo: "novaRodada" })
  sala = agir(sala, "a", { tipo: "votar", voto: 8 })
  sala = agir(sala, "e", { tipo: "revelar" })
  expect(projetarSala(sala, null, sala.ultimaAcaoEm).resultado?.unanimidade).toBe(false)
  sala = agir(sala, "a", { tipo: "novaRodada" })
  sala = agir(sala, "a", { tipo: "votar", voto: 8 })
  sala = agir(sala, "b", { tipo: "votar", voto: 3 })
  sala = agir(sala, "e", { tipo: "revelar" })
  expect(projetarSala(sala, null, sala.ultimaAcaoEm).resultado).toMatchObject({
    consenso: null, unanimidade: false,
  })
  sala = agir(sala, "a", { tipo: "novaRodada" })
  sala = agir(sala, "a", { tipo: "votar", voto: 8 })
  sala = agir(sala, "b", { tipo: "votar", voto: 8 })
  sala = agir(sala, "e", { tipo: "revelar" })
  expect(projetarSala(sala, null, sala.ultimaAcaoEm).resultado?.unanimidade).toBe(true)
})

test("revelar guarda a Rodada no Histórico, do mais recente para o mais antigo", () => {
  let sala = salaInicial()
  sala = agir(sala, "a", { tipo: "entrar", nome: "Ana", papel: "Votante" })
  sala = agir(sala, "b", { tipo: "entrar", nome: "Bia", papel: "Votante" })
  sala = agir(sala, "a", { tipo: "votar", voto: 3 })
  sala = agir(sala, "b", { tipo: "votar", voto: 5 })
  sala = agir(sala, "e", { tipo: "entrar", nome: "Eva", papel: "Espectador" })
  sala = agir(sala, "e", { tipo: "revelar" })
  sala = agir(sala, "e", { tipo: "revelar" })
  expect(sala.historico).toHaveLength(1)

  sala = agir(sala, "e", { tipo: "trocarItemEmDiscussao", itemEmDiscussao: "Segundo" })
  sala = agir(sala, "a", { tipo: "novaRodada" })
  sala = agir(sala, "a", { tipo: "votar", voto: 2 })
  sala = agir(sala, "b", { tipo: "votar", voto: 2 })
  sala = agir(sala, "e", { tipo: "revelar" })

  const { historico } = projetarSala(sala, "a", sala.ultimaAcaoEm)
  expect(historico.map((r) => r.itemEmDiscussao)).toEqual(["Segundo", "https://example.com/item"])
  expect(historico[0]).toMatchObject({
    votos: [{ nome: "Ana", voto: 2 }, { nome: "Bia", voto: 2 }],
    resultado: { unanimidade: true, consenso: { voto: 2 } },
  })
  expect(historico[1].resultado.metricas).toMatchObject({ media: 4, minimo: 3, maximo: 5 })
})
