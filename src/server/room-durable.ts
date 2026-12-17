import { DurableObject } from "cloudflare:workers"
import type { RoomAction, Room } from "../domain/room"
import { DEVICE_QUERY_PARAMETER, type MissingRoomReason } from "../lib/room-protocol"
import { LiveRoom, type RoomConnection, type RoomCreationData, type CreatorData } from "./live-room"

export type RoomResponse = { status: "ok"; room: Room } | { status: MissingRoomReason }

// Hibernating sockets retain the original attachment shape across deployments.
type Attachment = { aparelhoId: string }

function connection(ws: WebSocket): RoomConnection {
  const { aparelhoId: deviceId } = ws.deserializeAttachment() as Attachment
  return {
    deviceId,
    send: (message) => {
      try {
        ws.send(message)
      } catch {
        // The tab closed. The webSocketClose handler updates presence.
      }
    },
    close: () => {
      try {
        ws.close(1000, "fim") // Keep the deployed close reason.
      } catch {
        // The socket has already closed.
      }
    },
  }
}

/**
 * Each room has one instance addressed by its code.
 * WebSocket hibernation evicts idle objects without incurring duration.
 */
// Keep the deployed class and binding name so existing objects need no migration.
export class SalaDurable extends DurableObject {
  private readonly liveRoom: LiveRoom

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // The runtime handles heartbeats without waking the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"))
    const { storage } = ctx
    this.liveRoom = new LiveRoom(
      {
        read: (key) => storage.kv.get(key),
        write: (key, value) => storage.kv.put(key, value),
        remove: (key) => { storage.kv.delete(key) },
        clearAll: () => { void storage.deleteAll() },
        schedule: (timestamp) => {
          void (timestamp === null ? storage.deleteAlarm() : storage.setAlarm(timestamp))
        },
      },
      () => ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN).map(connection),
    )
  }

  create(data: RoomCreationData, creator?: CreatorData): boolean {
    return this.liveRoom.create(data, creator)
  }

  getRoom(): RoomResponse {
    const room = this.liveRoom.getRoom()
    return room ? { status: "ok", room } : { status: this.liveRoom.missingReason() }
  }

  apply(action: RoomAction): RoomResponse {
    const room = this.liveRoom.apply(action)
    return room ? { status: "ok", room } : { status: this.liveRoom.missingReason() }
  }

  recreateIfLost(data: RoomCreationData): Room | undefined {
    return this.liveRoom.recreateIfLost(data)
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected a WebSocket", { status: 426 })
    }
    const deviceId = new URL(request.url).searchParams.get(DEVICE_QUERY_PARAMETER)?.trim()
    if (!deviceId) return new Response("Invalid device", { status: 400 })

    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server, [deviceId])
    server.serializeAttachment({ aparelhoId: deviceId } satisfies Attachment)
    this.liveRoom.connect(connection(server))
    return new Response(null, { status: 101, webSocket: client })
  }

  override async webSocketMessage(): Promise<void> {
    // The runtime handles the client's ping automatically.
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    this.handleClose(ws)
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    this.handleClose(ws)
  }

  override async alarm(): Promise<void> {
    this.liveRoom.onAlarm()
  }

  private handleClose(ws: WebSocket): void {
    const { aparelhoId: deviceId } = ws.deserializeAttachment() as Attachment
    const others = this.ctx.getWebSockets(deviceId)
      .filter((other) => other !== ws && other.readyState === WebSocket.OPEN)
    if (others.length === 0) this.liveRoom.disconnect(deviceId)
  }
}
