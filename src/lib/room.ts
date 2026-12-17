import { createStore } from "zustand/vanilla"
import { cartasDoBaralho, normalizarCodigoSala, type Voto } from "../domain/codigo-baralho"
import type { AcaoSala, Comando, Papel } from "../domain/sala"
import type { SnapshotSala } from "../domain/snapshot"
import type { conectar, StatusConexaoSala } from "./conectar-sala"
import type { AcaoNaSala, EntradaNaSala, RecriacaoSala } from "./funcoes-sala"
import type { prefs } from "./prefs"
import type { MotivoAusenciaSala } from "./protocolo-salas"

export interface TransporteSala {
  conectar: typeof conectar
  entrar: (dados: EntradaNaSala) => Promise<
    { status: "ok"; snapshot: SnapshotSala } | { status: MotivoAusenciaSala }
  >
  enviarAcao: (dados: AcaoNaSala) => Promise<{ status: "ok"; saiu?: boolean } | { status: MotivoAusenciaSala }>
  recriarSala: (dados: RecriacaoSala) => Promise<
    { status: "ok"; codigo: string; rodadaId: string } | { status: "sala-expirada" }
  >
}

type Identidade = { nome: string; papel: Papel }

export function entradaDireta({ nome, papel }: Identidade) {
  return nome.trim()
    ? { tipo: "direta" as const, identidade: { nome: nome.trim(), papel } }
    : { tipo: "formulario" as const }
}

interface EstadoRoom {
  snapshot: SnapshotSala | null
  status: StatusConexaoSala
  votoOtimista: Voto | null | undefined
  entrada: "direta" | "formulario" | null
  salaPerdida: boolean
  salaExpirada: boolean
  abrir: (codigo: string, expirada?: boolean) => () => void
  entrarComo: (identidade: Identidade) => void
  enviar: (comando: Exclude<Comando, { tipo: "entrar" }>) => Promise<void>
}

const salaInicial = {
  snapshot: null,
  status: "conectando",
  votoOtimista: undefined,
  entrada: null,
  salaPerdida: false,
  salaExpirada: false,
} satisfies Partial<EstadoRoom>

type Sessao = {
  codigo: string
  aparelhoId: string
  fechar?: () => void
  cancelarRetentativa?: () => void
  versao: number
  entrou: boolean
  entrando: boolean
  online: boolean
}

export function criarRoom(preferencias: typeof prefs, transporte: TransporteSala) {
  return createStore<EstadoRoom>((set, get) => {
    let sessao: Sessao | undefined
    let envioEmCurso: Promise<void> | undefined

    function atualizarFila() {
      if (!envioEmCurso) {
        envioEmCurso = Promise.resolve().then(async () => {
          try {
            await drenarFila()
          } finally {
            envioEmCurso = undefined
            // Uma nova conexão pode ter chegado enquanto o envio anterior terminava.
            if (proximaAcao()) void atualizarFila()
          }
        })
      }
      return envioEmCurso
    }

    function proximaAcao() {
      const atual = sessao
      if (!atual?.entrou || !atual.online) return
      const pendente = preferencias.getState().fila.find(({ codigo, acao }) =>
        codigo === atual.codigo && acao.aparelhoId === atual.aparelhoId,
      )
      if (pendente) return { atual, pendente }
    }

    async function drenarFila() {
      for (let proxima = proximaAcao(); proxima; proxima = proximaAcao()) {
        const { atual, pendente } = proxima
        const versao = atual.versao
        let resposta
        try {
          resposta = await transporte.enviarAcao(pendente)
        } catch {
          if (sessao === atual && atual.versao === versao) tentarDeNovo(atual)
          return
        }
        if (resposta.status !== "ok") {
          if (sessao === atual && atual.versao === versao) tratarAusencia(atual, resposta.status)
          return
        }
        const preferenciasAtuais = preferencias.getState()
        preferenciasAtuais.atualizar({
          fila: preferenciasAtuais.fila.filter(({ acao }) => acao.id !== pendente.acao.id),
          ...(resposta.saiu && preferenciasAtuais.ultimaSala?.codigo === pendente.codigo
            ? { ultimaSala: null } : {}),
        })
      }
    }

    function fecharConexao(atual: Sessao) {
      atual.versao++
      atual.online = false
      atual.entrando = false
      atual.fechar?.()
      atual.cancelarRetentativa?.()
      atual.fechar = undefined
      atual.cancelarRetentativa = undefined
    }

    function guardarSala(atual: Sessao) {
      const snapshot = get().snapshot
      if (!snapshot?.participantes.some((p) => p.aparelhoId === atual.aparelhoId)) return
      const { codigo, nome, baralho, itemEmDiscussao } = snapshot
      const { ultimaSala, atualizar } = preferencias.getState()
      if (ultimaSala?.codigo === codigo && ultimaSala.nome === nome &&
          ultimaSala.baralho === baralho && ultimaSala.itemEmDiscussao === itemEmDiscussao) return
      atualizar({ ultimaSala: { codigo, nome, baralho, itemEmDiscussao } })
    }

    function expirarSala(atual: Sessao) {
      fecharConexao(atual)
      atual.entrou = false
      const { ultimaSala, fila, atualizar } = preferencias.getState()
      atualizar({
        fila: fila.filter(({ codigo }) => codigo !== atual.codigo),
        ...(ultimaSala?.codigo === atual.codigo ? { ultimaSala: null } : {}),
      })
      set({ ...salaInicial, salaExpirada: true })
    }

    function tratarAusencia(atual: Sessao, motivo: MotivoAusenciaSala) {
      if (motivo === "sala-expirada") expirarSala(atual)
      else void recuperar(atual)
    }

    function tentarDeNovo(atual: Sessao) {
      fecharConexao(atual)
      set({ status: "reconectando" })
      const timer = setTimeout(() => conectar(atual), 1_000)
      atual.cancelarRetentativa = () => clearTimeout(timer)
    }

    async function recuperar(atual: Sessao) {
      fecharConexao(atual)
      atual.entrou = false
      set({ status: "reconectando", snapshot: null, votoOtimista: undefined })
      const dados = preferencias.getState().ultimaSala
      if (dados?.codigo !== atual.codigo) {
        set({ salaPerdida: true })
        return
      }
      const versao = atual.versao
      const vigente = () => sessao === atual && atual.versao === versao
      try {
        const recriacao = await transporte.recriarSala(dados)
        if (!vigente()) return
        if (recriacao.status === "sala-expirada") {
          expirarSala(atual)
          return
        }
        const resposta = await pedirEntrada(atual, recriacao.rodadaId)
        if (!vigente()) return
        if (resposta.status === "ok") {
          atual.entrou = true
          conectar(atual)
        } else if (resposta.status === "sala-expirada") {
          expirarSala(atual)
        } else {
          tentarDeNovo(atual)
        }
      } catch {
        if (vigente()) tentarDeNovo(atual)
      }
    }

    function pedirEntrada(atual: Sessao, rodadaId: string) {
      const { nome, papel } = preferencias.getState()
      return transporte.entrar({
        codigo: atual.codigo, aparelhoId: atual.aparelhoId, id: crypto.randomUUID(),
        rodadaId, nome: nome.trim(), papel,
      })
    }

    async function ingressar(atual: Sessao, rodadaId: string) {
      atual.entrando = true
      const versao = atual.versao
      const snapshotInicial = get().snapshot
      try {
        const resposta = await pedirEntrada(atual, rodadaId)
        if (sessao !== atual || atual.versao !== versao) return
        atual.entrando = false
        if (resposta.status !== "ok") {
          tratarAusencia(atual, resposta.status)
          return
        }
        atual.entrou = true
        if (atual.online) {
          // O retorno da entrada pode chegar antes da publicação por SSE.
          if (get().snapshot === snapshotInicial) set({ snapshot: resposta.snapshot })
          guardarSala(atual)
          set({ status: "conectado" })
          void atualizarFila()
        }
      } catch {
        if (sessao === atual && atual.versao === versao) tentarDeNovo(atual)
      }
    }

    function conectar(atual: Sessao) {
      const versao = ++atual.versao
      const vigente = () => sessao === atual && atual.versao === versao
      const fechar = transporte.conectar(atual.codigo, atual.aparelhoId, (snapshot) => {
        if (!vigente()) return
        atual.online = true
        set({ snapshot, votoOtimista: undefined })
        if (atual.entrou) {
          guardarSala(atual)
          set({ status: "conectado" })
          void atualizarFila()
        } else if (!atual.entrando) {
          void ingressar(atual, snapshot.rodada.id)
        }
      }, (status) => {
        if (!vigente() || status === "conectado") return
        atual.online = false
        if (status === "reconectando") set({ status })
      }, {
        onSalaPerdida: () => { if (vigente()) void recuperar(atual) },
        onSalaExpirada: () => { if (vigente()) expirarSala(atual) },
      })
      if (vigente()) atual.fechar = fechar
      else fechar()
    }

    return {
      ...salaInicial,
      abrir: (codigo, expirada) => {
        if (sessao) fecharConexao(sessao)
        sessao = undefined
        const canonico = normalizarCodigoSala(codigo)
        if (!canonico) {
          set({ ...salaInicial, salaPerdida: true })
          return () => {}
        }
        const atual: Sessao = {
          codigo: canonico, aparelhoId: preferencias.getState().inicializar(),
          versao: 0, entrou: false, entrando: false, online: false,
        }
        sessao = atual
        const entrada = entradaDireta(preferencias.getState())
        if (expirada) {
          expirarSala(atual)
        } else {
          set({ ...salaInicial, entrada: entrada.tipo })
          if (entrada.tipo === "direta") conectar(atual)
        }
        return () => {
          if (sessao !== atual) return
          sessao = undefined
          fecharConexao(atual)
          set(salaInicial)
        }
      },
      entrarComo: (identidade) => {
        const entrada = entradaDireta(identidade)
        if (!sessao || get().entrada !== "formulario" || entrada.tipo !== "direta") return
        preferencias.getState().atualizar(entrada.identidade)
        set({ entrada: "direta" })
        conectar(sessao)
      },
      enviar: async (comando) => {
        const atual = sessao
        const snapshot = get().snapshot
        if (!atual?.entrou || !snapshot) return
        const participante = snapshot.participantes.find((p) => p.aparelhoId === atual.aparelhoId)
        if (!participante) return
        if (comando.tipo === "renomear" && !comando.nome.trim()) return
        const acao: AcaoSala = {
          ...comando, id: crypto.randomUUID(), rodadaId: snapshot.rodada.id, aparelhoId: atual.aparelhoId,
        }
        const { fila, atualizar } = preferencias.getState()
        atualizar({
          fila: [...fila, { codigo: atual.codigo, acao }],
          ...(acao.tipo === "renomear" ? { nome: acao.nome.trim() } : {}),
          ...(acao.tipo === "trocarPapel" ? { papel: acao.papel } : {}),
        })
        if (participante.papel === "Votante" && !snapshot.rodada.revelada) {
          if (acao.tipo === "votar" && cartasDoBaralho(snapshot.baralho).includes(acao.voto)) {
            set({ votoOtimista: acao.voto })
          } else if (acao.tipo === "desfazerVoto") {
            set({ votoOtimista: null })
          }
        }
        if (atual.online) await atualizarFila()
      },
    }
  })
}
