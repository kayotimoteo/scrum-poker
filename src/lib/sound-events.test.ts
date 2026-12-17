import { expect, test } from "bun:test"
import { apply, recreateRoom, recordConnection, type Command, type Room } from "../domain/room"
import { projectRoom, DISCONNECT_GRACE_MS } from "../domain/snapshot"
import { soundsFromSnapshot } from "./sound-events"

const self = "Ana"
const now = DISCONNECT_GRACE_MS + 2
const snapshot = (room: Room) => projectRoom(room, self, now)

function act(room: Room, deviceId: string, command: Command) {
  return apply(room, { ...command, deviceId, id: String(room.recentActions.length), roundId: room.round.id }, 1)
}

function join(room: Room, name: string) {
  return act(room, name, { kind: "join", name, role: "Voter" })
}

function setupRoom() {
  const empty = recreateRoom({ code: "ABC234", name: "Team", roundId: "first", deck: 13, topic: "" }, 0)
  const ana = join(empty, self)
  return { empty, ana, pair: join(ana, "Bia") }
}

function sounds(before: Room, depois: Room) {
  return soundsFromSnapshot(snapshot(before), snapshot(depois), self)
}

test("greets the local and newly joined participants without repeating for identical snapshots or reconnections", () => {
  const { empty, ana, pair } = setupRoom()
  expect(soundsFromSnapshot(null, snapshot(empty), self)).toEqual([])
  expect(soundsFromSnapshot(null, snapshot(ana), self)).toEqual(["joined"])
  expect(sounds(empty, ana)).toEqual(["joined"])
  expect(sounds(ana, pair)).toEqual(["joined"])
  expect(sounds(pair, pair)).toEqual([])
  const offline = recordConnection(pair, "Bia", false, 1)
  expect(sounds(offline, recordConnection(offline, "Bia", true, now))).toEqual([])
})

test("distinguishes a new remote vote, a changed vote, local confirmation, and the last pending vote", () => {
  const { pair } = setupRoom()
  const biaVoted = act(pair, "Bia", { kind: "vote", vote: 5 })
  expect(sounds(pair, biaVoted)).toEqual([])
  expect(sounds(biaVoted, act(biaVoted, "Bia", { kind: "vote", vote: 8 }))).toEqual([])
  expect(sounds(biaVoted, act(biaVoted, "Bia", { kind: "clearVote" }))).toEqual([])
  expect(sounds(biaVoted, act(biaVoted, self, { kind: "vote", vote: 5 }))).toEqual(["everyone-voted"])
  const anaVoted = act(pair, self, { kind: "vote", vote: 5 })
  expect(sounds(pair, anaVoted)).toEqual([])
  expect(sounds(anaVoted, act(anaVoted, "Bia", { kind: "vote", vote: 8 }))).toEqual(["everyone-voted"])
})

test("questions, away status, and disconnects do not sound like votes", () => {
  const { pair } = setupRoom()
  const anaVoted = act(pair, self, { kind: "vote", vote: 5 })
  expect(sounds(anaVoted, act(anaVoted, "Bia", { kind: "toggleAway" }))).toEqual([])
  expect(sounds(anaVoted, recordConnection(anaVoted, "Bia", false, 1))).toEqual([])
  const everyoneVoted = act(anaVoted, "Bia", { kind: "vote", vote: 5 })
  const toggleQuestion = act(everyoneVoted, "Bia", { kind: "toggleQuestion" })
  expect(sounds(everyoneVoted, toggleQuestion)).toEqual([])
  expect(sounds(toggleQuestion, act(toggleQuestion, "Bia", { kind: "toggleQuestion" }))).toEqual([])
})

test("plays the correct reveal sound once and detects new rounds and deck changes", () => {
  const { pair } = setupRoom()
  const withSpectator = act(pair, "Eva", { kind: "join", name: "Eva", role: "Spectator" })
  const anaVoted = act(withSpectator, self, { kind: "vote", vote: 5 })
  expect(sounds(anaVoted, act(anaVoted, "Eva", { kind: "reveal" }))).toEqual(["reveal"])
  const matching = act(anaVoted, "Bia", { kind: "vote", vote: 5 })
  const revealed = act(matching, "Eva", { kind: "reveal" })
  expect(sounds(matching, revealed)).toEqual(["unanimity"])
  expect(sounds(revealed, revealed)).toEqual([])
  expect(sounds(revealed, act(revealed, "Eva", { kind: "newRound" }))).toEqual(["new-round"])
  expect(sounds(matching, act(matching, "Eva", { kind: "changeDeck", deck: 20 }))).toEqual(["new-round"])
})
