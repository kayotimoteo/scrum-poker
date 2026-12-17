import { useLocation, useNavigate } from "@tanstack/react-router"
import { localizedPath } from "../i18n/locale"
import { useLocale, useTranslate } from "../i18n/messages"
import { prefs } from "../lib/prefs"
import * as m from "../paraglide/messages.js"
import { ActionButton } from "./actions"
import { ThemeButton } from "./theme-button"

export function HeaderControls({ className }: { className?: string }) {
  const locale = useLocale()
  const t = useTranslate()
  const location = useLocation()
  const navigate = useNavigate()
  const nextLocale = locale === "en" ? "pt-BR" : "en"
  return <>
    <ActionButton size="icon" tone="ghost" icon={<span className="font-mono text-xs">{t(locale === "en" ? m.language_pt_short : m.language_en_short)}</span>}
      aria-label={t(m.language)} title={t(m.language)} onClick={() => {
        prefs.getState().initialize()
        prefs.getState().update({ locale: nextLocale })
        void navigate({
          href: localizedPath(location.pathname, nextLocale) + location.searchStr + (location.hash ? `#${location.hash}` : ""),
          resetScroll: false,
        })
      }} />
    <ThemeButton className={className} />
  </>
}
