import { mock } from "bun:test"

// Só existe no runtime do Cloudflare. Os testes não chegam a chamar os Durable Objects.
mock.module("cloudflare:workers", () => ({ exports: {}, DurableObject: class {} }))
