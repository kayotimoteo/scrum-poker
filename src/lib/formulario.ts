import type { AnyFieldMeta } from "@tanstack/react-form"

/** Validador de campo de texto que não aceita só espaços. */
export const obrigatorio = (mensagem: string) =>
  ({ value }: { value: string }) => value.trim() ? undefined : mensagem

/**
 * Erro que o campo deve mostrar. Até a primeira tentativa de envio o formulário fica quieto;
 * depois disso o erro acompanha a digitação e some assim que o valor fica válido.
 */
export function erroDoCampo(meta: AnyFieldMeta, tentouEnviar: boolean): string | undefined {
  const [erro] = meta.errors
  return tentouEnviar && typeof erro === "string" ? erro : undefined
}

/** Leva o foco ao primeiro campo com erro, depois que a tela mostra os erros do envio. */
export function focarPrimeiroErro() {
  requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus())
}
