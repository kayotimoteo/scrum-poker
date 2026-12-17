import { useEffect } from "react"
import { CHAVE_PREFS, prefs, usePrefs } from "./prefs"

const consulta = "(prefers-color-scheme: light)"

export const iniciarTema = `(() => {
  let tema;
  try { tema = JSON.parse(localStorage.getItem(${JSON.stringify(CHAVE_PREFS)}))?.state?.tema; } catch {}
  const claro = tema === "claro" || (tema !== "escuro" && matchMedia(${JSON.stringify(consulta)}).matches);
  document.documentElement.dataset.theme = claro ? "tech-light" : "tech";
})()`

export function useTemaDocumento() {
  const tema = usePrefs((estado) => estado.tema)
  useEffect(() => {
    const sistema = window.matchMedia(consulta)
    const aplicar = () => {
      const atual = prefs.getState().tema
      const claro = atual === "claro" || (atual === "sistema" && sistema.matches)
      document.documentElement.dataset.theme = claro ? "tech-light" : "tech"
    }
    aplicar()
    sistema.addEventListener("change", aplicar)
    return () => sistema.removeEventListener("change", aplicar)
  }, [tema])
}
