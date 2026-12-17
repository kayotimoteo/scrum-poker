export const defaultLocale = "en"
export type Locale = "en" | "pt-BR"
export const localeCookie = "scrum-poker-locale"

export function isLocale(value: string | undefined): value is Locale {
  return value === "en" || value === "pt-BR"
}

export function parseLocaleParams<T extends { locale?: string }>(params: T): (Omit<T, "locale"> & { locale?: Locale }) | false {
  const { locale, ...rest } = params
  if (locale !== undefined && !isLocale(locale)) return false
  return { ...rest, locale }
}

export function pathLocale(pathname: string): Locale | undefined {
  const segment = pathname.split("/")[1]
  return isLocale(segment) ? segment : undefined
}

export function savedLocale(cookies: string): Locale | undefined {
  const value = cookies.split(";").map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${localeCookie}=`))?.split("=")[1]
  return isLocale(value) ? value : undefined
}

export function resolveLocale(pathname: string, preference?: Locale, languages = ""): Locale {
  const explicit = pathLocale(pathname)
  if (explicit) return explicit
  if (preference) return preference

  const ranked = languages.split(",").map((range) => {
    const [tag, parameter] = range.trim().toLowerCase().split(";")
    const weight = parameter === undefined ? 1 : Number(/^q\s*=\s*(.+)$/.exec(parameter.trim())?.[1])
    return { language: tag.split("-")[0], weight }
  }).filter(({ weight }) => weight > 0 && weight <= 1)
    .sort((a, b) => b.weight - a.weight)

  const preferred = ranked.find(({ language }) => language === "en" || language === "pt")
  return preferred?.language === "pt" ? "pt-BR" : defaultLocale
}

export function localizedPath(pathname: string, locale: Locale): string {
  const prefix = pathLocale(pathname)
  const path = prefix ? pathname.slice(prefix.length + 1) : pathname
  return `/${locale}${path === "/" ? "" : path}`
}
