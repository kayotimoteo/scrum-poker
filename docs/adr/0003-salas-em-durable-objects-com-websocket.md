# Salas em Durable Objects, com WebSocket com hibernação

Substitui a [ADR 0001](./0001-realtime-por-sse-e-server-functions.md) e a [ADR 0002](./0002-salas-em-memoria-com-gravacao-em-sqlite.md).

O app roda no Cloudflare Workers. Lá não existe um processo único: cada requisição pode cair numa instância diferente, e nenhuma delas guarda estado de forma confiável. Por isso cada Sala vive num Durable Object próprio (`SalaDurable`), endereçado pelo Código da sala. O Cloudflare garante uma única instância por Sala, e todas as requisições dela passam por essa instância: as ações dos Participantes e as conexões ao vivo. É o "processo único" da ADR 0002, só que por Sala.

- **Estado:** a Sala fica gravada no SQLite do próprio Durable Object (`ctx.storage.kv`), a cada mudança. Sobrevive à hibernação, a um deploy e a uma reinicialização do objeto.
- **Realtime:** o servidor envia o snapshot completo da Sala por WebSocket. As ações continuam sendo server functions, que chamam o Durable Object por RPC. O `src/server.ts` encaminha `/api/salas/:codigo/eventos` direto para o objeto da Sala, antes do roteador do TanStack Start.
- **Hibernação:** os WebSockets usam a API de hibernação (`ctx.acceptWebSocket`). Enquanto ninguém age, o objeto sai da memória e não conta duração. O sinal de vida é um `ping` do cliente a cada 15 s, que o runtime responde com `pong` sem acordar o objeto (`setWebSocketAutoResponse`).
- **Tempo:** sem timers em segundo plano. Um único `alarm()` cobre a expiração da Sala, o fim da tolerância de desconexão (para republicar o selo de Desconectado) e a limpeza do código reservado de uma Sala expirada, 7 dias depois.
- **Código:** a lógica da Sala fica em `src/server/sala-viva.ts`, sem dependência do Cloudflare, e é testada com `bun test`. O `src/server/sala-durable.ts` só liga essa lógica ao storage, ao alarme e aos WebSockets.

## Considered Options

- **Bun num container (ADRs 0001 e 0002):** funciona, mas exige uma VPS e um volume para operar.
- **Workers só com memória:** o estado de cada instância é isolado, então um Participante podia votar sem os outros verem, e a Sala sumia quando a instância era reciclada.
- **SSE saindo do Durable Object:** funciona, mas uma conexão SSE aberta impede a hibernação. O objeto ficaria cobrando duração o tempo todo, e o plano Free comporta só umas 29 horas de Sala aberta por dia.

## Consequences

- O projeto agora depende do Cloudflare (Workers e Durable Objects).
- No plano Free, passar da cota diária gera erro e não cobrança. Com hibernação, uma Sala parada não consome duração.
- Uma Sala expira 12 h depois da última ação de qualquer Participante, e não quando fica vazia.
- Quando o objeto volta à memória, quem aparece conectado mas não tem WebSocket aberto passa a constar como desconectado.
- Se um cliente ainda tem aberta uma Sala que não existe mais, e o código não está reservado, o primeiro cliente a reconectar a recria com o mesmo Código da sala, nome, Baralho e Item em discussão, mas sem os Votos.
