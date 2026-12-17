import { deckCards, type Deck, type Vote } from "../domain/deck-code"
import type { RoomSnapshot } from "../domain/snapshot"

export type RoomParticipant = RoomSnapshot["participants"][number]

export function cardsWithShortcuts(deck: Deck) {
  return deckCards(deck).map((vote, index) => ({
    vote, shortcut: String(index + 1) as `${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`,
  }))
}

export function participantStatus(p: Pick<RoomParticipant, "disconnected" | "role" | "away" | "hasQuestion" | "voted">, voted = p.voted) {
  if (p.disconnected) return "disconnected"
  if (p.role === "Spectator") return "spectator"
  if (p.away) return "away"
  if (p.hasQuestion) return "hasQuestion"
  return voted ? "voted" : "pending"
}

export function getInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => [...part][0]).join("").toUpperCase()
}

export function resumeRoom(snapshot: RoomSnapshot, self: RoomParticipant, optimisticVote: Vote | null | undefined) {
  const revealed = snapshot.round.revealed
  const vote = !revealed && optimisticVote !== undefined ? optimisticVote : self.vote ?? null
  const voters = snapshot.participants.filter((p) => p.role === "Voter")
  return {
    vote,
    voters,
    spectators: snapshot.participants.filter((p) => p.role === "Spectator"),
    votedCount: revealed ? snapshot.result?.metrics.count ?? 0 : voters.filter((p) => p === self ? vote !== null : p.voted).length,
    awayParticipants: voters.filter((p) => p.away && !p.disconnected),
    questions: voters.filter((p) => p.hasQuestion && !p.away && !p.disconnected),
  }
}

export function distribution(snapshot: RoomSnapshot) {
  const votes = snapshot.round.revealed
    ? snapshot.participants.flatMap((p) => p.vote == null ? [] : [p.vote]).sort((a, b) => a - b)
    : []
  const frequencies: Partial<Record<Vote, number>> = {}
  for (const vote of votes) frequencies[vote] = (frequencies[vote] ?? 0) + 1
  const middle = Math.floor(votes.length / 2)
  const median = votes.length === 0 ? null : (votes[middle] + votes[Math.floor((votes.length - 1) / 2)]) / 2
  return { frequencies, median }
}

export function resultMark(consensus: NonNullable<RoomSnapshot["result"]>["consensus"], deviceId: string) {
  if (consensus?.inConsensus.includes(deviceId)) return "consensus"
  if (consensus?.outliers.includes(deviceId)) return "outlier"
  return "none"
}
