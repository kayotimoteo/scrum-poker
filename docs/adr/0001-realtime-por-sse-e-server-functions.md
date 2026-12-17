# Realtime por SSE e server functions, sem WebSocket

> **Substituída** pela [ADR 0003](./0003-salas-em-durable-objects-com-websocket.md), com a mudança para o Cloudflare Workers.

O realtime vive no servidor do próprio TanStack Start, sem um serviço de API separado. O servidor envia o snapshot completo da Sala por Server-Sent Events numa server route, e toda ação de um Participante (votar, revelar, nova rodada…) é uma chamada a uma server function. Escolhemos isso porque SSE é HTTP puro: atravessa qualquer proxy, reconecta sozinho e não depende de nenhum fornecedor. O fim do stream já diz que a pessoa caiu. Como a Sala é pequena, mandar o snapshot inteiro a cada mudança é mais simples que mandar diffs.

## Considered Options

- **socket.io num serviço NestJS separado**: é o que existia (monorepo `apps/api` + `apps/web`). Foi abandonado para ficar com um app só.
- **WebSocket nativo (crossws do Nitro)**: é bidirecional, mas o suporte no TanStack Start ainda é experimental e o proxy precisa permitir upgrade.
- **Cloudflare Workers / Durable Objects**: descartado para não prender o projeto a um fornecedor. Ele roda num container.
