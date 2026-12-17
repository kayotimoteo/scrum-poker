import { createFileRoute } from "@tanstack/react-router"
import { normalizarCodigoSala } from "../domain/codigo-baralho"
import { criarEventosSala } from "../server/eventos-sala"
import { obterRegistroSalas } from "../server/registro-salas"

let eventos: ReturnType<typeof criarEventosSala> | undefined
type RequisicaoNitro = Request & {
  runtime?: { bun?: { server?: { timeout(request: Request, segundos: number): void } } }
}

export const Route = createFileRoute("/api/salas/$codigo/eventos")({
  server: {
    handlers: {
      GET: ({ params, request }) => {
        const codigo = normalizarCodigoSala(params.codigo)
        const aparelhoId = new URL(request.url).searchParams.get("aparelho")
        if (!codigo || !aparelhoId?.trim()) {
          return new Response("Código da sala ou aparelho inválido", { status: 400 })
        }

        // O Bun pode encerrar uma requisição ociosa antes do primeiro sinal de vida.
        const servidorBun = (request as RequisicaoNitro).runtime?.bun?.server
        servidorBun?.timeout(request, 0)
        eventos ??= criarEventosSala(obterRegistroSalas())
        return new Response(eventos(codigo, aparelhoId, request.signal), {
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
          },
        })
      },
    },
  },
})
