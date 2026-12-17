import { cartasDoBaralho, type Voto } from "./codigo-baralho"
import type { Participante, Sala } from "./sala"

export const TOLERANCIA_DESCONEXAO_MS = 10_000

type ParticipantePublico = Pick<Participante, "aparelhoId" | "nome" | "papel" | "tenhoDuvida" | "jaVolto"> & {
  desconectado: boolean
  votou: boolean
  voto?: Voto | null
}

interface Resultado {
  metricas: { media: number | null; minimo: Voto | null; maximo: Voto | null; quantidade: number }
  consenso: { voto: Voto; noConsenso: readonly string[]; foraDaCurva: readonly string[] } | null
  unanimidade: boolean
}

export type SnapshotSala = Pick<Sala, "codigo" | "nome" | "baralho" | "itemEmDiscussao" | "rodada" | "ultimaAcaoEm"> & {
  participantes: readonly ParticipantePublico[]
  pendentes: readonly string[]
  avisoRevelacao: boolean
  resultado: Resultado | null
}

function projetarParticipante(p: Participante, verVoto: boolean, agora: number): ParticipantePublico {
  return {
    aparelhoId: p.aparelhoId,
    nome: p.nome,
    papel: p.papel,
    tenhoDuvida: p.tenhoDuvida,
    jaVolto: p.jaVolto,
    desconectado: !p.conectado && agora - p.vistoEm > TOLERANCIA_DESCONEXAO_MS,
    votou: p.voto !== null,
    ...(verVoto ? { voto: p.voto } : {}),
  }
}

function calcularResultado(sala: Sala): Resultado {
  const votos = sala.participantes.flatMap(({ aparelhoId, voto }) =>
    voto === null ? [] : [{ aparelhoId, voto }],
  )
  const cartas = cartasDoBaralho(sala.baralho)
  const frequencias = cartas.map((carta) => votos.filter(({ voto }) => voto === carta).length)
  const cartasVotadas = cartas.filter((_, indice) => frequencias[indice] > 0)
  const maisVotos = Math.max(...frequencias)
  const indiceConsenso = frequencias.indexOf(maisVotos)
  const cartaConsenso = cartas[indiceConsenso]
  // Empate pela maior frequência deixa a Rodada sem Consenso.
  const consenso = maisVotos > 0 && indiceConsenso === frequencias.lastIndexOf(maisVotos)
    ? {
      voto: cartaConsenso,
      noConsenso: votos.filter(({ voto }) => voto === cartaConsenso).map(({ aparelhoId }) => aparelhoId),
      // Fora da curva começa a duas posições de distância no Baralho.
      foraDaCurva: votos.filter(({ voto }) => Math.abs(cartas.indexOf(voto) - indiceConsenso) >= 2)
        .map(({ aparelhoId }) => aparelhoId),
    }
    : null
  const quantidade = votos.length
  return {
    consenso,
    metricas: {
      media: quantidade ? votos.reduce((total, { voto }) => total + voto, 0) / quantidade : null,
      minimo: cartasVotadas[0] ?? null,
      maximo: cartasVotadas.at(-1) ?? null,
      quantidade,
    },
    unanimidade: quantidade >= 2 && maisVotos === quantidade,
  }
}

/** Única projeção para clientes. Passe null quando o aparelho não tiver identidade. */
export function projetarSala(sala: Sala, aparelhoId: string | null, agora: number): SnapshotSala {
  const participantes = sala.participantes.map((p) =>
    projetarParticipante(p, sala.rodada.revelada || p.aparelhoId === aparelhoId, agora),
  )
  const pendentes = participantes
    .filter((p) => p.papel === "Votante" && (!p.votou || p.tenhoDuvida) && !p.jaVolto && !p.desconectado)
    .map((p) => p.aparelhoId)
  return {
    codigo: sala.codigo,
    nome: sala.nome,
    baralho: sala.baralho,
    itemEmDiscussao: sala.itemEmDiscussao,
    rodada: sala.rodada,
    ultimaAcaoEm: sala.ultimaAcaoEm,
    participantes,
    pendentes,
    avisoRevelacao: pendentes.length > 0 || participantes.some((p) => p.tenhoDuvida),
    resultado: sala.rodada.revelada ? calcularResultado(sala) : null,
  }
}
