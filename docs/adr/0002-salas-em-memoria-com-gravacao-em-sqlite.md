# Salas em memória num único processo, gravadas em SQLite

> **Substituída** pela [ADR 0003](./0003-salas-em-durable-objects-com-websocket.md), com a mudança para o Cloudflare Workers.

As Salas vivem em memória num único processo Bun, e cada mudança também é gravada na hora num arquivo SQLite (`bun:sqlite`) num volume do Docker. Ao subir, o servidor recarrega as Salas, e o time continua a Rodada depois de uma queda de energia, de um reboot ou de um deploy. O SQLite aqui não é um banco de domínio: é só a cópia de segurança do estado em memória. Por isso o app **não escala horizontalmente**: duas instâncias teriam Salas diferentes.

## Considered Options

- **Só memória**: era o modelo antigo (`roomStore.ts`). Foi descartado porque um restart apagava todas as Rodadas em andamento.
- **Postgres/Redis**: é mais um serviço para operar, e não se justifica para um time pequeno e Salas efêmeras.
- **Estado no Cloudflare Durable Objects**: descartado para não prender o projeto a um fornecedor.

## Consequences

- Uma Sala expira 12 h depois da última ação de qualquer Participante, e não quando fica vazia: depois de uma queda, todos ficam desconectados ao mesmo tempo.
- Se o servidor perder uma Sala que um cliente ainda tem aberta, o primeiro cliente a reconectar a recria com o mesmo Código da sala, nome, Baralho e Item em discussão, mas sem os Votos.
