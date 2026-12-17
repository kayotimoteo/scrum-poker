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
      SalaDurable: { type: "durable-object", storage: "sqlite" },
    },
  },
} satisfies CloudflareConfig;
