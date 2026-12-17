import { createContext, useContext } from "react"
import type { Locale } from "./locale"
import { defaultLocale } from "./locale"

export const LocaleContext = createContext<Locale>(defaultLocale)
export const useLocale = () => useContext(LocaleContext)

export type Message<Input = Record<string, never>> =
  (input: Input, options: { locale: Locale }) => string

export function useTranslate() {
  const locale = useLocale()
  return <Input>(message: Message<Input>, ...args: Input extends Record<string, never> ? [input?: Input] : [input: Input]) =>
    message(args[0] as Input, { locale })
}
