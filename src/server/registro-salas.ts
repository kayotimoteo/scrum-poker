import "@tanstack/react-start/server-only"
import { randomUUID } from "node:crypto"
import { gerarCodigoSala, normalizarCodigoSala } from "../domain/codigo-baralho"
import {
  apply, recriarSala, registrarConexao, salaExpirou, type AcaoSala, type DadosSala, type Sala,
} from "../domain/sala"
import { abrirPersistenciaSalas, type PersistenciaSalas } from "./persistencia-salas"
import type { MotivoAusenciaSala } from "../lib/protocolo-salas"

export type DadosCriacaoSala = Omit<DadosSala, "codigo" | "rodadaId">
export type DadosCriador = Pick<Extract<AcaoSala, { tipo: "entrar" }>, "aparelhoId" | "nome" | "papel">
export type OuvinteSala = (sala: Sala) => void
type AssinaturaSala = { mudar: OuvinteSala; expirar?: () => void }
const RETENCAO_EXPIRADAS_MS = 7 * 24 * 60 * 60 * 1_000

export interface OpcoesRegistroSalas {
  agora?: () => number
  aleatorio?: () => number
}

export class RegistroSalas {
  private readonly salas = new Map<string, Sala>()
  private readonly ouvintes = new Map<string, Set<AssinaturaSala>>()
  private readonly agora: () => number
  private readonly aleatorio: () => number

  constructor(
    private readonly persistencia: PersistenciaSalas,
    opcoes: OpcoesRegistroSalas = {},
  ) {
    this.agora = opcoes.agora ?? Date.now
    this.aleatorio = opcoes.aleatorio ?? Math.random

    const agora = this.agora()
    persistencia.podarExpiradas(agora - RETENCAO_EXPIRADAS_MS)
    for (const sala of persistencia.carregar()) {
      if (salaExpirou(sala, agora)) {
        persistencia.expirar(sala.codigo, agora)
        continue
      }
      // As conexões pertenciam ao processo anterior. A Rodada continua.
      if (sala.participantes.some((p) => p.conectado)) {
        const participantes = sala.participantes.map((p) =>
          p.conectado ? { ...p, conectado: false, vistoEm: agora } : p,
        )
        this.salvar({ ...sala, participantes })
      } else {
        this.salas.set(sala.codigo, sala)
      }
    }
  }

  criarSala(dados: DadosCriacaoSala, criador?: DadosCriador): string {
    const agora = this.agora()
    let codigo: string
    do {
      codigo = gerarCodigoSala(this.aleatorio)
    } while (this.buscar(codigo, agora) || this.motivoAusencia(codigo) === "sala-expirada")
    const sala = this.novaSala({ ...dados, codigo }, agora)
    this.salvar(criador ? apply(sala, {
      ...criador, tipo: "entrar", id: randomUUID(), rodadaId: sala.rodada.id,
    }, agora) : sala)
    return codigo
  }

  obter(codigo: string): Sala | undefined {
    return this.buscar(codigo, this.agora())
  }

  motivoAusencia(codigo: string): MotivoAusenciaSala {
    const canonico = normalizarCodigoSala(codigo)
    return canonico && this.persistencia.estaExpirada(canonico) ? "sala-expirada" : "sala-perdida"
  }

  aplicar(codigo: string, acao: AcaoSala): Sala | undefined {
    return this.atualizar(codigo, (sala, agora) => apply(sala, acao, agora))
  }

  registrarConexao(codigo: string, aparelhoId: string, conectado: boolean): Sala | undefined {
    return this.atualizar(codigo, (sala, agora) => registrarConexao(sala, aparelhoId, conectado, agora))
  }

  recriarSePerdida(dados: Omit<DadosSala, "rodadaId">): Sala | undefined {
    const agora = this.agora()
    const existente = this.buscar(dados.codigo, agora)
    if (existente) return existente
    if (this.motivoAusencia(dados.codigo) === "sala-expirada") return
    const sala = this.novaSala(dados, agora)
    this.salvar(sala)
    return sala
  }

  varrerExpiradas(): void {
    const agora = this.agora()
    this.persistencia.podarExpiradas(agora - RETENCAO_EXPIRADAS_MS)
    for (const sala of this.salas.values()) this.removerSeExpirada(sala, agora)
  }

  /** Assina mudanças futuras. A perda da Sala encerra a assinatura. */
  subscribe(codigo: string, ouvinte: OuvinteSala, aoExpirar?: () => void): () => void {
    const sala = this.obter(codigo)
    if (!sala) {
      aoExpirar?.()
      return () => {}
    }

    const ouvintes = this.ouvintes.get(sala.codigo) ?? new Set<AssinaturaSala>()
    const assinatura = { mudar: ouvinte, expirar: aoExpirar }
    ouvintes.add(assinatura)
    this.ouvintes.set(sala.codigo, ouvintes)
    return () => {
      ouvintes.delete(assinatura)
      if (ouvintes.size === 0 && this.ouvintes.get(sala.codigo) === ouvintes) {
        this.ouvintes.delete(sala.codigo)
      }
    }
  }

  private novaSala(dados: Omit<DadosSala, "rodadaId">, agora: number): Sala {
    return recriarSala({ ...dados, rodadaId: randomUUID() }, agora)
  }

  private atualizar(codigo: string, alterar: (sala: Sala, agora: number) => Sala): Sala | undefined {
    const agora = this.agora()
    const sala = this.buscar(codigo, agora)
    if (!sala) return
    const atualizada = alterar(sala, agora)
    if (atualizada !== sala) this.salvar(atualizada)
    return atualizada
  }

  private buscar(codigo: string, agora: number): Sala | undefined {
    const canonico = normalizarCodigoSala(codigo)
    const sala = canonico === null ? undefined : this.salas.get(canonico)
    if (sala && !this.removerSeExpirada(sala, agora)) return sala
  }

  private removerSeExpirada(sala: Sala, agora: number): boolean {
    if (!salaExpirou(sala, agora)) return false
    this.persistencia.expirar(sala.codigo, agora)
    this.salas.delete(sala.codigo)
    const ouvintes = this.ouvintes.get(sala.codigo)
    this.ouvintes.delete(sala.codigo)
    for (const ouvinte of ouvintes ?? []) {
      try {
        ouvinte.expirar?.()
      } catch (erro) {
        console.error("Erro no ouvinte da Sala", sala.codigo, erro)
      }
    }
    return true
  }

  private salvar(sala: Sala): void {
    this.persistencia.gravar(sala)
    this.salas.set(sala.codigo, sala)
    for (const ouvinte of [...(this.ouvintes.get(sala.codigo) ?? [])]) {
      try {
        ouvinte.mudar(sala)
      } catch (erro) {
        console.error("Erro no ouvinte da Sala", sala.codigo, erro)
      }
    }
  }
}

let registro: RegistroSalas | undefined

export function obterRegistroSalas(): RegistroSalas {
  if (registro) return registro
  const persistencia = abrirPersistenciaSalas()
  try {
    const novoRegistro = new RegistroSalas(persistencia)
    setInterval(() => {
      try {
        novoRegistro.varrerExpiradas()
      } catch (erro) {
        console.error("Erro ao varrer Salas expiradas", erro)
      }
    }, 60_000).unref()
    registro = novoRegistro
    return registro
  } catch (erro) {
    persistencia.fechar()
    throw erro
  }
}
