import { deckCards, type Vote } from "./deck-code"
import type { Participant, RevealedRound, Room } from "./room"

export const DISCONNECT_GRACE_MS = 10_000

type PublicParticipant = Pick<Participant, "deviceId" | "name" | "role" | "hasQuestion" | "away"> & {
  disconnected: boolean
  voted: boolean
  vote?: Vote | null
}

interface Result {
  metrics: { average: number | null; minimum: Vote | null; maximum: Vote | null; count: number }
  consensus: { vote: Vote; inConsensus: readonly string[]; outliers: readonly string[] } | null
  unanimity: boolean
}

/** A revealed round in history, including the calculated result. */
export type HistoryRound = Pick<RevealedRound, "id" | "topic" | "deck" | "revealedAt" | "votes"> & {
  result: Result
}

export type RoomSnapshot = Pick<Room, "code" | "name" | "deck" | "topic" | "round" | "lastActionAt"> & {
  participants: readonly PublicParticipant[]
  pendingVoters: readonly string[]
  revealWarning: boolean
  result: Result | null
  /** Revealed rounds, newest first. */
  history: readonly HistoryRound[]
}

function projectParticipant(p: Participant, showVote: boolean, now: number): PublicParticipant {
  return {
    deviceId: p.deviceId,
    name: p.name,
    role: p.role,
    hasQuestion: p.hasQuestion,
    away: p.away,
    disconnected: !p.connected && now - p.seenAt > DISCONNECT_GRACE_MS,
    voted: p.vote !== null,
    ...(showVote ? { vote: p.vote } : {}),
  }
}

function calculateResult(
  deck: Room["deck"],
  votes: readonly { deviceId: string; vote: Vote }[],
): Result {
  const cards = deckCards(deck)
  const frequencies = cards.map((card) => votes.filter(({ vote }) => vote === card).length)
  const votedCards = cards.filter((_, index) => frequencies[index] > 0)
  const mostVotes = Math.max(...frequencies)
  const consensusIndex = frequencies.indexOf(mostVotes)
  const consensusCard = cards[consensusIndex]
  // A tie for the most votes leaves the round without consensus.
  const consensus = mostVotes > 0 && consensusIndex === frequencies.lastIndexOf(mostVotes)
    ? {
      vote: consensusCard,
      inConsensus: votes.filter(({ vote }) => vote === consensusCard).map(({ deviceId }) => deviceId),
      // Outliers are at least two positions away in the deck.
      outliers: votes.filter(({ vote }) => Math.abs(cards.indexOf(vote) - consensusIndex) >= 2)
        .map(({ deviceId }) => deviceId),
    }
    : null
  const count = votes.length
  return {
    consensus,
    metrics: {
      average: count ? votes.reduce((total, { vote }) => total + vote, 0) / count : null,
      minimum: votedCards[0] ?? null,
      maximum: votedCards.at(-1) ?? null,
      count,
    },
    unanimity: count >= 2 && mostVotes === count,
  }
}

function roomVotes(room: Room) {
  return room.participants.flatMap(({ deviceId, vote }) => vote === null ? [] : [{ deviceId, vote }])
}

/** Project the room for clients. Pass null for an unidentified device. */
export function projectRoom(room: Room, deviceId: string | null, now: number): RoomSnapshot {
  const participants = room.participants.map((p) =>
    projectParticipant(p, room.round.revealed || p.deviceId === deviceId, now),
  )
  const pendingVoters = participants
    .filter((p) => p.role === "Voter" && (!p.voted || p.hasQuestion) && !p.away && !p.disconnected)
    .map((p) => p.deviceId)
  return {
    code: room.code,
    name: room.name,
    deck: room.deck,
    topic: room.topic,
    round: room.round,
    lastActionAt: room.lastActionAt,
    participants,
    pendingVoters,
    revealWarning: pendingVoters.length > 0,
    result: room.round.revealed ? calculateResult(room.deck, roomVotes(room)) : null,
    history: [...room.history].reverse().map((round) => ({
      ...round, result: calculateResult(round.deck, round.votes),
    })),
  }
}
