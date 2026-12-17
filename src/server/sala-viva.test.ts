import { expect, test } from "bun:test"
import { PRAZO_EXPIRACAO_MS } from "../domain/sala"
import type { SnapshotSala } from "../domain/snapshot"
import { RETENCAO_EXPIRADAS_MS, SalaViva, type ConexaoSala } from "./sala-viva"

const dados = { codigo: "ABC234", nome: "Planejamento", baralho: 13, itemEmDiscussao: "" } as const

class Aba implements ConexaoSala {
  recebidas: { evento: string; dados: unknown }[] = []
  fechada = false
  constructor(readonly aparelhoId: string) {}
  enviar(mensagem: string) { this.recebidas.push(JSON.parse(mensagem)) }
  fechar() { this.fechada = true }
  ultimoSnapshot() {
    return this.recebidas.filter((m) => m.evento === "snapshot").at(-1)?.dados as SnapshotSala | undefined
  }
}

function preparar() {
  let tempo = 1_000
  let ids = 0
  const guardado = new Map<string, unknown>()
  let alarme: number | null = null
  const abas: Aba[] = []
  const armazem = {
    ler: <T,>(chave: string) => guardado.get(chave) as T | undefined,
    gravar: (chave: string, valor: unknown) => { guardado.set(chave, structuredClone(valor)) },
    apagar: (chave: string) => { guardado.delete(chave) },
    apagarTudo: () => { guardado.clear() },
    agendar: (instante: number | null) => { alarme = instante },
  }
  const abertas = () => abas.filter((a) => !a.fechada)
  const opcoes = { agora: () => tempo, novoId: () => `id-${++ids}` }
  const criarSala = () => new SalaViva(armazem, abertas, opcoes)
  return {
    sala: criarSala(),
    /** Simula o objeto saindo da memória e voltando. */
    reiniciar: criarSala,
    guardado,
    alarme: () => alarme,
    avancar(ms: number) { tempo += ms },
    agora: () => tempo,
    abrir(sala: SalaViva, aparelhoId: string) {
      const aba = new Aba(aparelhoId)
      abas.push(aba)
      sala.conectar(aba)
      return aba
    },
  }
}

const criador = { aparelhoId: "ana", nome: "Ana", papel: "Votante" } as const

test("cria a Sala uma vez só e recusa o mesmo código", () => {
  const { sala } = preparar()
  expect(sala.criar(dados, criador)).toBe(true)
  expect(sala.criar(dados, criador)).toBe(false)
  expect(sala.obter()?.participantes.map((p) => p.nome)).toEqual(["Ana"])
})

test("cada aba recebe o snapshot do seu aparelho a cada mudança", () => {
  const t = preparar()
  t.sala.criar(dados, criador)
  const ana = t.abrir(t.sala, "ana")
  const bia = t.abrir(t.sala, "bia")
  const rodadaId = t.sala.obter()!.rodada.id
  t.sala.aplicar({ id: "1", tipo: "entrar", aparelhoId: "bia", rodadaId, nome: "Bia", papel: "Votante" })
  t.sala.aplicar({ id: "2", tipo: "votar", aparelhoId: "bia", rodadaId, voto: 5 })

  expect(ana.ultimoSnapshot()?.participantes.find((p) => p.nome === "Bia")?.votou).toBe(true)
  expect(bia.ultimoSnapshot()?.participantes.map((p) => p.nome).sort()).toEqual(["Ana", "Bia"])
})

test("marca desconectado e republica quando a tolerância acaba", () => {
  const t = preparar()
  t.sala.criar(dados, criador)
  const ana = t.abrir(t.sala, "ana")
  t.abrir(t.sala, "bia")
  t.sala.desconectar("ana")
  const fimTolerancia = t.alarme()!
  expect(fimTolerancia).toBeLessThan(t.agora() + PRAZO_EXPIRACAO_MS)

  const antes = ana.recebidas.length
  t.avancar(fimTolerancia - t.agora())
  t.sala.alarme()
  expect(ana.recebidas.length).toBe(antes + 1)
  expect(t.alarme()).toBe(t.sala.obter()!.ultimaAcaoEm + PRAZO_EXPIRACAO_MS)
})

test("expira, avisa as abas, reserva o código e apaga tudo após a retenção", () => {
  const t = preparar()
  t.sala.criar(dados, criador)
  const ana = t.abrir(t.sala, "ana")
  t.avancar(PRAZO_EXPIRACAO_MS)
  t.sala.alarme()

  expect(ana.recebidas.at(-1)?.evento).toBe("sala-expirada")
  expect(ana.fechada).toBe(true)
  expect(t.sala.motivoAusencia()).toBe("sala-expirada")
  expect(t.sala.criar(dados, criador)).toBe(false)
  expect(t.sala.recriarSePerdida(dados)).toBeUndefined()
  expect(t.alarme()).toBe(t.agora() + RETENCAO_EXPIRADAS_MS)

  t.avancar(RETENCAO_EXPIRADAS_MS)
  t.sala.alarme()
  expect(t.guardado.size).toBe(0)
  expect(t.alarme()).toBeNull()
  expect(t.sala.motivoAusencia()).toBe("sala-perdida")
})

test("avisa Sala perdida a quem conecta num código vazio, e a recriação funciona", () => {
  const t = preparar()
  const aba = t.abrir(t.sala, "ana")
  expect(aba.recebidas).toEqual([{ evento: "sala-perdida", dados: {} }])
  expect(aba.fechada).toBe(true)
  expect(t.sala.recriarSePerdida(dados)?.codigo).toBe("ABC234")
})

test("ao voltar da memória, quem não tem aba aberta aparece desconectado", () => {
  const t = preparar()
  t.sala.criar(dados, criador)
  const ana = t.abrir(t.sala, "ana")
  ana.fechada = true
  t.avancar(5)
  const voltou = t.reiniciar()
  const anaNaSala = voltou.obter()!.participantes.find((p) => p.aparelhoId === "ana")!
  expect(anaNaSala.conectado).toBe(false)
  expect(anaNaSala.vistoEm).toBe(t.agora())
})
