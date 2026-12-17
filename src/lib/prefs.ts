import { useEffect } from "react"
import { useStore } from "zustand"
import { persist } from "zustand/middleware"
import { createStore } from "zustand/vanilla"
import { decodeRoomData, encodeRoomData, type Wire } from "./room-compatibility"
import type { Deck } from "../domain/deck-code"
import type { RoomAction, RoomData, Role } from "../domain/room"
import { isLocale, localeCookie, type Locale } from "../i18n/locale"

export type LastRoom = Omit<RoomData, "roundId">
export type Theme = "system" | "dark" | "light"
export const PREFS_KEY = "scrum-poker:prefs"
export type PendingAction = { code: string; action: RoomAction }
type BrowserStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">

interface Preferences {
  deviceId: string | null
  name: string
  role: Role
  lastRoomName: string
  lastDeck: Deck
  theme: Theme
  locale?: Locale
  muted: boolean
  volume: number
  lastRoom: LastRoom | null
  queue: readonly PendingAction[]
}

type PreferencesStore = Preferences & {
  initialize: () => string
  update: (data: Partial<Omit<Preferences, "deviceId">>) => void
}

export function createPrefs(storage?: BrowserStorage) {
  // Access localStorage only during hydration or a write.
  const getStorage = () => storage ?? (typeof window === "undefined" ? undefined : window.localStorage)
  return createStore(persist<PreferencesStore, [], [], Preferences>((set, get, api) => ({
    deviceId: null,
    name: "",
    role: "Voter",
    lastRoomName: "",
    lastDeck: 13,
    theme: "system",
    muted: false,
    volume: 0.2,
    lastRoom: null,
    queue: [],
    initialize: () => {
      if (!api.persist.hasHydrated()) void api.persist.rehydrate()
      const existing = get().deviceId
      if (existing) return existing
      const deviceId = crypto.randomUUID()
      set({ deviceId })
      return deviceId
    },
    update: (data) => {
      set(data)
      if (typeof document !== "undefined" && isLocale(data.locale ?? undefined)) {
        document.cookie = `${localeCookie}=${data.locale}; Path=/; Max-Age=31536000; SameSite=Lax`
      }
    },
  }), {
    name: PREFS_KEY,
    skipHydration: true,
    storage: {
      getItem: (key) => {
        const json = getStorage()?.getItem(key)
        if (!json) return null
        const { state, version } = JSON.parse(json) as { state: Wire<Preferences>; version?: number }
        return { state: decodeRoomData(state), version }
      },
      setItem: (key, { state, version }) => {
        getStorage()?.setItem(key, JSON.stringify({ state: encodeRoomData(state), version }))
      },
      removeItem: (key) => { getStorage()?.removeItem(key) },
    },
  }))
}

export const prefs = createPrefs()

export function usePrefs<T>(selector: (state: ReturnType<typeof prefs.getState>) => T): T {
  useEffect(() => { prefs.getState().initialize() }, [])
  return useStore(prefs, selector)
}
