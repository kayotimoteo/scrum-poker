import { cartasDoBaralho, normalizarCodigoSala, type Baralho, type Voto } from "./codigo-baralho"

export type Papel = "Votante" | "Espectador"

export interface Participante {
  readonly aparelhoId: string
  readonly nome: string
  readonly papel: Papel
  readonly voto: Voto | null
  readonly tenhoDuvida: boolean
  readonly jaVolto: boolean
  readonly conectado: boolean
  readonly vistoEm: number
}

interface Rodada {
  readonly id: string
  readonly revelada: boolean
}

/** Fotografia de uma Rodada no instante em que foi revelada. */
export interface RodadaRevelada {
  readonly id: string
  readonly itemEmDiscussao: string
  readonly baralho: Baralho
  readonly reveladaEm: number
  readonly votos: readonly { readonly aparelhoId: string; readonly nome: string; readonly voto: Voto }[]
}

export interface Sala {
  readonly codigo: string
  readonly nome: string
  readonly baralho: Baralho
  readonly itemEmDiscussao: string
  readonly rodada: Rodada
  readonly participantes: readonly Participante[]
  readonly ultimaAcaoEm: number
  readonly acoesRecentes: readonly string[]
  /** Rodadas reveladas, da mais antiga para a mais recente. */
  readonly historico: readonly RodadaRevelada[]
}

export interface DadosSala {
  codigo: string
  nome: string
  baralho: Baralho
  itemEmDiscussao: string
  /** ID novo e único a cada criação, inclusive ao recriar uma Sala perdida. */
  rodadaId: string
}

export type Comando =
  | { tipo: "entrar"; nome: string; papel: Papel }
  | { tipo: "sair" }
  | { tipo: "remover"; alvoId: string }
  | { tipo: "renomear"; nome: string }
  | { tipo: "trocarPapel"; papel: Papel }
  | { tipo: "votar"; voto: Voto }
  | { tipo: "desfazerVoto" }
  | { tipo: "alternarTenhoDuvida" }
  | { tipo: "alternarJaVolto" }
  | { tipo: "revelar" }
  | { tipo: "novaRodada" }
  | { tipo: "trocarItemEmDiscussao"; itemEmDiscussao: string }
  | { tipo: "trocarBaralho"; baralho: Baralho }

export type AcaoSala = Comando & {
  /** ID único da ação na Sala. Uma Nova rodada usa o ID da ação que a abriu. */
  readonly id: string
  readonly aparelhoId: string
  readonly rodadaId: string
}

const LIMITE_ACOES_RECENTES = 256
const LIMITE_HISTORICO = 30
export const PRAZO_EXPIRACAO_MS = 12 * 60 * 60 * 1_000

/** Cria uma Sala vazia, com tempos em milissegundos. */
export function recriarSala(dados: DadosSala, agora: number): Sala {
  const codigo = normalizarCodigoSala(dados.codigo)
  if (codigo === null) throw new Error("Código da sala inválido")

  return {
    codigo,
    nome: dados.nome,
    baralho: dados.baralho,
    itemEmDiscussao: dados.itemEmDiscussao,
    rodada: { id: dados.rodadaId, revelada: false },
    participantes: [],
    ultimaAcaoEm: agora,
    acoesRecentes: [],
    historico: [],
  }
}

function atualizarParticipante(sala: Sala, alterado: Participante): Sala {
  return {
    ...sala,
    participantes: sala.participantes.map((p) => p.aparelhoId === alterado.aparelhoId ? alterado : p),
  }
}

function retirarParticipante(sala: Sala, aparelhoId: string): Sala {
  const participantes = sala.participantes.filter((p) => p.aparelhoId !== aparelhoId)
  return participantes.length === sala.participantes.length ? sala : { ...sala, participantes }
}

function abrirRodada(sala: Sala, id: string, baralho: Baralho): Sala {
  return {
    ...sala,
    baralho,
    rodada: { id, revelada: false },
    participantes: sala.participantes.map((p) => ({ ...p, voto: null, tenhoDuvida: false })),
  }
}

function revelarRodada(sala: Sala, agora: number): Sala {
  const votos = sala.participantes.flatMap(({ aparelhoId, nome, voto }) =>
    voto === null ? [] : [{ aparelhoId, nome, voto }],
  )
  const registro: RodadaRevelada = {
    id: sala.rodada.id, itemEmDiscussao: sala.itemEmDiscussao, baralho: sala.baralho, reveladaEm: agora, votos,
  }
  return {
    ...sala,
    rodada: { ...sala.rodada, revelada: true },
    historico: [...sala.historico.slice(1 - LIMITE_HISTORICO), registro],
  }
}

function executar(sala: Sala, acao: AcaoSala, participante: Participante, agora: number): Sala {
  const votante = participante.papel === "Votante"
  const votoAberto = votante && !sala.rodada.revelada
  switch (acao.tipo) {
    case "entrar":
      return atualizarParticipante(sala, { ...participante, conectado: true, vistoEm: agora })
    case "sair":
      return retirarParticipante(sala, acao.aparelhoId)
    case "remover":
      return retirarParticipante(sala, acao.alvoId)
    case "renomear":
      return atualizarParticipante(sala, { ...participante, nome: acao.nome })
    case "trocarPapel":
      return acao.papel === participante.papel ? sala : atualizarParticipante(sala, {
        ...participante, papel: acao.papel, voto: null, tenhoDuvida: false, jaVolto: false,
      })
    case "votar":
      return votoAberto && cartasDoBaralho(sala.baralho).includes(acao.voto)
        ? atualizarParticipante(sala, { ...participante, voto: acao.voto, tenhoDuvida: false })
        : sala
    case "desfazerVoto":
      return votoAberto && participante.voto !== null
        ? atualizarParticipante(sala, { ...participante, voto: null })
        : sala
    case "alternarTenhoDuvida":
      return votante
        ? atualizarParticipante(sala, { ...participante, tenhoDuvida: !participante.tenhoDuvida })
        : sala
    case "alternarJaVolto":
      return votante
        ? atualizarParticipante(sala, { ...participante, jaVolto: !participante.jaVolto })
        : sala
    case "revelar":
      return votante || sala.rodada.revelada ? sala : revelarRodada(sala, agora)
    case "novaRodada":
      return abrirRodada(sala, acao.id, sala.baralho)
    case "trocarItemEmDiscussao":
      return votante ? sala : { ...sala, itemEmDiscussao: acao.itemEmDiscussao }
    case "trocarBaralho":
      return votante || acao.baralho === sala.baralho ? sala : abrirRodada(sala, acao.id, acao.baralho)
  }
}

export function salaExpirou(sala: Sala, agora: number): boolean {
  return agora - sala.ultimaAcaoEm >= PRAZO_EXPIRACAO_MS
}

/** Atualiza a presença do aparelho sem renovar a expiração da Sala. */
export function registrarConexao(sala: Sala, aparelhoId: string, conectado: boolean, agora: number): Sala {
  if (salaExpirou(sala, agora)) return sala
  const participante = sala.participantes.find((p) => p.aparelhoId === aparelhoId)
  if (!participante || participante.conectado === conectado) return sala
  return atualizarParticipante(sala, { ...participante, conectado, vistoEm: agora })
}

/**
 * Aplica um comando sem mutar a Sala recebida. Comandos recusados de
 * Participantes entram na janela de deduplicação sem renovar a expiração.
 */
export function apply(sala: Sala, acao: AcaoSala, agora: number): Sala {
  if (salaExpirou(sala, agora) || sala.acoesRecentes.includes(acao.id)) return sala

  const participante = sala.participantes.find((p) => p.aparelhoId === acao.aparelhoId)
  if (!participante && acao.tipo !== "entrar") return sala

  let atualizada = sala
  if (participante) {
    if (acao.tipo === "entrar" || acao.rodadaId === sala.rodada.id) {
      atualizada = executar(sala, acao, participante, agora)
    }
  } else if (acao.tipo === "entrar") {
    atualizada = {
      ...sala,
      participantes: [...sala.participantes, {
        aparelhoId: acao.aparelhoId,
        nome: acao.nome,
        papel: acao.papel,
        voto: null,
        tenhoDuvida: false,
        jaVolto: false,
        conectado: true,
        vistoEm: agora,
      }],
    }
  }

  return {
    ...atualizada,
    ultimaAcaoEm: atualizada === sala ? sala.ultimaAcaoEm : agora,
    acoesRecentes: [...sala.acoesRecentes.slice(1 - LIMITE_ACOES_RECENTES), acao.id],
  }
}
