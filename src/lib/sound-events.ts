import type { RoomSnapshot } from "../domain/snapshot"

export type RoomSound = "joined" | "own-vote" | "everyone-voted" | "reveal" | "unanimity" | "new-round"

export function soundsFromSnapshot(previous: RoomSnapshot | null, current: RoomSnapshot, deviceId: string): RoomSound[] {
  if (!current.participants.some((p) => p.deviceId === deviceId)) return []
  if (!previous || previous.code !== current.code) return ["joined"]

  const before = new Map(previous.participants.map((p) => [p.deviceId, p]))
  if (!before.has(deviceId)) return ["joined"]
  const sounds: RoomSound[] = []
  if (current.participants.some((p) => !before.has(p.deviceId))) sounds.push("joined")

  if (!current.round.revealed && current.round.id !== previous.round.id) {
    sounds.push("new-round")
  } else if (current.round.revealed && (current.round.id !== previous.round.id || !previous.round.revealed)) {
    sounds.push(current.result?.unanimity ? "unanimity" : "reveal")
  } else if (!current.round.revealed) {
    const newVotes = new Set(current.participants
      .filter((p) => p.voted && before.get(p.deviceId)?.voted === false)
      .map((p) => p.deviceId))
    if (previous.pendingVoters.length > 0 && current.pendingVoters.length === 0 &&
        previous.pendingVoters.every((id) => newVotes.has(id))) {
      sounds.push("everyone-voted")
    }
  }
  return sounds
}
