# Durable Object rooms with hibernating WebSockets

Supersedes [ADR 0001](./0001-realtime-with-sse-and-server-functions.md) and [ADR 0002](./0002-in-memory-rooms-with-sqlite-persistence.md).

The app runs on Cloudflare Workers, where requests can reach different instances. A Durable Object addressed by the room code provides one authoritative instance per room. Participant actions and live connections pass through that object. This applies the single-process design of ADR 0002 at room scope.

- **State.** Each change is written to the object's SQLite storage (`ctx.storage.kv`). The state survives hibernation, deployment, and restarts.
- **Real-time updates.** The server sends a full snapshot over WebSocket. Server functions call the object through RPC for actions. [The server entry](../../src/server.ts) forwards the original `/api/salas/:code/eventos` endpoint to the room object ahead of the TanStack Start router.
- **Hibernation.** WebSockets use `ctx.acceptWebSocket`. Idle objects leave memory and accrue no duration. Every 15 seconds the client sends `ping`, and the runtime answers `pong` through `setWebSocketAutoResponse` without waking the object.
- **Timing.** One `alarm()` handles room expiry, the grace period before publishing disconnected status, and removal of expired room codes after seven days.
- **Code.** [Live room logic](../../src/server/live-room.ts) is independent of Cloudflare and runs in `bun test`. [The Durable Object adapter](../../src/server/room-durable.ts) supplies storage, alarms, and sockets. The original `SalaDurable` class and binding stay in place for existing objects.

## Considered options

- **Bun in a container (ADRs 0001 and 0002).** This requires operating a VPS and persistent volume.
- **Worker memory only.** Instances would have separate room state. Participants could miss each other's votes, and recycling an instance would lose its rooms.
- **SSE from a Durable Object.** An open SSE stream prevents hibernation. At the time of the decision, the Free plan's duration quota covered roughly 29 hours of open-room time per day.

## Consequences

- The project depends on Cloudflare Workers and Durable Objects.
- On the Free plan, requests beyond the daily quota fail. Hibernating rooms accrue no idle duration.
- A room expires 12 hours after the latest action.
- After hibernation, any participant marked connected without an open WebSocket is marked disconnected.
- If a client still has a lost room open and its code is available, the first client to reconnect recreates it with the same code, name, deck, and topic and an empty round.
