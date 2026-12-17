# Scrum Poker

Aplicação de estimativas em equipe com TanStack Start, publicada no Cloudflare Workers. Cada Sala vive num Durable Object.

## Desenvolvimento

Com Bun 1.4.5 e Node.js 22.18 ou mais recente instalados, execute (o Bun instala e testa; o Vite roda no Node, que o plugin do Cloudflare exige):

```sh
bun install
bun dev
bun test
```

Acesse http://localhost:5173. O `bun dev` já roda o servidor no runtime do Workers (workerd), com os Durable Objects, pelo `@cloudflare/vite-plugin`.

- `bun run typecheck` verifica os tipos. Rode `bun run cf-typegen` antes, se mudar o `cloudflare.config.ts`, para regenerar os tipos em `.cloudflare/types`.
- `bun run build` gera a versão de produção em `.cloudflare/output`, e `bun run preview` serve essa versão localmente.

## Deploy

A configuração do Worker fica em `cloudflare.config.ts`. Com a CLI `cf` autenticada, execute:

```sh
bun run deploy
```

O `cf deploy` faz o build e publica. A classe `SalaDurable` é declarada em `exports`, e o próprio deploy cria ou atualiza o Durable Object. Veja a [ADR 0003](docs/adr/0003-salas-em-durable-objects-com-websocket.md).
