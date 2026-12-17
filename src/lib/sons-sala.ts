import { createUISFX, getCue, type CueName, type PlayOptions, type UISFXPlayer } from "uisfx"
import type { SomSala } from "./eventos-som"
import { prefs } from "./prefs"

// Pack Minimal do uisfx: seco, preciso, quase invisível.
const CUES: Record<SomSala, CueName> = {
  "entrou": "notification",
  "meu-voto": "select",
  "todos-votaram": "complete",
  "revelar": "open",
  "unanimidade": "achievement",
  "nova-rodada": "start",
}

// O volume salvo (padrão 0,2) vira o volume de saída recomendado pelo uisfx (0,7).
const VOLUME_PADRAO = 0.2
const VOLUME_UISFX = 0.7

let contexto: AudioContext | undefined
let player: UISFXPlayer | undefined
let retomando: Promise<void> | undefined

function volumeAtual() {
  const { mudo, volume } = prefs.getState()
  if (mudo || !Number.isFinite(volume)) return 0
  return Math.min(1, Math.max(0, volume) / VOLUME_PADRAO * VOLUME_UISFX)
}

export function habilitarSonsDaSala() {
  function atualizarVolume() {
    if (!player) return
    const volume = volumeAtual()
    if (volume === 0) player.stopAll()
    player.setEnabled(volume > 0)
    player.setVolume(volume)
  }

  function desbloquear(evento: Event) {
    if (!evento.isTrusted) return
    try {
      if (!contexto) {
        contexto = new AudioContext()
        const volume = volumeAtual()
        player = createUISFX({
          pack: "minimal",
          context: contexto,
          volume,
          enabled: volume > 0,
          // Mudo e volume ficam nas prefs do app, não no localStorage do uisfx.
          preferences: { storage: { getItem: () => null, setItem: () => {} } },
        })
      }
      if (contexto.state !== "running" && !retomando) {
        retomando = contexto.resume().catch(() => {}).finally(() => { retomando = undefined })
      }
    } catch {
      // A interface continua disponível em navegadores sem Web Audio.
    }
  }

  const cancelarPreferencias = prefs.subscribe(atualizarVolume)
  const gestos = ["pointerup", "keydown", "click"] as const
  for (const gesto of gestos) window.addEventListener(gesto, desbloquear, true)
  return () => {
    cancelarPreferencias()
    for (const gesto of gestos) window.removeEventListener(gesto, desbloquear, true)
  }
}

async function tocar(cue: CueName, opcoes?: PlayOptions) {
  const audio = contexto
  if (!audio || !player || volumeAtual() === 0) return
  try {
    if (retomando) await retomando
    if (audio.state !== "running") return
    player.play(cue, opcoes)
  } catch {
    // Falhas de áudio não afetam as ações da Sala.
  }
}

export function tocarSomDaSala(som: SomSala) {
  return tocar(CUES[som])
}

/** Toques de interface: bem mais baixos que os sons da Sala. */
export type ToqueSala = "press" | "open" | "toggle-on" | "toggle-off"
const VOLUME_TOQUE = 0.45

export function tocarToque(toque: ToqueSala) {
  return tocar(toque, { volume: getCue(toque).defaultVolume * VOLUME_TOQUE, retrigger: "restart" })
}
