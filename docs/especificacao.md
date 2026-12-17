# Especificação — Scrum Poker (reescrita)

Decisões de produto e de stack para a reescrita na branch `rewrite`. Os termos seguem o [GLOSSARY.md](../GLOSSARY.md), e as decisões de arquitetura estão em [docs/adr](./adr).

## A UI é o canvas do Doop: seguir à risca

**Fonte da verdade visual: https://doop.ktj.app/c/XuhDH-jmx9**. O canvas é a UI escolhida, não uma referência solta. Cada tela e cada componente é implementado como está lá: layout, espaçamentos, tokens, estados, textos e atalhos.

- Página **Scrum Poker**, Direção B ("Instrumento de precisão"). Cada tela existe em escuro (`tech`) e claro (`tech-light`):
  - B1: Início
  - B1b: Criar sala
  - B2: Entrar pelo link
  - B3: Votação aberta
  - B4 e B4b: Resultado
  - B5: Mobile com "Já volto"
- Página **Components**: AppHeader, ActionButton, Kbd, RoomCodeField, InputField, RoleOption, VoteKey, ParticipantTile, MemberRow, Metric, VoteProgress, ConsensusScale, StatusToggle, AwayToggle, SegmentOption, TopicField, StatusPill e Icon (Phosphor bold).
- Guias do canvas: "Fluxo da sala e papéis" e "Redesign — Scrum Poker".
- Os tokens dos temas `tech` e `tech-light` viram as variáveis CSS do shadcn. Os valores padrão e o tema `light` pertencem à Direção A (feltro), que foi descartada.
- Antes de implementar uma tela, leia o frame com as ferramentas do Doop (`get_frame` / `get_frame_screenshot`) e compare o resultado com o screenshot do frame.

### Onde as decisões abaixo divergem do canvas

Estas mudanças foram decididas depois que o canvas foi desenhado. **Elas precisam ser desenhadas no Doop antes de serem implementadas**, para que o canvas continue sendo a fonte da verdade:

1. **Permissões iguais para todos.** O Votante também revela (R), abre Nova rodada (N), troca o Item em discussão e troca o Baralho. Por isso o aviso "Aguardando <quem conduz> abrir a próxima rodada" do B4b sai, e entram os botões. O papel só decide se a pessoa vota.
2. **Nomes dos papéis:** "Votante" e "Espectador". Os textos "Quem conduz", "Conduzir" e "Você está assistindo" passam a usar "Espectador".
3. **Código da sala com 6 caracteres** (o canvas mostra 10).
4. **Estado Desconectado** no ParticipantTile e no MemberRow, e a ação **Remover da sala**.
5. **Faixa "Reconectando…"**.
6. **Botão de mudo** (atalho M) e **folha de atalhos** (?).
7. **"Voltar para a sala ABC123"** na tela inicial.
8. **Momento de Unanimidade** no Resultado.

## Stack

- **TanStack Start** (React 19), num app só, na raiz do repo. Sem monorepo.
- **Bun** para instalação, scripts, testes (`bun test`) e runtime.
- **shadcn** com **Base UI**, estilo **vega**, tematizado com os tokens do canvas.
- **Zustand**:
  - a store `room` recebe o snapshot da Sala por SSE e só lê dele, porque o servidor é a fonte da verdade;
  - a store `prefs` é persistida no aparelho.
  - O Voto aparece otimista na hora e é reconciliado com o próximo snapshot.
- **TanStack Hotkeys 1.0** (`@tanstack/react-hotkeys`).
- **motion** (motion/react) para animações, com CSS e WAAPI para os detalhes.
- Realtime: veja a [ADR 0001](./adr/0001-realtime-por-sse-e-server-functions.md). Persistência: veja a [ADR 0002](./adr/0002-salas-em-memoria-com-gravacao-em-sqlite.md).
- Deploy: um `Dockerfile` na raiz, com uma instância só, numa VPS, e um volume para o SQLite. Sem staging: só a `main`. A branch `staging` é apagada depois do merge da `rewrite`.
- Idioma: só PT-BR, sem i18n.
- Sem login: cada aparelho tem um id persistente.

## Sala

- **URL:** `/s/$codigo`.
- **Código da sala:** 6 caracteres, sem diferenciar maiúsculas e sem caracteres ambíguos (sem 0/O nem 1/l/I).
- **Baralho:** escolhido na criação (o maior valor: 8, 13, 20, 40 ou 100). Pode ser trocado entre rodadas, e a troca zera os votos.
- **Revelar:** sempre manual. Se houver Pendentes ou alguém com Tenho dúvida, aparece um aviso que não bloqueia. Não existe revelação automática.
- **Expiração:** a Sala expira 12 h depois da última ação.
- **Unanimidade:** ao revelar, todos os Votos são iguais e há pelo menos dois. Quem não votou não conta. Tem som e animação próprios.

## Preferências guardadas no aparelho

Guardar: nome, último papel, último nome de sala, último Baralho, tema, mudo e volume, a última sala e o id do aparelho.

- **Entrar pelo link:** se já existe um nome salvo, a pessoa entra direto com o nome e o papel guardados, sem formulário. Dentro da sala ela pode trocar o nome e o papel, e a troca também fica salva. Na primeira vez no aparelho, aparece o formulário do B2.
- **Criar sala:** o formulário vem preenchido com o último nome de sala, o Baralho e o papel. Basta um clique ou `Enter`.
- **Tema:** segue o do sistema até a pessoa escolher um.
- **Tela inicial:** mostra "Voltar para a sala ABC123" enquanto a última sala existir.

## Resiliência

- **Restart do servidor:** as Salas são recarregadas do SQLite (ADR 0002).
- **Desconectado:** o selo aparece depois de 10 s sem conexão. A pessoa mantém o lugar e o Voto, e não conta como Pendente. Ela sai da Sala por "Sair", por "Remover da sala" (feito por outro Participante) ou quando a Sala expira.
- **Sinal de vida:** o servidor manda um a cada 15 s. Se passar 35 s sem ele, o cliente reconecta.
- **Reconexão imediata com snapshot completo** quando:
  - a aba volta a ficar visível (`visibilitychange`);
  - a rede volta (`online`);
  - a página sai do bfcache (`pageshow`).
  - Enquanto isso, uma faixa discreta mostra "Reconectando…".
- **Ações offline** vão para uma fila no aparelho e são reenviadas na reconexão. Cada ação leva um id (para não ser aplicada duas vezes) e o id da Rodada. O servidor descarta ações de uma Rodada que já mudou.
- **Sala perdida no servidor:** o primeiro cliente que reconectar recria a Sala com o mesmo código, nome, Baralho e Item em discussão, mas sem os Votos.

## Atalhos

Os atalhos ficam desligados enquanto o foco está num campo de texto. As teclas seguem o canvas.

| Tecla | Ação |
|---|---|
| `1`…`9` | votar na carta correspondente, na ordem do Baralho |
| `Esc` | desfazer o próprio Voto |
| `D` | Tenho dúvida |
| `A` | Já volto |
| `R` | Revelar |
| `N` | Nova rodada |
| `T` | focar o Item em discussão |
| `M` | mudo |
| `?` | folha de atalhos |

## Animações

Seguir as skills de animação do Emil Kowalski (animate, motion-react, css-animations, animation-accessibility, animation-performance). Toda animação tem uma variante para `prefers-reduced-motion`. Antes de codar, rode a skill **motion-brief** para cada momento marcante e grave o brief em `docs/motion/<momento>.md`:

1. Entrar na sala.
2. Votar: a tecla e o tile da própria pessoa.
3. Revelar: as cartas virando em sequência e as métricas e a ConsensusScale entrando.
4. **Unanimidade**: o momento especial, único e marcante sem ser barulhento.
5. Nova rodada.

## Sons

- Os sons são gerados **uma vez** com o ElevenLabs (Sound Effects), revisados pelo Kayo e versionados em `public/sounds` como arquivos curtos `.ogg` com fallback `.mp3`.
- O app **não** chama o ElevenLabs em tempo de execução. Os sons tocam via Web Audio, em volume baixo e ligados por padrão.
- O botão de mudo (M) e o volume ficam guardados no aparelho.
- O MCP do ElevenLabs precisa estar autenticado (`/mcp`) na sessão que for gerar os sons.

Prompts de partida (ajuste depois de ouvir):

| Som | Quando | Prompt / direção | Duração |
|---|---|---|---|
| `entrou` | alguém entra na Sala | soft wooden tap with a tiny airy shimmer, warm, very quiet UI notification | ~0.4 s |
| `meu-voto` | a pessoa vota | crisp mechanical keyboard key press, single, clean, satisfying, close-miked | ~0.15 s |
| `voto-outro` | outra pessoa vota | extremely soft muted tick, like a pencil tapping paper, barely audible | ~0.1 s |
| `todos-votaram` | o último Pendente vota | two-note gentle ascending glass chime, soft attack, calm "ready" feeling | ~0.6 s |
| `revelar` | ao Revelar | quick cascade of playing cards being flipped on felt, light and fast | ~0.7 s |
| `unanimidade` | Revelar com Unanimidade | warm magical shimmer rising into a soft bright bell chord with sparkling tail, celebratory but delicate, not loud | ~1.8 s |
| `nova-rodada` | Nova rodada | short soft card shuffle, riffle then settle | ~0.6 s |

Tenho dúvida e Já volto não têm som.
