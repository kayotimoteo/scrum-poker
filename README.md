# Scrum Poker

Aplicação de estimativas em equipe com TanStack Start e Bun.

## Desenvolvimento

Com Bun 1.4.5 instalado, execute:

```sh
bun install
bun dev
bun test
```

Acesse http://localhost:5173. Use `bun run typecheck` para verificar os tipos e `bun run build` para gerar a versão de produção.

## Docker

Execute uma única instância e monte um volume em `/data`. O caminho reservado para o SQLite é `/data/scrum-poker.sqlite` e pode ser definido com `DATABASE_PATH`.
