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

export interface Sala {
  readonly codigo: string
  readonly nome: string
  readonly baralho: Baralho
  readonly itemEmDiscussao: string
  readonly rodada: Rodada
  readonly participantes: readonly Participante[]
  readonly ultimaAcaoEm: number
  readonly acoesRecentes: readonly string[]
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
const PRAZO_EXPIRACAO_MS = 12 * 60 * 60 * 1_000

// Alterações da estimativa e seus controles pertencem à Rodada observada.
// Identidade, participação e Já volto acompanham o aparelho entre Rodadas.
const COMANDOS_DA_RODADA: ReadonlySet<Comando["tipo"]> = new Set([
  "votar", "desfazerVoto", "alternarTenhoDuvida", "revelar",
  "novaRodada", "trocarItemEmDiscussao", "trocarBaralho",
])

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
        ? atualizarParticipante(sala, { ...participante, voto: acao.voto })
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
      return sala.rodada.revelada ? sala : { ...sala, rodada: { ...sala.rodada, revelada: true } }
    case "novaRodada":
      return abrirRodada(sala, acao.id, sala.baralho)
    case "trocarItemEmDiscussao":
      return { ...sala, itemEmDiscussao: acao.itemEmDiscussao }
    case "trocarBaralho":
      return acao.baralho === sala.baralho ? sala : abrirRodada(sala, acao.id, acao.baralho)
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
    if (!COMANDOS_DA_RODADA.has(acao.tipo) || acao.rodadaId === sala.rodada.id) {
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
