import { expect, test } from "bun:test"
import { apply, recreateRoom, recordConnection, type Command, type Room } from "../domain/room"
import { projectRoom, DISCONNECT_GRACE_MS } from "../domain/snapshot"
import { cardsWithShortcuts, distribution, participantStatus, resultMark, resumeRoom } from "./room-model"

function act(room: Room, deviceId: string, command: Command) {
  return apply(room, { ...command, deviceId, id: String(room.recentActions.length), roundId: room.round.id }, 1)
}

function roomWithVotes() {
  let room = recreateRoom({ code: "ABC234", name: "Team", roundId: "first", deck: 13, topic: "" }, 0)
  for (const name of ["Ana", "Bia", "Caio", "Duda", "Eva"]) {
    room = act(room, name, { kind: "join", name, role: name === "Eva" ? "Spectator" : "Voter" })
  }
  room = act(room, "Ana", { kind: "vote", vote: 5 })
  room = act(room, "Bia", { kind: "vote", vote: 5 })
  room = act(room, "Caio", { kind: "vote", vote: 13 })
  return room
}

test("maps number shortcuts to card positions", () => {
  expect(cardsWithShortcuts(8).map(({ shortcut, vote }) => [shortcut, vote])).toEqual([
    ["1", 1], ["2", 2], ["3", 3], ["4", 5], ["5", 8],
  ])
  expect(cardsWithShortcuts(20).at(-1)).toEqual({ shortcut: "7", vote: 20 })
  expect(cardsWithShortcuts(100).at(-1)).toEqual({ shortcut: "9", vote: 100 })
})

test("projects optimistic votes, roles, and presence during open voting", () => {
  let room = roomWithVotes()
  room = act(room, "Bia", { kind: "toggleQuestion" })
  room = act(room, "Duda", { kind: "toggleAway" })
  room = recordConnection(room, "Caio", false, 2)
  const before = projectRoom(room, "Ana", DISCONNECT_GRACE_MS + 3)
  const [ana, bia, caio, duda, eva] = before.participants
  expect([ana, bia, caio, duda, eva].map((p) => participantStatus(p))).toEqual(["voted", "hasQuestion", "disconnected", "away", "spectator"])
  expect(resumeRoom(before, ana, null)).toMatchObject({ vote: null, votedCount: 2, spectators: [eva], awayParticipants: [duda], questions: [bia] })
  expect(resumeRoom(before, ana, 8)).toMatchObject({ vote: 8, votedCount: 3 })
  expect(distribution(before)).toEqual({ frequencies: {}, median: null })
})

test("retains the confirmed vote and the result marks calculated by the domain", () => {
  const room = act(roomWithVotes(), "Eva", { kind: "reveal" })
  const depois = projectRoom(room, "Ana", 1)
  const consensus = depois.result?.consensus ?? null
  expect(distribution(depois)).toEqual({ frequencies: { 5: 2, 13: 1 }, median: 5 })
  expect(resumeRoom(depois, depois.participants[0], 8)).toMatchObject({ vote: 5, votedCount: 3 })
  expect(resultMark(consensus, "Ana")).toBe("consensus")
  expect(resultMark(consensus, "Caio")).toBe("outlier")
  expect(resultMark(consensus, "Duda")).toBe("none")
  const tied = act(room, "Duda", { kind: "newRound" })
  const first = act(tied, "Ana", { kind: "vote", vote: 3 })
  const second = act(first, "Bia", { kind: "vote", vote: 8 })
  const revealed = projectRoom(act(second, "Eva", { kind: "reveal" }), "Ana", 1)
  expect(distribution(revealed).median).toBe(5.5)
  expect(revealed.result?.consensus).toBeNull()
})
