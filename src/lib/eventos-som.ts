import type { SnapshotSala } from "../domain/snapshot"

export type SomSala = "entrou" | "meu-voto" | "voto-outro" | "todos-votaram" | "revelar" | "unanimidade" | "nova-rodada"

export function sonsDoSnapshot(anterior: SnapshotSala | null, atual: SnapshotSala, aparelhoId: string): SomSala[] {
  if (!atual.participantes.some((p) => p.aparelhoId === aparelhoId)) return []
  if (!anterior || anterior.codigo !== atual.codigo) return ["entrou"]

  const antes = new Map(anterior.participantes.map((p) => [p.aparelhoId, p]))
  if (!antes.has(aparelhoId)) return ["entrou"]
  const sons: SomSala[] = []
  if (atual.participantes.some((p) => !antes.has(p.aparelhoId))) sons.push("entrou")

  if (!atual.rodada.revelada && atual.rodada.id !== anterior.rodada.id) {
    sons.push("nova-rodada")
  } else if (atual.rodada.revelada && (atual.rodada.id !== anterior.rodada.id || !anterior.rodada.revelada)) {
    sons.push(atual.resultado?.unanimidade ? "unanimidade" : "revelar")
  } else if (!atual.rodada.revelada) {
    const votosNovos = new Set(atual.participantes
      .filter((p) => p.votou && antes.get(p.aparelhoId)?.votou === false)
      .map((p) => p.aparelhoId))
    if (anterior.pendentes.length > 0 && atual.pendentes.length === 0 &&
        anterior.pendentes.every((id) => votosNovos.has(id))) {
      sons.push("todos-votaram")
    } else if ([...votosNovos].some((id) => id !== aparelhoId)) {
      sons.push("voto-outro")
    }
  }
  return sons
}
