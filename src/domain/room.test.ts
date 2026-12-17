import { expect, test } from "bun:test"
import { apply, recreateRoom, recordConnection, hasRoomExpired, type Command, type Room } from "./room"
import { projectRoom } from "./snapshot"

const start = 1_000

function initialRoom() {
  return recreateRoom({
    code: "ab23yz",
    name: "Team",
    deck: 8,
    topic: "https://example.com/item",
    roundId: "initial-round",
  }, start)
}

function act(
  room: Room,
  deviceId: string,
  command: Command,
  roundId = room.round.id,
  id = String(room.recentActions.length),
  now = room.lastActionAt + 1,
) {
  return apply(room, { ...command, deviceId, roundId, id }, now)
}

test("recreates an empty room with the shared data and an open round", () => {
  expect(initialRoom()).toMatchObject({
    code: "AB23YZ",
    name: "Team",
    deck: 8,
    topic: "https://example.com/item",
    round: { id: "initial-round", revealed: false },
    participants: [],
    lastActionAt: start,
  })
  expect(() => recreateRoom({
    code: "000000", name: "Team", deck: 8, topic: "", roundId: "other",
  }, start)).toThrow("Invalid room code")
})

test("restricts revealing, new rounds, changing the deck, and editing the topic to spectators and voting to voters", () => {
  let room = initialRoom()
  room = act(room, "a", { kind: "join", name: "Ana", role: "Voter" })
  room = act(room, "b", { kind: "join", name: "Bia", role: "Spectator" })
  room = act(room, "c", { kind: "join", name: "Caio", role: "Voter" })
  room = act(room, "a", { kind: "vote", vote: 13 })
  room = act(room, "b", { kind: "vote", vote: 5 })
  expect(room.participants.map(({ vote }) => vote)).toEqual([null, null, null])
  room = act(room, "a", { kind: "vote", vote: 5 })
  room = act(room, "a", { kind: "vote", vote: 3 })
  expect(room.round.revealed).toBe(false)
  room = act(room, "a", { kind: "clearVote" })
  expect(room.participants[0].vote).toBeNull()
  room = act(room, "a", { kind: "vote", vote: 8 })
  const round = room.round
  room = act(room, "a", { kind: "changeDeck", deck: 13 })
  room = act(room, "a", { kind: "changeTopic", topic: "Another item" })
  room = act(room, "a", { kind: "reveal" })
  expect(room).toMatchObject({ deck: 8, round, history: [], topic: "https://example.com/item" })
  expect(room.participants[0].vote).toBe(8)
  room = act(room, "b", { kind: "reveal" })
  room = act(room, "a", { kind: "clearVote" })
  room = act(room, "a", { kind: "toggleQuestion" })
  room = act(room, "a", { kind: "newRound" })
  room = act(room, "a", { kind: "vote", vote: 1 })
  expect(room.round.revealed).toBe(true)
  expect(room.participants.map(({ vote }) => vote)).toEqual([8, null, null])
  expect(room.participants[0].hasQuestion).toBe(false)
})

test("starting a new round or changing the deck discards commands from the previous round", () => {
  let room = initialRoom()
  room = act(room, "a", { kind: "join", name: "Ana", role: "Voter" })
  room = act(room, "c", { kind: "join", name: "Eva", role: "Spectator" })
  room = act(room, "a", { kind: "vote", vote: 5 })
  room = act(room, "a", { kind: "toggleQuestion" })
  room = act(room, "a", { kind: "toggleAway" })
  room = act(room, "c", { kind: "reveal" })
  room = act(room, "c", { kind: "newRound" })
  expect(room.round.id).not.toBe("initial-round")
  expect(room.round.revealed).toBe(false)
  expect(room.participants[0]).toMatchObject({ vote: null, hasQuestion: false, away: true })
  room = act(room, "a", { kind: "vote", vote: 3 })
  const previousRound = room.round.id
  room = act(room, "c", { kind: "changeDeck", deck: 13 })
  expect(room.deck).toBe(13)
  expect(room.round.id).not.toBe(previousRound)
  expect(room.participants[0].vote).toBeNull()
  room = act(room, "a", { kind: "vote", vote: 13 })
  room = act(room, "a", { kind: "vote", vote: 1 }, previousRound)
  room = act(room, "a", { kind: "clearVote" }, previousRound)
  room = act(room, "a", { kind: "toggleQuestion" }, previousRound)
  room = act(room, "c", { kind: "reveal" }, previousRound)
  room = act(room, "c", { kind: "newRound" }, previousRound)
  room = act(room, "c", { kind: "changeDeck", deck: 100 }, previousRound)
  room = act(room, "c", { kind: "changeTopic", topic: "old" }, previousRound)
  room = act(room, "a", { kind: "rename", name: "Ana Maria" }, previousRound)
  room = act(room, "b", { kind: "join", name: "Bia", role: "Voter" }, previousRound)
  room = act(room, "a", { kind: "toggleAway" }, previousRound)
  room = act(room, "a", { kind: "changeRole", role: "Spectator" }, previousRound)
  room = act(room, "a", { kind: "remove", targetId: "b" }, previousRound)
  room = act(room, "a", { kind: "leave" }, previousRound)
  expect(room.deck).toBe(13)
  expect(room.topic).toBe("https://example.com/item")
  expect(room.round.revealed).toBe(false)
  expect(room.participants).toMatchObject([
    { name: "Ana", role: "Voter", vote: 13, hasQuestion: false, away: true },
    { name: "Eva", role: "Spectator" },
    { name: "Bia", role: "Voter" },
  ])
})

test("participants can remove others, change roles, and leave", () => {
  let room = initialRoom()
  room = act(room, "a", { kind: "join", name: "Ana", role: "Voter" })
  room = act(room, "b", { kind: "join", name: "Bia", role: "Spectator" })
  room = act(room, "a", { kind: "vote", vote: 5 })
  room = act(room, "a", { kind: "toggleQuestion" })
  room = act(room, "a", { kind: "toggleAway" })
  room = act(room, "a", { kind: "changeRole", role: "Spectator" })
  expect(room.participants[0]).toMatchObject({ vote: null, hasQuestion: false, away: false })
  room = act(room, "stranger", { kind: "remove", targetId: "a" })
  expect(room.participants).toHaveLength(2)
  room = act(room, "b", { kind: "changeTopic", topic: "Next item" })
  expect(room.topic).toBe("Next item")
  room = act(room, "b", { kind: "remove", targetId: "a" })
  expect(room.participants.map(({ deviceId }) => deviceId)).toEqual(["b"])
  room = act(room, "b", { kind: "leave" })
  expect(room.participants).toEqual([])
})

test("deduplicates retries within a bounded window", () => {
  let room = initialRoom()
  room = act(room, "a", { kind: "join", name: "Ana", role: "Voter" })
  room = act(room, "a", { kind: "toggleQuestion" }, room.round.id, "toggleQuestion")
  expect(act(room, "a", { kind: "toggleQuestion" }, room.round.id, "toggleQuestion")).toBe(room)
  room = act(room, "a", { kind: "vote", vote: 13 }, room.round.id, "invalid-vote")
  expect(act(room, "a", { kind: "vote", vote: 13 }, room.round.id, "invalid-vote")).toBe(room)
  for (let index = 0; index < 512; index++) {
    room = act(room, "a", { kind: "rename", name: String(index) }, room.round.id, `name-${index}`)
  }
  expect(room.recentActions).toHaveLength(256)
  expect(room.recentActions).not.toContain("toggleQuestion")
})

test("before the reveal, each device sees only its own vote value", () => {
  let room = initialRoom()
  room = act(room, "a", { kind: "join", name: "Ana", role: "Voter" })
  room = act(room, "b", { kind: "join", name: "Bia", role: "Voter" })
  room = act(room, "a", { kind: "vote", vote: 8 })
  room = act(room, "b", { kind: "vote", vote: 3 })
  const snapshot = projectRoom(room, "a", room.lastActionAt)
  expect(snapshot.result).toBeNull()
  expect(snapshot.participants[0]).toMatchObject({ voted: true, vote: 8 })
  expect(snapshot.participants[1]).toMatchObject({ voted: true })
  expect(snapshot.participants[1]).not.toHaveProperty("vote")
  expect(snapshot).not.toHaveProperty("recentActions")
  expect(projectRoom(room, null, room.lastActionAt).participants.every((p) => !("vote" in p))).toBe(true)
})

test("counts voters with questions as pending and respects away status and the 10-second grace period", () => {
  let room = initialRoom()
  for (const deviceId of ["a", "b", "c", "d"]) {
    room = act(room, deviceId, {
      kind: "join", name: deviceId, role: deviceId === "d" ? "Spectator" : "Voter",
    })
  }
  room = act(room, "a", { kind: "toggleQuestion" })
  room = act(room, "b", { kind: "toggleAway" })
  const disconnection = room.lastActionAt + 1
  room = recordConnection(room, "c", false, disconnection)
  room = recordConnection(room, "c", false, disconnection + 5_000)
  expect(projectRoom(room, null, disconnection + 10_000).pendingVoters).toEqual(["a", "c"])
  const depois = projectRoom(room, null, disconnection + 10_001)
  expect(depois.pendingVoters).toEqual(["a"])
  expect(depois.participants[2].disconnected).toBe(true)
  room = act(room, "a", { kind: "vote", vote: 8 })
  const afterVoting = projectRoom(room, null, disconnection + 10_001)
  expect(afterVoting.participants[0]).toMatchObject({ voted: true, hasQuestion: false })
  expect(afterVoting.pendingVoters).toEqual([])
  expect(afterVoting.revealWarning).toBe(false)
  room = recordConnection(room, "c", true, disconnection + 10_002)
  expect(projectRoom(room, null, disconnection + 10_002).pendingVoters).toEqual(["c"])
})

test("away and disconnected voters with questions do not trigger a reveal warning", () => {
  let room = initialRoom()
  room = act(room, "a", { kind: "join", name: "Ana", role: "Voter" })
  room = act(room, "a", { kind: "toggleQuestion" })
  expect(projectRoom(room, null, room.lastActionAt).revealWarning).toBe(true)

  room = act(room, "a", { kind: "toggleAway" })
  expect(projectRoom(room, null, room.lastActionAt)).toMatchObject({
    revealWarning: false, pendingVoters: [],
  })
  room = act(room, "a", { kind: "toggleAway" })
  const disconnection = room.lastActionAt + 1
  room = recordConnection(room, "a", false, disconnection)
  expect(projectRoom(room, null, disconnection + 10_001)).toMatchObject({
    revealWarning: false, pendingVoters: [],
  })
})

test("reconnecting preserves the vote and profile, and presence does not extend expiration", () => {
  let room = initialRoom()
  room = act(room, "a", { kind: "join", name: "Ana", role: "Voter" })
  room = act(room, "a", { kind: "vote", vote: 5 })
  const lastAction = room.lastActionAt
  const expiration = lastAction + 12 * 60 * 60 * 1_000
  room = recordConnection(room, "a", false, lastAction + 1)
  expect(projectRoom(room, "a", lastAction + 10_002).participants[0]).toMatchObject({
    disconnected: true, vote: 5,
  })
  room = recordConnection(room, "a", true, expiration - 1)
  expect(room.lastActionAt).toBe(lastAction)
  expect(hasRoomExpired(room, expiration - 1)).toBe(false)
  expect(hasRoomExpired(room, expiration)).toBe(true)
  expect(act(room, "a", { kind: "rename", name: "Outro" }, room.round.id, "late", expiration)).toBe(room)

  room = act(room, "a", { kind: "join", name: "Outro", role: "Spectator" })
  expect(room.participants).toHaveLength(1)
  expect(room.participants[0]).toMatchObject({ name: "Ana", role: "Voter", vote: 5, connected: true })
})

test("results include metrics, consensus, and voters at least two cards away", () => {
  let room = initialRoom()
  for (const [deviceId, vote] of [["a", 8], ["b", 8], ["c", 5], ["d", 3]] as const) {
    room = act(room, deviceId, { kind: "join", name: deviceId, role: "Voter" })
    room = act(room, deviceId, { kind: "vote", vote })
  }
  room = act(room, "e", { kind: "join", name: "Eva", role: "Spectator" })
  room = act(room, "e", { kind: "reveal" })
  const snapshot = projectRoom(room, null, room.lastActionAt)
  expect(snapshot.participants.filter((p) => p.role === "Voter").map(({ vote }) => vote)).toEqual([8, 8, 5, 3])
  expect(snapshot.result).toEqual({
    metrics: { average: 6, minimum: 3, maximum: 8, count: 4 },
    consensus: { vote: 8, inConsensus: ["a", "b"], outliers: ["d"] },
    unanimity: false,
  })
})

test("projects distinct results for no votes, a tie, and unanimity", () => {
  let room = initialRoom()
  room = act(room, "a", { kind: "join", name: "Ana", role: "Voter" })
  room = act(room, "b", { kind: "join", name: "Bia", role: "Voter" })
  room = act(room, "c", { kind: "join", name: "Caio", role: "Voter" })
  room = act(room, "e", { kind: "join", name: "Eva", role: "Spectator" })
  room = act(room, "e", { kind: "reveal" })
  expect(projectRoom(room, null, room.lastActionAt).result).toEqual({
    metrics: { average: null, minimum: null, maximum: null, count: 0 },
    consensus: null,
    unanimity: false,
  })
  room = act(room, "e", { kind: "newRound" })
  room = act(room, "a", { kind: "vote", vote: 8 })
  room = act(room, "e", { kind: "reveal" })
  expect(projectRoom(room, null, room.lastActionAt).result?.unanimity).toBe(false)
  room = act(room, "e", { kind: "newRound" })
  room = act(room, "a", { kind: "vote", vote: 8 })
  room = act(room, "b", { kind: "vote", vote: 3 })
  room = act(room, "e", { kind: "reveal" })
  expect(projectRoom(room, null, room.lastActionAt).result).toMatchObject({
    consensus: null, unanimity: false,
  })
  room = act(room, "e", { kind: "newRound" })
  room = act(room, "a", { kind: "vote", vote: 8 })
  room = act(room, "b", { kind: "vote", vote: 8 })
  room = act(room, "e", { kind: "reveal" })
  expect(projectRoom(room, null, room.lastActionAt).result?.unanimity).toBe(true)
})

test("revealing adds the round to history in newest-first order", () => {
  let room = initialRoom()
  room = act(room, "a", { kind: "join", name: "Ana", role: "Voter" })
  room = act(room, "b", { kind: "join", name: "Bia", role: "Voter" })
  room = act(room, "a", { kind: "vote", vote: 3 })
  room = act(room, "b", { kind: "vote", vote: 5 })
  room = act(room, "e", { kind: "join", name: "Eva", role: "Spectator" })
  room = act(room, "e", { kind: "reveal" })
  room = act(room, "e", { kind: "reveal" })
  expect(room.history).toHaveLength(1)

  room = act(room, "e", { kind: "changeTopic", topic: "Segundo" })
  room = act(room, "e", { kind: "newRound" })
  room = act(room, "a", { kind: "vote", vote: 2 })
  room = act(room, "b", { kind: "vote", vote: 2 })
  room = act(room, "e", { kind: "reveal" })

  const { history } = projectRoom(room, "a", room.lastActionAt)
  expect(history.map((r) => r.topic)).toEqual(["Segundo", "https://example.com/item"])
  expect(history[0]).toMatchObject({
    votes: [{ name: "Ana", vote: 2 }, { name: "Bia", vote: 2 }],
    result: { unanimity: true, consensus: { vote: 2 } },
  })
  expect(history[1].result.metrics).toMatchObject({ average: 4, minimum: 3, maximum: 5 })
})
