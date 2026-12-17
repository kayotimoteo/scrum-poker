import "@tanstack/react-start/server-only"
import { exports } from "cloudflare:workers"
import type { SalaDurable } from "./sala-durable"

/** O Durable Object da Sala com este código canônico. */
export function salaDurable(codigo: string): DurableObjectStub<SalaDurable> {
  const { SalaDurable } = exports as unknown as { SalaDurable: DurableObjectNamespace<SalaDurable> }
  return SalaDurable.getByName(codigo)
}
