import {
  apply, PRAZO_EXPIRACAO_MS, recriarSala, registrarConexao, salaExpirou,
  type AcaoSala, type DadosSala, type Sala,
} from "../domain/sala"
import { projetarSala, TOLERANCIA_DESCONEXAO_MS } from "../domain/snapshot"
import type { EventosSala, MotivoAusenciaSala } from "../lib/protocolo-salas"

/** Quanto tempo o código de uma Sala expirada fica reservado. */
export const RETENCAO_EXPIRADAS_MS = 7 * 24 * 60 * 60 * 1_000

export type DadosCriacaoSala = Omit<DadosSala, "rodadaId">
export type DadosCriador = Pick<Extract<AcaoSala, { tipo: "entrar" }>, "aparelhoId" | "nome" | "papel">

/** O armazenamento de uma única Sala. Num Durable Object, é o storage dele. */
export interface ArmazemSala {
  ler<T>(chave: string): T | undefined
  gravar(chave: string, valor: unknown): void
  apagar(chave: string): void
  apagarTudo(): void
  /** Agenda a próxima chamada de `alarme()`, ou cancela com `null`. */
  agendar(instante: number | null): void
}

/** Uma aba conectada à Sala. */
export interface ConexaoSala {
  readonly aparelhoId: string
  enviar(mensagem: string): void
  fechar(): void
}

export interface OpcoesSalaViva {
  agora?: () => number
  novoId?: () => string
}

export function mensagemSala<E extends keyof EventosSala>(evento: E, dados: EventosSala[E]): string {
  return JSON.stringify({ evento, dados })
}

/**
 * Uma Sala e as abas conectadas a ela. Todas as requisições da Sala passam
 * por esta única instância, então o estado em memória é sempre o vigente.
 */
export class SalaViva {
  private sala: Sala | undefined
  private readonly agora: () => number
  private readonly novoId: () => string

  constructor(
    private readonly armazem: ArmazemSala,
    private readonly conexoes: () => ConexaoSala[],
    opcoes: OpcoesSalaViva = {},
  ) {
    this.agora = opcoes.agora ?? Date.now
    this.novoId = opcoes.novoId ?? (() => crypto.randomUUID())
    this.sala = armazem.ler<Sala>("sala")
    this.reconciliarPresenca()
  }

  /** Cria a Sala. Devolve `false` se o código já está em uso ou reservado. */
  criar(dados: DadosCriacaoSala, criador?: DadosCriador): boolean {
    const agora = this.agora()
    if (this.buscar(agora) || this.expiradaEm() !== undefined) return false
    const sala = recriarSala({ ...dados, rodadaId: this.novoId() }, agora)
    this.salvar(criador ? apply(sala, {
      ...criador, tipo: "entrar", id: this.novoId(), rodadaId: sala.rodada.id,
    }, agora) : sala)
    return true
  }

  obter(): Sala | undefined {
    return this.buscar(this.agora())
  }

  motivoAusencia(): MotivoAusenciaSala {
    return this.expiradaEm() === undefined ? "sala-perdida" : "sala-expirada"
  }

  aplicar(acao: AcaoSala): Sala | undefined {
    return this.atualizar((sala, agora) => apply(sala, acao, agora))
  }

  recriarSePerdida(dados: DadosCriacaoSala): Sala | undefined {
    const agora = this.agora()
    const existente = this.buscar(agora)
    if (existente) return existente
    if (this.expiradaEm() !== undefined) return
    const sala = recriarSala({ ...dados, rodadaId: this.novoId() }, agora)
    this.salvar(sala)
    return sala
  }

  /** Uma aba abriu a conexão. `conexao` já deve constar em `conexoes()`. */
  conectar(conexao: ConexaoSala): void {
    const agora = this.agora()
    const sala = this.buscar(agora)
    if (!sala) {
      conexao.enviar(mensagemSala(this.motivoAusencia(), {}))
      conexao.fechar()
      return
    }
    const atualizada = registrarConexao(sala, conexao.aparelhoId, true, agora)
    if (atualizada !== sala) this.salvar(atualizada)
    else conexao.enviar(mensagemSala("snapshot", projetarSala(sala, conexao.aparelhoId, agora)))
  }

  /** A última aba do aparelho fechou a conexão. */
  desconectar(aparelhoId: string): void {
    this.atualizar((sala, agora) => registrarConexao(sala, aparelhoId, false, agora))
  }

  alarme(): void {
    const agora = this.agora()
    if (this.sala) {
      // `buscar` expira a Sala vencida; senão, a tolerância de um desconectado acabou.
      if (this.buscar(agora)) {
        this.publicar(this.sala, agora)
        this.agendar(agora)
      }
      return
    }
    const expiradaEm = this.expiradaEm()
    if (expiradaEm !== undefined && agora >= expiradaEm + RETENCAO_EXPIRADAS_MS) {
      this.armazem.apagarTudo()
      this.armazem.agendar(null)
    } else {
      this.agendar(agora)
    }
  }

  private expiradaEm(): number | undefined {
    return this.armazem.ler<number>("expiradaEm")
  }

  private buscar(agora: number): Sala | undefined {
    const sala = this.sala
    if (!sala) return
    if (!salaExpirou(sala, agora)) return sala
    this.expirar(agora)
  }

  private expirar(agora: number): void {
    this.sala = undefined
    this.armazem.apagar("sala")
    this.armazem.gravar("expiradaEm", agora)
    this.agendar(agora)
    const mensagem = mensagemSala("sala-expirada", {})
    for (const conexao of this.conexoes()) {
      conexao.enviar(mensagem)
      conexao.fechar()
    }
  }

  private atualizar(alterar: (sala: Sala, agora: number) => Sala): Sala | undefined {
    const agora = this.agora()
    const sala = this.buscar(agora)
    if (!sala) return
    const atualizada = alterar(sala, agora)
    if (atualizada !== sala) this.salvar(atualizada)
    return atualizada
  }

  private salvar(sala: Sala): void {
    const agora = this.agora()
    this.sala = sala
    this.armazem.apagar("expiradaEm")
    this.armazem.gravar("sala", sala)
    this.agendar(agora)
    this.publicar(sala, agora)
  }

  private publicar(sala: Sala, agora: number): void {
    for (const conexao of this.conexoes()) {
      conexao.enviar(mensagemSala("snapshot", projetarSala(sala, conexao.aparelhoId, agora)))
    }
  }

  /** Um só alarme cobre a expiração, o fim da tolerância de desconexão e a retenção. */
  private agendar(agora: number): void {
    const sala = this.sala
    if (!sala) {
      const expiradaEm = this.expiradaEm()
      this.armazem.agendar(expiradaEm === undefined ? null : expiradaEm + RETENCAO_EXPIRADAS_MS)
      return
    }
    const instantes = [sala.ultimaAcaoEm + PRAZO_EXPIRACAO_MS]
    for (const p of sala.participantes) {
      const fimTolerancia = p.vistoEm + TOLERANCIA_DESCONEXAO_MS + 1
      if (!p.conectado && fimTolerancia > agora) instantes.push(fimTolerancia)
    }
    this.armazem.agendar(Math.min(...instantes))
  }

  /** Depois de um reinício, quem aparece conectado mas não tem aba aberta caiu. */
  private reconciliarPresenca(): void {
    const sala = this.sala
    if (!sala) return
    const abertos = new Set(this.conexoes().map((c) => c.aparelhoId))
    const agora = this.agora()
    let atualizada = sala
    for (const p of sala.participantes) {
      if (p.conectado && !abertos.has(p.aparelhoId)) {
        atualizada = registrarConexao(atualizada, p.aparelhoId, false, agora)
      }
    }
    if (atualizada !== sala) {
      this.sala = atualizada
      this.armazem.gravar("sala", atualizada)
      this.agendar(agora)
    }
  }
}
