# Real-time updates with SSE and server functions

[ADR 0003](./0003-durable-object-rooms-with-websockets.md) superseded this decision when the app moved to Cloudflare Workers.

A TanStack Start server route streams full room snapshots using Server-Sent Events. Participant actions such as voting, revealing, and starting a round call server functions in the same app. SSE uses HTTP, works through proxies, reconnects automatically, and is independent of hosting provider. When a stream ends, the server can mark the participant disconnected. Rooms are small enough to send full snapshots on each change.

## Considered options

- **Socket.IO in a separate NestJS service.** The former `apps/api` and `apps/web` monorepo used this approach. Moving to one app removed the separate service.
- **Native WebSockets with Nitro's crossws.** This supports two-way messaging, but TanStack Start support was experimental and proxies had to allow upgrades.
- **Cloudflare Workers and Durable Objects.** A container deployment let the project stay independent of a hosting provider.
