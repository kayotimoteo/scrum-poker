import { prefs } from "../lib/prefs"
import { ActionButton } from "./actions"
import { Icon } from "./icon"

export function ThemeButton({ className }: { className?: string }) {
  return <ActionButton className={className} size="icon" tone="ghost" aria-label="Toggle theme"
    icon={<><Icon name="moon" className="dark:hidden" /><Icon name="sun" className="hidden dark:block" /></>}
    onClick={() => prefs.getState().update({
      theme: document.documentElement.dataset.theme === "tech" ? "light" : "dark",
    })}
  />
}
