import type { SnapshotSala } from "../domain/snapshot"
import { INTERVALO_SINAL_DE_VIDA_MS, LIMITE_SEM_SINAL_DE_VIDA_MS, type EventosSala } from "./protocolo-salas"

export type StatusConexaoSala = "conectando" | "conectado" | "reconectando"

type SocketSala = Pick<EventTarget, "addEventListener"> & Pick<WebSocket, "send" | "close">
type MensagemSala = { [E in keyof EventosSala]: { evento: E; dados: EventosSala[E] } }[keyof EventosSala]

export interface OpcoesConexaoSala {
  criarSocket?: (caminho: string) => SocketSala
  agendar?: (ms: number, executar: () => void) => () => void
  janela?: Pick<Window, "addEventListener" | "removeEventListener">
  documento?: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">
  /** O chamador pode recriar a Sala e abrir uma nova conexão. */
  onSalaPerdida?: () => void
  onSalaExpirada?: () => void
}

function abrirWebSocket(caminho: string): WebSocket {
  return new WebSocket(new URL(caminho, location.origin.replace(/^http/, "ws")))
}

export function conectar(
  codigo: string,
  aparelhoId: string,
  onSnapshot: (snapshot: SnapshotSala) => void,
  onStatus: (status: StatusConexaoSala) => void,
  {
    criarSocket = abrirWebSocket,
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
  const caminho = `/api/salas/${encodeURIComponent(codigo)}/eventos?${consulta}`
  let socket: SocketSala | undefined
  let cancelarPrazo: (() => void) | undefined
  let cancelarPulso: (() => void) | undefined
  let status: StatusConexaoSala | undefined
  let fechada = false

  function atualizarStatus(novo: StatusConexaoSala) {
    if (status === novo) return
    status = novo
    onStatus(novo)
  }

  function soltarSocket() {
    cancelarPrazo?.()
    cancelarPulso?.()
    cancelarPrazo = undefined
    cancelarPulso = undefined
    const anterior = socket
    socket = undefined
    try {
      anterior?.close()
    } catch {
      // Já fechado.
    }
  }

  function armarPrazo() {
    cancelarPrazo?.()
    cancelarPrazo = agendar(LIMITE_SEM_SINAL_DE_VIDA_MS, reconectar)
  }

  /** O servidor responde "pong" sem acordar a Sala. */
  function pulsar(atual: SocketSala) {
    cancelarPulso = agendar(INTERVALO_SINAL_DE_VIDA_MS, () => {
      if (socket !== atual) return
      try {
        atual.send("ping")
      } catch {
        // O "close" vai reconectar.
      }
      pulsar(atual)
    })
  }

  function receber(atual: SocketSala, mensagem: MensagemSala) {
    switch (mensagem.evento) {
      case "snapshot":
        atualizarStatus("conectado")
        // onStatus pode ter fechado ou trocado a conexão.
        if (socket === atual) onSnapshot(mensagem.dados)
        return
      case "sinal-de-vida":
        armarPrazo()
        return
      case "sala-perdida":
        fechar()
        atualizarStatus("reconectando")
        onSalaPerdida?.()
        return
      case "sala-expirada":
        fechar()
        onSalaExpirada?.()
        return
    }
  }

  function abrir() {
    if (fechada || socket) return
    const atual = criarSocket(caminho)
    socket = atual
    atual.addEventListener("open", () => {
      if (socket === atual) pulsar(atual)
    })
    atual.addEventListener("message", (evento) => {
      if (socket !== atual || !(evento instanceof MessageEvent) || typeof evento.data !== "string") return
      if (evento.data === "pong") {
        armarPrazo()
        return
      }
      receber(atual, JSON.parse(evento.data) as MensagemSala)
    })
    atual.addEventListener("close", () => {
      if (socket !== atual) return
      soltarSocket()
      cancelarPrazo = agendar(1_000, abrir)
      atualizarStatus("reconectando")
    })
    armarPrazo()
  }

  function reconectar() {
    if (fechada) return
    soltarSocket()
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
    soltarSocket()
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
