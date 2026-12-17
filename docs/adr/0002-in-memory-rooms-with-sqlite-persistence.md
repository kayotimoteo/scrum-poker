# In-memory rooms with SQLite persistence

[ADR 0003](./0003-durable-object-rooms-with-websockets.md) superseded this decision when the app moved to Cloudflare Workers.

One Bun process keeps rooms in memory and writes each change immediately to a SQLite file using `bun:sqlite` on a Docker volume. The server reloads its rooms on startup so teams can resume after a power failure, restart, or deployment. SQLite backs up the in-memory state. Because separate processes would have different room state, the app runs as a single instance.

## Considered options

- **Memory only.** The previous `roomStore.ts` implementation lost active rounds on restart.
- **Postgres or Redis.** Running another service was disproportionate for a small team and short-lived rooms.
- **Cloudflare Durable Objects.** The container deployment avoided dependence on a hosting provider.

## Consequences

- A room expires 12 hours after the latest participant action. An outage can disconnect the whole team at once without ending the room.
- If a client still has a room open after the server loses it, the first client to reconnect recreates it with the same code, name, deck, and topic and an empty round.
