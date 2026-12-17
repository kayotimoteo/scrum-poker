import { DurableObject } from "cloudflare:workers"
import type { AcaoSala, Sala } from "../domain/sala"
import type { MotivoAusenciaSala } from "../lib/protocolo-salas"
import { SalaViva, type ConexaoSala, type DadosCriacaoSala, type DadosCriador } from "./sala-viva"

export type RespostaSala = { status: "ok"; sala: Sala } | { status: MotivoAusenciaSala }

type Anexo = { aparelhoId: string }

function conexao(ws: WebSocket): ConexaoSala {
  const { aparelhoId } = ws.deserializeAttachment() as Anexo
  return {
    aparelhoId,
    enviar: (mensagem) => {
      try {
        ws.send(mensagem)
      } catch {
        // A aba já fechou; o webSocketClose cuida da presença.
      }
    },
    fechar: () => {
      try {
        ws.close(1000, "fim")
      } catch {
        // Já fechada.
      }
    },
  }
}

/**
 * Uma instância por Sala, endereçada pelo código. Os WebSockets hibernam:
 * enquanto ninguém age, o objeto sai da memória e não conta duração.
 */
export class SalaDurable extends DurableObject {
  private readonly viva: SalaViva

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // O sinal de vida é respondido pelo runtime, sem acordar o objeto.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"))
    const { storage } = ctx
    this.viva = new SalaViva(
      {
        ler: (chave) => storage.kv.get(chave),
        gravar: (chave, valor) => storage.kv.put(chave, valor),
        apagar: (chave) => { storage.kv.delete(chave) },
        apagarTudo: () => { void storage.deleteAll() },
        agendar: (instante) => {
          void (instante === null ? storage.deleteAlarm() : storage.setAlarm(instante))
        },
      },
      () => ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN).map(conexao),
    )
  }

  criar(dados: DadosCriacaoSala, criador?: DadosCriador): boolean {
    return this.viva.criar(dados, criador)
  }

  obter(): RespostaSala {
    const sala = this.viva.obter()
    return sala ? { status: "ok", sala } : { status: this.viva.motivoAusencia() }
  }

  aplicar(acao: AcaoSala): RespostaSala {
    const sala = this.viva.aplicar(acao)
    return sala ? { status: "ok", sala } : { status: this.viva.motivoAusencia() }
  }

  recriarSePerdida(dados: DadosCriacaoSala): Sala | undefined {
    return this.viva.recriarSePerdida(dados)
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Esperava um WebSocket", { status: 426 })
    }
    const aparelhoId = new URL(request.url).searchParams.get("aparelho")?.trim()
    if (!aparelhoId) return new Response("Aparelho inválido", { status: 400 })

    const { 0: cliente, 1: servidor } = new WebSocketPair()
    this.ctx.acceptWebSocket(servidor, [aparelhoId])
    servidor.serializeAttachment({ aparelhoId } satisfies Anexo)
    this.viva.conectar(conexao(servidor))
    return new Response(null, { status: 101, webSocket: cliente })
  }

  override async webSocketMessage(): Promise<void> {
    // O cliente só manda "ping", que o runtime responde sozinho.
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    this.aoFechar(ws)
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    this.aoFechar(ws)
  }

  override async alarm(): Promise<void> {
    this.viva.alarme()
  }

  private aoFechar(ws: WebSocket): void {
    const { aparelhoId } = ws.deserializeAttachment() as Anexo
    const outras = this.ctx.getWebSockets(aparelhoId)
      .filter((outra) => outra !== ws && outra.readyState === WebSocket.OPEN)
    if (outras.length === 0) this.viva.desconectar(aparelhoId)
  }
}
