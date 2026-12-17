import type { SomSala } from "./eventos-som"
import { prefs } from "./prefs"

let contexto: AudioContext | undefined
let ganho: GainNode | undefined
let retomando: Promise<void> | undefined
const buffers = new Map<SomSala, Promise<AudioBuffer | null>>()

function volumeAtual() {
  const { mudo, volume } = prefs.getState()
  return mudo || !Number.isFinite(volume) ? 0 : Math.min(1, Math.max(0, volume))
}

export function habilitarSonsDaSala() {
  function atualizarGanho() {
    if (ganho) ganho.gain.value = volumeAtual()
  }

  function desbloquear(evento: Event) {
    if (!evento.isTrusted) return
    try {
      if (!contexto) {
        contexto = new AudioContext()
        ganho = contexto.createGain()
        ganho.connect(contexto.destination)
        atualizarGanho()
      }
      if (contexto.state !== "running" && !retomando) {
        retomando = contexto.resume().catch(() => {}).finally(() => { retomando = undefined })
      }
    } catch {
      // A interface continua disponível em navegadores sem Web Audio.
    }
  }

  atualizarGanho()
  const cancelarPreferencias = prefs.subscribe(atualizarGanho)
  const gestos = ["pointerup", "keydown", "click"] as const
  for (const gesto of gestos) window.addEventListener(gesto, desbloquear, true)
  return () => {
    cancelarPreferencias()
    for (const gesto of gestos) window.removeEventListener(gesto, desbloquear, true)
  }
}

async function carregarSom(audio: AudioContext, som: SomSala) {
  for (const extensao of ["ogg", "mp3"]) {
    try {
      const resposta = await fetch(`/sounds/${som}.${extensao}`)
      if (resposta.ok) return await audio.decodeAudioData(await resposta.arrayBuffer())
    } catch {
      // Continue para o formato alternativo quando o arquivo ou codec falhar.
    }
  }
  return null
}

export async function tocarSomDaSala(som: SomSala) {
  const audio = contexto
  const saida = ganho
  if (!audio || !saida || volumeAtual() === 0) return
  const inicio = performance.now()
  try {
    if (retomando) await retomando
    if (audio.state !== "running") return
    let carregando = buffers.get(som)
    if (!carregando) {
      carregando = carregarSom(audio, som)
      buffers.set(som, carregando)
    }
    const buffer = await carregando
    if (!buffer || volumeAtual() === 0 || audio.state !== "running" || performance.now() - inicio > 1_000) return
    const fonte = audio.createBufferSource()
    fonte.buffer = buffer
    fonte.connect(saida)
    fonte.onended = () => fonte.disconnect()
    fonte.start()
  } catch {
    // Falhas de áudio não afetam as ações da Sala.
  }
}
