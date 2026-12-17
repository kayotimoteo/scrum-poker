import { cartasDoBaralho, type Baralho, type Voto } from "../domain/codigo-baralho"
import type { SnapshotSala } from "../domain/snapshot"

export type ParticipanteSala = SnapshotSala["participantes"][number]

export function cartasComAtalho(baralho: Baralho) {
  return cartasDoBaralho(baralho).map((voto, indice) => ({
    voto, atalho: String(indice + 1) as `${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`,
  }))
}

export function estadoParticipante(p: Pick<ParticipanteSala, "desconectado" | "papel" | "jaVolto" | "tenhoDuvida" | "votou">, votou = p.votou) {
  if (p.desconectado) return "disconnected"
  if (p.papel === "Espectador") return "espectador"
  if (p.jaVolto) return "jaVolto"
  if (p.tenhoDuvida) return "tenhoDuvida"
  return votou ? "voted" : "pendente"
}

export function iniciais(nome: string) {
  return nome.trim().split(/\s+/).slice(0, 2).map((parte) => [...parte][0]).join("").toUpperCase()
}

export function resumirSala(snapshot: SnapshotSala, eu: ParticipanteSala, votoOtimista: Voto | null | undefined) {
  const revelada = snapshot.rodada.revelada
  const voto = !revelada && votoOtimista !== undefined ? votoOtimista : eu.voto ?? null
  const votantes = snapshot.participantes.filter((p) => p.papel === "Votante")
  return {
    voto,
    votantes,
    espectadores: snapshot.participantes.filter((p) => p.papel === "Espectador"),
    votaram: revelada ? snapshot.resultado?.metricas.quantidade ?? 0 : votantes.filter((p) => p === eu ? voto !== null : p.votou).length,
    emJaVolto: votantes.filter((p) => p.jaVolto && !p.desconectado),
    duvidas: votantes.filter((p) => p.tenhoDuvida && !p.jaVolto && !p.desconectado),
  }
}

export function distribuicao(snapshot: SnapshotSala) {
  const votos = snapshot.rodada.revelada
    ? snapshot.participantes.flatMap((p) => p.voto == null ? [] : [p.voto]).sort((a, b) => a - b)
    : []
  const frequencias: Partial<Record<Voto, number>> = {}
  for (const voto of votos) frequencias[voto] = (frequencias[voto] ?? 0) + 1
  const meio = Math.floor(votos.length / 2)
  const mediana = votos.length === 0 ? null : (votos[meio] + votos[Math.floor((votos.length - 1) / 2)]) / 2
  return { frequencias, mediana }
}

export function marcaResultado(consenso: NonNullable<SnapshotSala["resultado"]>["consenso"], aparelhoId: string) {
  if (consenso?.noConsenso.includes(aparelhoId)) return "consensus"
  if (consenso?.foraDaCurva.includes(aparelhoId)) return "outlier"
  return "none"
}
