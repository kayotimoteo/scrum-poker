// Deployed clients and persisted rooms use these original Portuguese keys.
const fields = {
  action: "acao",
  average: "media",
  away: "jaVolto",
  code: "codigo",
  connected: "conectado",
  consensus: "consenso",
  count: "quantidade",
  creator: "criador",
  data: "dados",
  deck: "baralho",
  deviceId: "aparelhoId",
  disconnected: "desconectado",
  event: "evento",
  hasQuestion: "tenhoDuvida",
  history: "historico",
  inConsensus: "noConsenso",
  key: "chave",
  kind: "tipo",
  lastActionAt: "ultimaAcaoEm",
  lastDeck: "ultimoBaralho",
  lastRoom: "ultimaSala",
  lastRoomName: "ultimoNomeSala",
  leftRoom: "saiu",
  maximum: "maximo",
  metrics: "metricas",
  minimum: "minimo",
  muted: "mudo",
  name: "nome",
  outliers: "foraDaCurva",
  participants: "participantes",
  pendingVoters: "pendentes",
  queue: "fila",
  recentActions: "acoesRecentes",
  result: "resultado",
  revealWarning: "avisoRevelacao",
  revealed: "revelada",
  revealedAt: "reveladaEm",
  role: "papel",
  round: "rodada",
  roundId: "rodadaId",
  seenAt: "vistoEm",
  targetId: "alvoId",
  theme: "tema",
  topic: "itemEmDiscussao",
  unanimity: "unanimidade",
  vote: "voto",
  voted: "votou",
  votes: "votos",
} as const

export const storedThemes = { system: "sistema", dark: "escuro", light: "claro" } as const
export const storedThemeField = fields.theme

const missingReasons = { "room-lost": "sala-perdida", "room-expired": "sala-expirada" } as const
export const expiredRoomStatus = missingReasons["room-expired"]

// Translate enum values only on their own fields. Room names, IDs and topics
// can contain any of these strings and must round-trip verbatim.
const values = {
  event: { ...missingReasons, heartbeat: "sinal-de-vida" },
  kind: {
    join: "entrar",
    leave: "sair",
    remove: "remover",
    rename: "renomear",
    changeRole: "trocarPapel",
    vote: "votar",
    clearVote: "desfazerVoto",
    toggleQuestion: "alternarTenhoDuvida",
    toggleAway: "alternarJaVolto",
    reveal: "revelar",
    newRound: "novaRodada",
    changeTopic: "trocarItemEmDiscussao",
    changeDeck: "trocarBaralho",
  },
  role: { Voter: "Votante", Spectator: "Espectador" },
  status: missingReasons,
  theme: storedThemes,
} as const

type Lookup<Map, Key> = Key extends keyof Map ? Map[Key] : Key
type WireValue<Key, Value> = Key extends keyof typeof values
  ? Lookup<(typeof values)[Key], Value>
  : Wire<Value>

export type Wire<Value> = Value extends readonly unknown[]
  ? { [Index in keyof Value]: Wire<Value[Index]> }
  : Value extends object
    ? { [Key in keyof Value as Lookup<typeof fields, Key>]: WireValue<Key, Value[Key]> }
    : Value

// Infer the application shape from the server function's wire result.
type Reverse<Map> = { [Key in keyof Map as Map[Key] & string]: Key }
type AppValue<Key, Value> = Key extends keyof typeof values
  ? Lookup<Reverse<(typeof values)[Key]>, Value>
  : App<Value>
type App<Value> = Value extends readonly unknown[]
  ? { [Index in keyof Value]: App<Value[Index]> }
  : Value extends object
    ? { [Key in keyof Value as Lookup<Reverse<typeof fields>, Key>]:
        AppValue<Lookup<Reverse<typeof fields>, Key>, Value[Key]> }
    : Value

function reverse(map: Readonly<Record<string, string>>): Readonly<Record<string, string>> {
  return Object.fromEntries(Object.entries(map).map(([key, value]) => [value, key]))
}

const originalFields = reverse(fields)
const originalValues = Object.fromEntries(Object.entries(values).map(([key, map]) => [key, reverse(map)]))

function lookup<Value>(map: Readonly<Record<string, Value>>, key: string): Value | undefined {
  return Object.hasOwn(map, key) ? map[key] : undefined
}

function translate(value: unknown, toWire: boolean): unknown {
  if (Array.isArray(value)) return value.map((entry: unknown) => translate(entry, toWire))
  if (value === null || typeof value !== "object") return value
  return Object.fromEntries(Object.entries(value).map(([key, entry]: [string, unknown]) => {
    const appKey = toWire ? key : lookup(originalFields, key) ?? key
    const outputKey = toWire ? lookup(fields, key) ?? key : appKey
    const enumValues = lookup(toWire ? values : originalValues, appKey)
    const output = enumValues && typeof entry === "string"
      ? lookup(enumValues, entry) ?? entry
      : translate(entry, toWire)
    return [outputKey, output]
  }))
}

export function encodeRoomData<Value>(value: Value): Wire<Value> {
  return translate(value, true) as Wire<Value>
}

export function decodeRoomData<Value>(value: Value): App<Value> {
  return translate(value, false) as App<Value>
}
