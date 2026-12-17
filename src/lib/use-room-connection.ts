import { useEffect } from "react"
import { useStore } from "zustand"
import { connect } from "./connect-room"
import { soundsFromSnapshot } from "./sound-events"
import { join, sendAction, recreateRoom, roomExists } from "./room-functions"
import { prefs } from "./prefs"
import { createRoomStore } from "./room"
import { playRoomSound } from "./room-sounds"

export const room = createRoomStore(prefs, {
  connect,
  join: (data) => join({ data }),
  sendAction: (data) => sendAction({ data }),
  recreateRoom: (data) => recreateRoom({ data }),
})

export function useRoom<T>(selector: (state: ReturnType<typeof room.getState>) => T): T {
  return useStore(room, selector)
}

export function useRoomConnection(code: string, expired: boolean): void {
  useEffect(() => {
    const unsubscribeSounds = room.subscribe((current, previous) => {
      const { snapshot } = current
      const { deviceId } = prefs.getState()
      if (!snapshot || snapshot === previous.snapshot || !deviceId || previous.status === "reconnecting") return
      for (const sound of soundsFromSnapshot(previous.snapshot, snapshot, deviceId)) void playRoomSound(sound)
    })
    const close = room.getState().open(code, expired)
    return () => {
      unsubscribeSounds()
      close()
    }
  }, [code, expired])
}

/** Look up the room on the client when the home page mounts. */
export async function getResumableRoom() {
  if (typeof window === "undefined") return null
  prefs.getState().initialize()
  const { lastRoom } = prefs.getState()
  if (!lastRoom) return null
  try {
    if (!await roomExists({ data: lastRoom.code })) return null
    const current = prefs.getState().lastRoom
    return current?.code === lastRoom.code ? current : null
  } catch {
    return null
  }
}
