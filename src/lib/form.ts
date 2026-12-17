import type { AnyFieldMeta } from "@tanstack/react-form"

/** Reject empty and whitespace-only text fields. */
export const requiredText = (message: string) =>
  ({ value }: { value: string }) => value.trim() ? undefined : message

/**
 * Show no error before the first submit attempt.
 * Afterward, update the error as the user types and clear it once the value is valid.
 */
export function fieldError(meta: AnyFieldMeta, triedSubmit: boolean): string | undefined {
  const [errorMessage] = meta.errors
  return triedSubmit && typeof errorMessage === "string" ? errorMessage : undefined
}

/** Focus the first invalid field after rendering submission errors. */
export function focusFirstError() {
  requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus())
}
