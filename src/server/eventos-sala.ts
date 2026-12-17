import "@tanstack/react-start/server-only"
import type { Sala } from "../domain/sala"
import { projetarSala, TOLERANCIA_DESCONEXAO_MS } from "../domain/snapshot"
import { INTERVALO_SINAL_DE_VIDA_MS, type EventosSala } from "../lib/protocolo-salas"
import type { RegistroSalas } from "./registro-salas"

type Agendar = (ms: number, executar: () => void) => () => void

export function criarEventosSala(
  registro: RegistroSalas,
  {
    agora = Date.now,
    aCada = (ms, executar) => {
      const timer = setInterval(executar, ms)
      return () => clearInterval(timer)
    },
    depois = (ms, executar) => {
      const timer = setTimeout(executar, ms)
      return () => clearTimeout(timer)
    },
  }: { agora?: () => number; aCada?: Agendar; depois?: Agendar } = {},
) {
  const conexoes = new Map<string, number>()
  const encoder = new TextEncoder()

  return (codigo: string, aparelhoId: string, sinal?: AbortSignal): ReadableStream<Uint8Array> => {
    let limpar: (() => void) | undefined
    return new ReadableStream({
      start(controller) {
        function emitir<E extends keyof EventosSala>(evento: E, dados: EventosSala[E]) {
          controller.enqueue(encoder.encode(`event: ${evento}\ndata: ${JSON.stringify(dados)}\n\n`))
        }

        if (sinal?.aborted) {
          controller.close()
          return
        }
        const sala = registro.obter(codigo)
        if (!sala) {
          emitir(registro.motivoAusencia(codigo), {})
          controller.close()
          return
        }

        const chave = JSON.stringify([sala.codigo, aparelhoId])
        let cancelarPresenca: (() => void) | undefined
        let cancelarPulso: (() => void) | undefined
        let cancelarAssinatura: (() => void) | undefined
        let fechada = false

        function encerrar(expirada: boolean) {
          if (fechada) return
          fechada = true
          cancelarAssinatura?.()
          cancelarPresenca?.()
          cancelarPulso?.()
          sinal?.removeEventListener("abort", abortar)
          const restantes = (conexoes.get(chave) ?? 1) - 1
          if (restantes > 0) {
            conexoes.set(chave, restantes)
          } else {
            conexoes.delete(chave)
            if (!expirada) registro.registrarConexao(codigo, aparelhoId, false)
          }
        }

        function abortar() {
          encerrar(false)
          controller.close()
        }

        function encerrarSala() {
          if (fechada) return
          encerrar(true)
          emitir(registro.motivoAusencia(codigo), {})
          controller.close()
        }

        function publicar(atual: Sala) {
          cancelarPresenca?.()
          const instante = agora()
          emitir("snapshot", projetarSala(atual, aparelhoId, instante))
          // A tolerância pode terminar entre duas ações na Sala.
          const proximos = atual.participantes
            .filter((p) => !p.conectado)
            .map((p) => p.vistoEm + TOLERANCIA_DESCONEXAO_MS + 1 - instante)
            .filter((ms) => ms > 0)
          if (proximos.length) cancelarPresenca = depois(Math.min(...proximos), () => {
            const vigente = registro.obter(codigo)
            if (vigente) publicar(vigente)
          })
        }

        conexoes.set(chave, (conexoes.get(chave) ?? 0) + 1)
        limpar = () => encerrar(false)
        try {
          const atual = registro.registrarConexao(codigo, aparelhoId, true)
          if (!atual) {
            encerrarSala()
            return
          }
          cancelarAssinatura = registro.subscribe(codigo, publicar, encerrarSala)
          if (fechada) return
          publicar(atual)
          cancelarPulso = aCada(INTERVALO_SINAL_DE_VIDA_MS, () => {
            if (registro.obter(codigo)) emitir("sinal-de-vida", {})
          })
          sinal?.addEventListener("abort", abortar, { once: true })
        } catch (erro) {
          limpar()
          throw erro
        }
      },
      cancel() {
        limpar?.()
      },
    })
  }
}
