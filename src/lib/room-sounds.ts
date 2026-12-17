import { createUISFX, getCue, type CueName, type PlayOptions, type UISFXPlayer } from "uisfx"
import type { RoomSound } from "./sound-events"
import { prefs } from "./prefs"

// Sounds from the uisfx Minimal pack.
const CUES: Record<RoomSound, CueName> = {
  "joined": "notification",
  "own-vote": "select",
  "everyone-voted": "complete",
  "reveal": "open",
  "unanimity": "achievement",
  "new-round": "start",
}

// The saved default volume of 0.2 maps to the uisfx recommended output of 0.7.
const DEFAULT_VOLUME = 0.2
const UISFX_VOLUME = 0.7

let context: AudioContext | undefined
let player: UISFXPlayer | undefined
let resuming: Promise<void> | undefined

function currentVolume() {
  const { muted, volume } = prefs.getState()
  if (muted || !Number.isFinite(volume)) return 0
  return Math.min(1, Math.max(0, volume) / DEFAULT_VOLUME * UISFX_VOLUME)
}

export function enableRoomSounds() {
  function updateVolume() {
    if (!player) return
    const volume = currentVolume()
    if (volume === 0) player.stopAll()
    player.setEnabled(volume > 0)
    player.setVolume(volume)
  }

  function unlock(event: Event) {
    if (!event.isTrusted) return
    try {
      if (!context) {
        context = new AudioContext()
        const volume = currentVolume()
        player = createUISFX({
          pack: "minimal",
          context: context,
          volume,
          enabled: volume > 0,
          // The app stores mute and volume in its own preferences.
          preferences: { storage: { getItem: () => null, setItem: () => {} } },
        })
      }
      if (context.state !== "running" && !resuming) {
        resuming = context.resume().catch(() => {}).finally(() => { resuming = undefined })
      }
    } catch {
      // Keep the interface available in browsers without Web Audio.
    }
  }

  const unsubscribePrefs = prefs.subscribe(updateVolume)
  const gestures = ["pointerup", "keydown", "click"] as const
  for (const gesture of gestures) window.addEventListener(gesture, unlock, true)
  return () => {
    unsubscribePrefs()
    for (const gesture of gestures) window.removeEventListener(gesture, unlock, true)
  }
}

async function playSound(cue: CueName, options?: PlayOptions) {
  const audio = context
  if (!audio || !player || currentVolume() === 0) return
  try {
    if (resuming) await resuming
    if (audio.state !== "running") return
    player.play(cue, options)
  } catch {
    // Audio failures do not affect room actions.
  }
}

export function playRoomSound(sound: RoomSound) {
  return playSound(CUES[sound])
}

/** Interface cues play at a lower volume than room sounds. */
export type RoomCue = "press" | "open" | "toggle-on" | "toggle-off"
const CUE_VOLUME = 0.45

export function playCue(cue: RoomCue) {
  return playSound(cue, { volume: getCue(cue).defaultVolume * CUE_VOLUME, retrigger: "restart" })
}
