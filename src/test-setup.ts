import { mock } from "bun:test"
import { statSync } from "node:fs"
import { fileURLToPath } from "node:url"

const generated = statSync(new URL("./paraglide/messages.js", import.meta.url), { throwIfNoEntry: false })
const sources = ["../messages/en.json", "../messages/pt-BR.json", "../project.inlang/settings.json"]
if (!generated || sources.some((path) => statSync(new URL(path, import.meta.url)).mtimeMs > generated.mtimeMs)) {
  const result = Bun.spawnSync(["bun", "run", "translations:compile"], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    stdout: "inherit",
    stderr: "inherit",
  })
  if (!result.success) throw new Error("Could not compile translations for tests")
}

// The tests stub the Cloudflare module and never call Durable Objects.
mock.module("cloudflare:workers", () => ({ exports: {}, DurableObject: class {} }))
