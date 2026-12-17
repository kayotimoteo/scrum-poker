import type { SnapshotSala } from "../domain/snapshot"
import { LIMITE_SEM_SINAL_DE_VIDA_MS } from "./protocolo-salas"

export type StatusConexaoSala = "conectando" | "conectado" | "reconectando"

type FonteEventos = Pick<EventTarget, "addEventListener"> & Pick<EventSource, "close">

export interface OpcoesConexaoSala {
  criarFonte?: (url: string) => FonteEventos
  agendar?: (ms: number, executar: () => void) => () => void
  janela?: Pick<Window, "addEventListener" | "removeEventListener">
  documento?: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">
  /** O chamador pode recriar a Sala e abrir uma nova conexão. */
  onSalaPerdida?: () => void
  onSalaExpirada?: () => void
}

export function conectar(
  codigo: string,
  aparelhoId: string,
  onSnapshot: (snapshot: SnapshotSala) => void,
  onStatus: (status: StatusConexaoSala) => void,
  {
    criarFonte = (url) => new EventSource(url),
    agendar = (ms, executar) => {
      const timer = setTimeout(executar, ms)
      return () => clearTimeout(timer)
    },
    janela = window,
    documento = document,
    onSalaPerdida,
    onSalaExpirada,
  }: OpcoesConexaoSala = {},
): () => void {
  const consulta = new URLSearchParams({ aparelho: aparelhoId })
  const url = `/api/salas/${encodeURIComponent(codigo)}/eventos?${consulta}`
  let fonte: FonteEventos | undefined
  let cancelarTimer: (() => void) | undefined
  let status: StatusConexaoSala | undefined
  let fechada = false

  function atualizarStatus(novo: StatusConexaoSala) {
    if (status === novo) return
    status = novo
    onStatus(novo)
  }

  function soltarFonte() {
    cancelarTimer?.()
    cancelarTimer = undefined
    const anterior = fonte
    fonte = undefined
    anterior?.close()
  }

  function armarPrazo() {
    cancelarTimer?.()
    cancelarTimer = agendar(LIMITE_SEM_SINAL_DE_VIDA_MS, reconectar)
  }

  function abrir() {
    if (fechada || fonte) return
    const atual = criarFonte(url)
    fonte = atual
    atual.addEventListener("snapshot", (evento) => {
      if (fonte !== atual || !(evento instanceof MessageEvent)) return
      const snapshot: SnapshotSala = JSON.parse(evento.data)
      atualizarStatus("conectado")
      if (fonte === atual) onSnapshot(snapshot)
    })
    atual.addEventListener("sinal-de-vida", () => {
      if (fonte === atual) armarPrazo()
    })
    atual.addEventListener("sala-perdida", () => {
      if (fonte !== atual) return
      fechar()
      atualizarStatus("reconectando")
      onSalaPerdida?.()
    })
    atual.addEventListener("error", () => {
      if (fonte !== atual) return
      soltarFonte()
      cancelarTimer = agendar(1_000, abrir)
      atualizarStatus("reconectando")
    })
    atual.addEventListener("sala-expirada", () => {
      if (fonte !== atual) return
      fechar()
      onSalaExpirada?.()
    })
    armarPrazo()
  }

  function reconectar() {
    if (fechada) return
    soltarFonte()
    atualizarStatus("reconectando")
    abrir()
  }

  function aoMudarVisibilidade() {
    if (documento.visibilityState === "visible") reconectar()
  }

  function aoMostrarPagina(evento: PageTransitionEvent) {
    if (evento.persisted) reconectar()
  }

  function fechar() {
    if (fechada) return
    fechada = true
    soltarFonte()
    documento.removeEventListener("visibilitychange", aoMudarVisibilidade)
    janela.removeEventListener("online", reconectar)
    janela.removeEventListener("pageshow", aoMostrarPagina)
  }

  documento.addEventListener("visibilitychange", aoMudarVisibilidade)
  janela.addEventListener("online", reconectar)
  janela.addEventListener("pageshow", aoMostrarPagina)
  atualizarStatus("conectando")
  abrir()
  return fechar
}
