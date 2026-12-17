import { expect, test } from "bun:test"
import { createPrefs, PREFS_KEY } from "./prefs"

function memoryStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  const data = new Map<string, string>()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value) },
    removeItem: (key) => { data.delete(key) },
  }
}

test("preferences start with defaults and retain the device ID on reload", () => {
  const storage = memoryStorage()
  const prefs = createPrefs(storage)
  expect(prefs.getState()).toMatchObject({
    deviceId: null, name: "", role: "Voter", theme: "system",
    muted: false, volume: 0.2, lastRoom: null,
  })

  const id = prefs.getState().initialize()
  const reloadedUnchanged = createPrefs(storage)
  expect(reloadedUnchanged.getState().initialize()).toBe(id)
  prefs.getState().update({
    name: "Jordan", role: "Spectator", theme: "light", muted: true, volume: 0.4,
    lastRoomName: "Team", lastDeck: 20,
    lastRoom: { code: "ABC234", name: "Team", deck: 20, topic: "Review" },
  })

  // A previously deployed client can still read what this version writes.
  expect(JSON.parse(storage.getItem(PREFS_KEY)!)).toEqual({
    version: 0,
    state: {
      aparelhoId: id, nome: "Jordan", papel: "Espectador", tema: "claro", mudo: true, volume: 0.4,
      ultimoNomeSala: "Team", ultimoBaralho: 20,
      ultimaSala: { codigo: "ABC234", nome: "Team", baralho: 20, itemEmDiscussao: "Review" },
      fila: [],
    },
  })

  // A queued action from an older version must hydrate with its round and exact text.
  const original = JSON.parse(storage.getItem(PREFS_KEY)!)
  original.state.fila = [{
    codigo: "ABC234",
    acao: { tipo: "trocarItemEmDiscussao", id: "action-1", aparelhoId: id, rodadaId: "round-1", itemEmDiscussao: "sair" },
  }]
  storage.setItem(PREFS_KEY, JSON.stringify(original))
  const reloaded = createPrefs(storage)
  expect(reloaded.getState().initialize()).toBe(id)
  expect(reloaded.getState()).toMatchObject({
    deviceId: id, name: "Jordan", role: "Spectator", theme: "light", muted: true, volume: 0.4,
    lastRoomName: "Team", lastDeck: 20,
    lastRoom: { code: "ABC234", name: "Team", deck: 20, topic: "Review" },
    queue: [{
      code: "ABC234",
      action: { kind: "changeTopic", id: "action-1", deviceId: id, roundId: "round-1", topic: "sair" },
    }],
  })
})

test("locale preferences are additive and survive hydration", () => {
  const storage = memoryStorage()
  const prefs = createPrefs(storage)
  const deviceId = prefs.getState().initialize()
  prefs.getState().update({ name: "Ana", theme: "dark" })
  const original = JSON.parse(storage.getItem(PREFS_KEY)!)

  prefs.getState().update({ locale: "pt-BR" })
  expect(JSON.parse(storage.getItem(PREFS_KEY)!)).toEqual({
    ...original,
    state: { ...original.state, locale: "pt-BR" },
  })

  const reloaded = createPrefs(storage)
  expect(reloaded.getState().initialize()).toBe(deviceId)
  expect(reloaded.getState()).toMatchObject({ name: "Ana", theme: "dark", locale: "pt-BR" })
})
