import type { prefs } from "./prefs"

export function preencherCriacao({ lastRoomName, lastDeck, name, role }: Pick<
  ReturnType<typeof prefs.getState>, "lastRoomName" | "lastDeck" | "name" | "role"
>) {
  return { roomName: lastRoomName, deck: lastDeck, name, role }
}

export async function copyInvite(code: string) {
  await navigator.clipboard.writeText(new URL(`/s/${code}`, window.location.origin).href)
}

/** Return whether copying succeeded so the caller can show feedback. */
export const tryCopyInvite = (code: string) => copyInvite(code).then(() => true, () => false)
