# Contributing to Scrum Poker

## Work from your fork

Follow the [README setup instructions](README.md#getting-started) to fork the repository, clone it, and add the original repository as `upstream`.

Start a branch from the latest upstream `main`.

```sh
git fetch upstream
git switch -c fix/room-reconnect upstream/main
```

Keep each pull request focused on one change. Write a short, imperative commit subject such as `Fix room reconnect after waking the device`. Push your branch to your fork and open a pull request against the original repository's `main` branch.

```sh
git push -u origin fix/room-reconnect
```

Describe what changed, why it changed, and how you verified it. Include screenshots or a short recording for visible UI changes.

## License of contributions

Contributions are accepted under the project's license, [AGPL-3.0-only](LICENSE) with the attribution term in [NOTICE](NOTICE).

## Verify your changes

Keep both checks passing before opening or updating a pull request.

```sh
bun test
bun run typecheck
```

If the Worker types are missing or you changed `cloudflare.config.ts`, run `bun run cf-typegen` before type checking. For changes to the room flow, use `bun dev` and open the room in separate browser profiles or devices so you can verify it as different participants.

## Update documentation

- Use the [project glossary](GLOSSARY.md) for terms such as room, voter, spectator, and round. Update it when those terms or their meanings change.
- Architecture decision records live in `docs/adr/`. Document significant architecture decisions there, including the alternatives considered and the consequences. The [project documentation](docs/) also has the product notes and animation briefs.

## Translations

Add each user-facing message to `messages/en.json` and `messages/pt-BR.json` with the same key and named placeholders. Import the generated message from `src/paraglide/messages.js` and pass it to `useTranslate()` in React components. Run `bun run translations:compile` to refresh generated messages outside Vite.

For another locale, add its BCP 47 tag to `project.inlang/settings.json` and the locale resolver in `src/i18n/locale.ts`, then add a complete dictionary and a switcher option. Check the rendered layout, validation, and metadata in each locale. The development component gallery uses English.
