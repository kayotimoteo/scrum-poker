![Scrum Poker — Estimate together, one card at a time](.github/assets/banner.png)

# Scrum Poker

Scrum Poker is a real-time planning poker app for teams estimating work together. Create a room, share the invite link, and reveal everyone's votes at once.

The interface is available in English and Brazilian Portuguese (pt-BR).

## Features

- Start a room and invite teammates by link or room code. No sign-in required.
- Use a configurable Fibonacci-style deck. Voters can change or clear their private vote until a spectator reveals the cards.
- Set the item under discussion as text or a link, signal that you have a question or are stepping away, and start a new round when the team is ready.
- See the vote breakdown and celebrate unanimous votes with an animation and sound.
- Switch between English and Brazilian Portuguese from the header. Shared room links work in either language.
- Switch between light and dark themes, mute sounds, and use keyboard shortcuts to vote or run a round.

## Tech stack

- **Application** — TanStack Start, React 19, TypeScript, and Vite
- **Interface** — Tailwind CSS 4, shadcn/ui, Base UI, and Motion
- **Client state** — Zustand
- **Hosting and real-time rooms** — Cloudflare Workers, with one SQLite-backed Durable Object per room and live updates over WebSockets

## Getting started

Install Bun 1.4.5 and Node.js 22.18 or later. Bun installs dependencies and runs the tests. Vite runs on Node.js, as required by the Cloudflare plugin.

1. Open the [Scrum Poker repository on GitHub](https://github.com/kayotimoteo/scrum-poker) and select **Fork**.
2. Clone your fork and add the original repository as `upstream`. Replace `YOUR_GITHUB_USERNAME` with your GitHub username.

   ```sh
   git clone https://github.com/YOUR_GITHUB_USERNAME/scrum-poker.git
   cd scrum-poker
   git remote add upstream https://github.com/kayotimoteo/scrum-poker.git
   ```

3. Install dependencies and start the dev server.

   ```sh
   bun install
   bun dev
   ```

Open [http://localhost:5173](http://localhost:5173). The Cloudflare Vite plugin (`@cloudflare/vite-plugin`) runs the Worker and its Durable Objects locally in `workerd`.

| Command | What it does |
| --- | --- |
| `bun test` | Run the test suite. |
| `bun run typecheck` | Check TypeScript types. |
| `bun run cf-typegen` | Generate Worker types in `.cloudflare/types`. Run this before type checking after changing `cloudflare.config.ts` or if the generated types are missing. |
| `bun run build` | Build for production into `.cloudflare/output`. |
| `bun run preview` | Serve the production build locally after building it. |

## Deploy your own copy

The Worker configuration lives in [`cloudflare.config.ts`](cloudflare.config.ts). Set `worker.name` to the name you want to use in your Cloudflare account, authenticate the `cf` CLI, and deploy.

```sh
bun run cf auth login
bun run deploy
```

The deploy script runs `cf deploy`, which builds and publishes the Worker. The deploy also provisions or updates the Durable Object namespace declared in the Worker configuration. Each room gets its own object instance as needed.

## Project structure

| Directory | Contents |
| --- | --- |
| `src/components/` | Shared UI components |
| `src/domain/` | Room and voting rules |
| `src/lib/` | Client utilities, preferences, and room connections |
| `src/room/` | Active room screen and its view model |
| `src/routes/` | TanStack Start routes |
| `src/server/` | Server-side room logic and Durable Object integration |
| [`docs/`](docs/) | Product notes, architecture decision records in `docs/adr/`, and animation briefs |

## Contributing

See the [contributing guide](CONTRIBUTING.md) for the fork workflow, checks, and translation guidelines.

### Translations

Add new message keys to both [English](messages/en.json) and [Brazilian Portuguese](messages/pt-BR.json), then use the generated Paraglide message in the UI. To add a locale, follow the [translation workflow](CONTRIBUTING.md#translations).

## License

Scrum Poker is licensed under the [GNU AGPL-3.0-only](LICENSE). You can use, change, host, and sell it, for personal or commercial purposes. If you distribute it, or let others use a modified version over a network, you must offer them the source code under the same license.

[NOTICE](NOTICE) adds an attribution term under section 7(b): copies and modified versions keep "Scrum Poker by Kayo Timoteo", with a link to this repository, visible in their interface.
