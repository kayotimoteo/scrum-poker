import "@tanstack/react-start/server-only"
import { exports } from "cloudflare:workers"
import type { SalaDurable } from "./room-durable"

/** Return the Durable Object for this canonical room code. */
export function roomDurable(code: string): DurableObjectStub<SalaDurable> {
  const { SalaDurable } = exports as unknown as { SalaDurable: DurableObjectNamespace<SalaDurable> }
  return SalaDurable.getByName(code)
}
