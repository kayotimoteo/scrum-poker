import { useEffect } from "react"
import { useStore } from "zustand"
import { conectar } from "./conectar-sala"
import { sonsDoSnapshot } from "./eventos-som"
import { entrar, enviarAcao, recriarSala, salaExiste } from "./funcoes-sala"
import { prefs } from "./prefs"
import { criarRoom } from "./room"
import { tocarSomDaSala } from "./sons-sala"

export const room = criarRoom(prefs, {
  conectar,
  entrar: (data) => entrar({ data }),
  enviarAcao: (data) => enviarAcao({ data }),
  recriarSala: (data) => recriarSala({ data }),
})

export function useRoom<T>(seletor: (estado: ReturnType<typeof room.getState>) => T): T {
  return useStore(room, seletor)
}

export function useSalaConexao(codigo: string, expirada: boolean): void {
  useEffect(() => {
    const cancelarSons = room.subscribe((atual, anterior) => {
      const { snapshot } = atual
      const { aparelhoId } = prefs.getState()
      if (!snapshot || snapshot === anterior.snapshot || !aparelhoId || anterior.status === "reconectando") return
      for (const som of sonsDoSnapshot(anterior.snapshot, snapshot, aparelhoId)) void tocarSomDaSala(som)
    })
    const fechar = room.getState().abrir(codigo, expirada)
    return () => {
      cancelarSons()
      fechar()
    }
  }, [codigo, expirada])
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
