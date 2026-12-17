import { useEffect } from "react"
import { useStore } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"
import { createStore } from "zustand/vanilla"
import type { Baralho } from "../domain/codigo-baralho"
import type { AcaoSala, DadosSala, Papel } from "../domain/sala"

export type UltimaSala = Omit<DadosSala, "rodadaId">
export type Tema = "sistema" | "escuro" | "claro"
export const CHAVE_PREFS = "scrum-poker:prefs"
export type AcaoPendente = { codigo: string; acao: AcaoSala }
type Armazenamento = Pick<Storage, "getItem" | "setItem" | "removeItem">

interface Preferencias {
  aparelhoId: string | null
  nome: string
  papel: Papel
  ultimoNomeSala: string
  ultimoBaralho: Baralho
  tema: Tema
  mudo: boolean
  volume: number
  ultimaSala: UltimaSala | null
  fila: readonly AcaoPendente[]
}

export function criarPrefs(storage?: Armazenamento) {
  // O adaptador só consulta localStorage durante a hidratação ou uma gravação.
  const obterStorage = () => storage ?? (typeof window === "undefined" ? undefined : window.localStorage)
  return createStore(persist<Preferencias & {
    inicializar: () => string
    atualizar: (dados: Partial<Omit<Preferencias, "aparelhoId">>) => void
  }>((set, get, api) => ({
    aparelhoId: null,
    nome: "",
    papel: "Votante",
    ultimoNomeSala: "",
    ultimoBaralho: 13,
    tema: "sistema",
    mudo: false,
    volume: 0.2,
    ultimaSala: null,
    fila: [],
    inicializar: () => {
      if (!api.persist.hasHydrated()) void api.persist.rehydrate()
      const existente = get().aparelhoId
      if (existente) return existente
      const aparelhoId = crypto.randomUUID()
      set({ aparelhoId })
      return aparelhoId
    },
    atualizar: (dados) => set(dados),
  }), {
    name: CHAVE_PREFS,
    skipHydration: true,
    storage: createJSONStorage(() => ({
      getItem: (chave) => obterStorage()?.getItem(chave) ?? null,
      setItem: (chave, valor) => { obterStorage()?.setItem(chave, valor) },
      removeItem: (chave) => { obterStorage()?.removeItem(chave) },
    })),
  }))
}

export const prefs = criarPrefs()

export function usePrefs<T>(seletor: (estado: ReturnType<typeof prefs.getState>) => T): T {
  useEffect(() => { prefs.getState().inicializar() }, [])
  return useStore(prefs, seletor)
}
