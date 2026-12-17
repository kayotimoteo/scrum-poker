import handler, { createServerEntry } from "@tanstack/react-start/server-entry"
import { normalizeRoomCode } from "./domain/deck-code"
import { roomDurable } from "./server/rooms"

export { SalaDurable } from "./server/room-durable"

const EVENTS_ROUTE = /^\/api\/salas\/([^/]+)\/eventos$/

export default createServerEntry({
  fetch(request) {
    // Forward the WebSocket directly to the room's Durable Object.
    const routeMatch = EVENTS_ROUTE.exec(new URL(request.url).pathname)
    if (routeMatch) {
      const code = normalizeRoomCode(decodeURIComponent(routeMatch[1]))
      if (!code) return new Response("Invalid room code", { status: 400 })
      return roomDurable(code).fetch(request)
    }
    return handler.fetch(request)
  },
})
