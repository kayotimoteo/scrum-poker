import type { SnapshotSala } from "../domain/snapshot"

export const INTERVALO_SINAL_DE_VIDA_MS = 15_000
export const LIMITE_SEM_SINAL_DE_VIDA_MS = 35_000

export type MotivoAusenciaSala = "sala-perdida" | "sala-expirada"

export type EventosSala = {
  snapshot: SnapshotSala
  "sinal-de-vida": Record<string, never>
  "sala-perdida": Record<string, never>
  "sala-expirada": Record<string, never>
}
