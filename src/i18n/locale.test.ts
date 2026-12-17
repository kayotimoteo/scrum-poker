import { expect, test } from "bun:test"
import en from "../../messages/en.json"
import ptBR from "../../messages/pt-BR.json"
import * as m from "../paraglide/messages.js"
import { localizedPath, resolveLocale, savedLocale } from "./locale"

test("both dictionaries define the same messages and interpolation inputs", () => {
  expect(Object.keys(ptBR).sort()).toEqual(Object.keys(en).sort())
  const inputs = (pattern: string) => [...pattern.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort()
  for (const key of Object.keys(en) as (keyof typeof en)[]) {
    expect(inputs(ptBR[key])).toEqual(inputs(en[key]))
  }
})

test("compiled messages interpolate counts in each locale", () => {
  expect<string>(m.pending_one({ count: 1 }, { locale: "en" })).toBe("1 vote is pending.")
  expect<string>(m.pending_many({ count: 2 }, { locale: "en" })).toBe("2 votes are pending.")
  expect<string>(m.pending_one({ count: 1 }, { locale: "pt-BR" })).toBe("Há 1 pendente.")
  expect<string>(m.pending_many({ count: 2 }, { locale: "pt-BR" })).toBe("Há 2 pendentes.")
})

test("locale resolution honors URL, saved preference, browser languages, then English", () => {
  expect(resolveLocale("/pt-BR/s/ABC234", "en", "en-US")).toBe("pt-BR")
  expect(resolveLocale("/en", "pt-BR", "pt")).toBe("en")
  expect(resolveLocale("/create", "pt-BR", "en")).toBe("pt-BR")
  expect(resolveLocale("/", undefined, "fr, en;q=0.4, pt-PT;q=0.9")).toBe("pt-BR")
  expect(resolveLocale("/", undefined, "en-GB,pt-BR")).toBe("en")
  expect(resolveLocale("/", undefined, "pt-BR;q=0, fr")).toBe("en")
  expect(resolveLocale("/", undefined, "pt-BR;q=invalid")).toBe("en")
  expect(resolveLocale("/")).toBe("en")
})

test("preferences and path changes keep locale and room identifiers separate", () => {
  expect(savedLocale("other=pt-BR; scrum-poker-locale=en")).toBe("en")
  expect(savedLocale("scrum-poker-locale=fr")).toBeUndefined()
  expect(localizedPath("/", "pt-BR")).toBe("/pt-BR")
  expect(localizedPath("/pt-BR/s/ABC234", "en")).toBe("/en/s/ABC234")
})
