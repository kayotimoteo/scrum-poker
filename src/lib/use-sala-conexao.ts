import { useEffect } from "react"
import { useStore } from "zustand"
import { conectar } from "./conectar-sala"
import { entrar, enviarAcao, recriarSala, salaExiste } from "./funcoes-sala"
import { prefs } from "./prefs"
import { criarRoom } from "./room"

export const room = criarRoom(prefs, {
  conectar,
  entrar: (data) => entrar({ data }),
  enviarAcao: (data) => enviarAcao({ data }),
  recriarSala: (data) => recriarSala({ data }),
})

export function useRoom<T>(seletor: (estado: ReturnType<typeof room.getState>) => T): T {
  return useStore(room, seletor)
}

export function useSalaConexao(codigo: string): void {
  useEffect(() => room.getState().abrir(codigo), [codigo])
}

/** Consulte no cliente ao montar a tela inicial. */
export async function obterSalaParaVoltar() {
  if (typeof window === "undefined") return null
  prefs.getState().inicializar()
  const { ultimaSala } = prefs.getState()
  if (!ultimaSala) return null
  try {
    if (!await salaExiste({ data: ultimaSala.codigo })) return null
    const atual = prefs.getState().ultimaSala
    return atual?.codigo === ultimaSala.codigo ? atual : null
  } catch {
    return null
  }
}
