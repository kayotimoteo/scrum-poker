import { mock } from "bun:test"

// The tests stub the Cloudflare module and never call Durable Objects.
mock.module("cloudflare:workers", () => ({ exports: {}, DurableObject: class {} }))
