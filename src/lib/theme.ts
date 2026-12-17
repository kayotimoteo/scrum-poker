import { useEffect } from "react"
import { PREFS_KEY, prefs, usePrefs } from "./prefs"

import { storedThemeField, storedThemes } from "./room-compatibility"

const query = "(prefers-color-scheme: light)"

export const initializeTheme = `(() => {
  let storedTheme;
  try { storedTheme = JSON.parse(localStorage.getItem(${JSON.stringify(PREFS_KEY)}))?.state?.[${JSON.stringify(storedThemeField)}]; } catch {}
  const light = storedTheme === ${JSON.stringify(storedThemes.light)} || (storedTheme !== ${JSON.stringify(storedThemes.dark)} && matchMedia(${JSON.stringify(query)}).matches);
  document.documentElement.dataset.theme = light ? "tech-light" : "tech";
})()`

export function useDocumentTheme() {
  const theme = usePrefs((state) => state.theme)
  useEffect(() => {
    const system = window.matchMedia(query)
    const apply = () => {
      const current = prefs.getState().theme
      const light = current === "light" || (current === "system" && system.matches)
      document.documentElement.dataset.theme = light ? "tech-light" : "tech"
    }
    apply()
    system.addEventListener("change", apply)
    return () => system.removeEventListener("change", apply)
  }, [theme])
}
