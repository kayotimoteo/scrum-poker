import { prefs } from "../lib/prefs"
import { ActionButton } from "./actions"
import { Icon } from "./icon"

export function ThemeButton({ className }: { className?: string }) {
  return <ActionButton className={className} size="icon" tone="ghost" aria-label="Alternar tema"
    icon={<><Icon name="moon" className="dark:hidden" /><Icon name="sun" className="hidden dark:block" /></>}
    onClick={() => prefs.getState().atualizar({
      tema: document.documentElement.dataset.theme === "tech" ? "claro" : "escuro",
    })}
  />
}
