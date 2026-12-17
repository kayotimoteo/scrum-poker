import handler, { createServerEntry } from "@tanstack/react-start/server-entry"
import { normalizarCodigoSala } from "./domain/codigo-baralho"
import { salaDurable } from "./server/salas"

export { SalaDurable } from "./server/sala-durable"

const ROTA_EVENTOS = /^\/api\/salas\/([^/]+)\/eventos$/

export default createServerEntry({
  fetch(request) {
    // O WebSocket da Sala vai direto para o Durable Object dela.
    const rota = ROTA_EVENTOS.exec(new URL(request.url).pathname)
    if (rota) {
      const codigo = normalizarCodigoSala(decodeURIComponent(rota[1]))
      if (!codigo) return new Response("Código da sala inválido", { status: 400 })
      return salaDurable(codigo).fetch(request)
    }
    return handler.fetch(request)
  },
})
