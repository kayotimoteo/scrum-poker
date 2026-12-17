import type { CloudflareConfig } from "cf/config";

export default {
  worker: {
    name: "scrum-poker",
    compatibilityDate: "2026-12-08",
    observability: {
      enabled: true,
    },
    entrypoint: "./src/server.ts",
    exports: {
      // Uma instância por Sala. SQLite é o único armazenamento do plano Free.
      SalaDurable: { type: "durable-object", storage: "sqlite" },
    },
  },
} satisfies CloudflareConfig;
