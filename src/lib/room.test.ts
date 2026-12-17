import { expect, mock, test } from "bun:test"
import { apply, recriarSala } from "../domain/sala"
import { projetarSala, type SnapshotSala } from "../domain/snapshot"
import type { StatusConexaoSala } from "./conectar-sala"
import { criarPrefs } from "./prefs"
import { criarRoom, type TransporteSala } from "./room"

const codigo = "ABC234"

function preparar() {
  const dados = new Map<string, string>()
  const storage = {
    getItem: (chave: string) => dados.get(chave) ?? null,
    setItem: (chave: string, valor: string) => { dados.set(chave, valor) },
    removeItem: (chave: string) => { dados.delete(chave) },
  }
  const prefs = criarPrefs(storage)
  const aparelhoId = prefs.getState().inicializar()
  prefs.getState().atualizar({ nome: "Ana" })
  const criarSala = (rodadaId: string) => recriarSala({
    codigo, nome: "Time", baralho: 13, itemEmDiscussao: "Revisão", rodadaId,
  }, 0)
  let sala = criarSala("rodada-original")

  let publicar!: (snapshot: SnapshotSala) => void
  let status!: (status: StatusConexaoSala) => void
  let perderSala!: () => void
  let expirarSala!: () => void
  const snapshot = () => projetarSala(sala, aparelhoId, 0)
  const transporte = {
    conectar: mock<TransporteSala["conectar"]>((_, __, receber, mudarStatus, opcoes) => {
      publicar = receber
      status = mudarStatus
      perderSala = () => opcoes?.onSalaPerdida?.()
      expirarSala = () => opcoes?.onSalaExpirada?.()
      return mock(() => {})
    }),
    entrar: mock<TransporteSala["entrar"]>(async (entrada) => {
      sala = apply(sala, { ...entrada, tipo: "entrar" }, 0)
      return { status: "ok", snapshot: snapshot() }
    }),
    enviarAcao: mock<TransporteSala["enviarAcao"]>(async ({ acao }) => {
      sala = apply(sala, acao, 0)
      return {
        status: "ok",
        ...(acao.tipo === "sair" ? { saiu: !sala.participantes.some((p) => p.aparelhoId === acao.aparelhoId) } : {}),
      }
    }),
    recriarSala: mock<TransporteSala["recriarSala"]>(async () => {
      sala = criarSala("rodada-nova")
      return { status: "ok", codigo, rodadaId: sala.rodada.id }
    }),
  } satisfies TransporteSala
  const room = criarRoom(prefs, transporte)
  return {
    prefs, storage, aparelhoId, room, transporte,
    receber: () => {
      status("conectado")
      publicar(snapshot())
    },
    desconectar: () => status("reconectando"),
    perder: () => perderSala(),
    expirar: () => expirarSala(),
  }
}

async function processarEventos() {
  await new Promise<void>((resolve) => setTimeout(resolve, 0))
}

test("mostra a própria participação quando a resposta de entrada chega antes do SSE", async () => {
  const { room, receber, aparelhoId, prefs } = preparar()
  const fechar = room.getState().abrir(codigo)
  receber()
  expect(room.getState().snapshot?.participantes).toEqual([])
  await processarEventos()
  expect(room.getState().status).toBe("conectado")
  expect(room.getState().snapshot?.participantes[0]?.aparelhoId).toBe(aparelhoId)
  expect(prefs.getState().ultimaSala?.codigo).toBe(codigo)
  fechar()
})

test("o próprio Voto aparece imediatamente e o próximo snapshot reconcilia a sobreposição", async () => {
  const { room, receber } = preparar()
  room.getState().abrir(codigo)
  receber()
  await processarEventos()
  receber()

  const envio = room.getState().enviar({ tipo: "votar", voto: 5 })
  expect(room.getState().votoOtimista).toBe(5)
  expect(room.getState().snapshot?.participantes[0].voto).toBeNull()
  await envio
  expect(room.getState().votoOtimista).toBe(5)

  receber()
  expect(room.getState().votoOtimista).toBeUndefined()
  expect(room.getState().snapshot?.participantes[0].voto).toBe(5)
})

test("a fila preserva IDs, Rodada e ordem depois de uma falha e recarga", async () => {
  const { room, receber, desconectar, transporte, storage, aparelhoId } = preparar()
  const fechar = room.getState().abrir(codigo)
  receber()
  await processarEventos()
  receber()

  transporte.enviarAcao.mockRejectedValueOnce(new Error("rede indisponível"))
  await room.getState().enviar({ tipo: "votar", voto: 3 })
  desconectar()
  await room.getState().enviar({ tipo: "votar", voto: 8 })
  const primeiraTentativa = transporte.enviarAcao.mock.calls[0][0]
  expect(transporte.enviarAcao).toHaveBeenCalledTimes(1)
  fechar()

  const prefsDaRecarga = criarPrefs(storage)
  const recarga = criarRoom(prefsDaRecarga, transporte)
  recarga.getState().abrir(codigo)
  receber()
  await processarEventos()
  receber()

  expect(transporte.enviarAcao).toHaveBeenCalledTimes(3)
  expect(transporte.enviarAcao.mock.calls[1][0]).toEqual(primeiraTentativa)
  expect(transporte.enviarAcao.mock.calls[2][0]).toMatchObject({
    codigo, acao: { tipo: "votar", voto: 8, aparelhoId, rodadaId: "rodada-original" },
  })
  expect(transporte.enviarAcao.mock.calls[2][0].acao.id).not.toBe(primeiraTentativa.acao.id)
  expect(recarga.getState().snapshot?.participantes[0].voto).toBe(8)
  expect(prefsDaRecarga.getState().fila).toEqual([])
})

test("uma Sala perdida é recriada sem Votos, seguida de ingresso e reconexão", async () => {
  const { room, prefs, aparelhoId, receber, perder, transporte } = preparar()
  room.getState().abrir(codigo)
  receber()
  await processarEventos()
  receber()
  await room.getState().enviar({ tipo: "votar", voto: 5 })
  receber()
  expect(room.getState().snapshot?.participantes[0].voto).toBe(5)

  perder()
  await processarEventos()
  expect(transporte.recriarSala).toHaveBeenCalledWith({
    codigo, nome: "Time", baralho: 13, itemEmDiscussao: "Revisão",
  })
  expect(transporte.entrar).toHaveBeenLastCalledWith({
    codigo, aparelhoId, id: expect.any(String), rodadaId: "rodada-nova", nome: "Ana", papel: "Votante",
  })
  expect(transporte.conectar).toHaveBeenCalledTimes(2)
  expect(room.getState().snapshot).toBeNull()

  receber()
  expect(room.getState().status).toBe("conectado")
  expect(room.getState().snapshot?.participantes[0].voto).toBeNull()
  expect(prefs.getState().ultimaSala?.codigo).toBe(codigo)
})

test("sem nome salvo, aguarda o formulário e guarda as mudanças de perfil na Sala", async () => {
  const { room, prefs, storage, receber, transporte } = preparar()
  prefs.getState().atualizar({ nome: "" })
  const fechar = room.getState().abrir(codigo)
  expect(room.getState().entrada).toBe("formulario")
  expect(transporte.conectar).not.toHaveBeenCalled()

  room.getState().entrarComo({ nome: "Ana", papel: "Espectador" })
  receber()
  await processarEventos()
  receber()
  expect(room.getState().snapshot?.participantes[0]).toMatchObject({ nome: "Ana", papel: "Espectador" })

  await room.getState().enviar({ tipo: "renomear", nome: "João" })
  await room.getState().enviar({ tipo: "trocarPapel", papel: "Votante" })
  expect(transporte.enviarAcao.mock.calls.map(([{ acao }]) => [acao.tipo, acao.rodadaId]))
    .toEqual([["renomear", "rodada-original"], ["trocarPapel", "rodada-original"]])
  receber()
  expect(room.getState().snapshot?.participantes[0]).toMatchObject({ nome: "João", papel: "Votante" })
  const recarga = criarPrefs(storage)
  recarga.getState().inicializar()
  expect(recarga.getState()).toMatchObject({ nome: "João", papel: "Votante" })

  fechar()
  expect(room.getState().snapshot).toBeNull()
  expect(transporte.conectar.mock.results[0].value).toHaveBeenCalledTimes(1)
})

test.each(["SSE", "ação", "entrada", "recriação"] as const)(
  "expiração por %s encerra a Sala e limpa as preferências",
  async (origem) => {
    const { room, prefs, receber, perder, expirar, transporte } = preparar()
    prefs.getState().atualizar({ ultimaSala: { codigo, nome: "Time", baralho: 13, itemEmDiscussao: "" } })
    room.getState().abrir(codigo)
    if (origem === "entrada") transporte.entrar.mockResolvedValueOnce({ status: "sala-expirada" })
    receber()
    await processarEventos()

    if (origem === "SSE") expirar()
    if (origem === "ação") {
      transporte.enviarAcao.mockResolvedValueOnce({ status: "sala-expirada" })
      await room.getState().enviar({ tipo: "votar", voto: 5 })
    }
    if (origem === "recriação") {
      transporte.recriarSala.mockResolvedValueOnce({ status: "sala-expirada" })
      perder()
      await processarEventos()
    }

    expect(room.getState()).toMatchObject({ salaExpirada: true, snapshot: null })
    expect(prefs.getState()).toMatchObject({ ultimaSala: null, fila: [] })
    expect(transporte.recriarSala).toHaveBeenCalledTimes(origem === "recriação" ? 1 : 0)
    expect(transporte.conectar).toHaveBeenCalledTimes(1)
  },
)

test("Sair descartado pelo servidor mantém a última Sala e sai da fila", async () => {
  const { room, prefs, receber, transporte } = preparar()
  room.getState().abrir(codigo)
  receber()
  await processarEventos()

  transporte.enviarAcao.mockResolvedValueOnce({ status: "ok", saiu: false })
  await room.getState().enviar({ tipo: "sair" })

  expect(prefs.getState().ultimaSala?.codigo).toBe(codigo)
  expect(prefs.getState().fila).toEqual([])
  await room.getState().enviar({ tipo: "sair" })
  expect(prefs.getState().ultimaSala).toBeNull()
})
