import type { AnyFieldMeta } from "@tanstack/react-form"

/** Reject empty and whitespace-only text fields. */
export const requiredText = ({ value }: { value: string }) => value.trim() ? undefined : true

/**
 * Show no error before the first submit attempt.
 * Afterward, update the error as the user types and clear it once the value is valid.
 */
export function fieldError(meta: AnyFieldMeta, triedSubmit: boolean, message: string): string | undefined {
  return triedSubmit && meta.errors.length > 0 ? message : undefined
}

/** Focus the first invalid field after rendering submission errors. */
export function focusFirstError() {
  requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus())
}
