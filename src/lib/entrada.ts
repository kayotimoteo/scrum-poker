import type { prefs } from "./prefs"

export function preencherCriacao({ ultimoNomeSala, ultimoBaralho, nome, papel }: Pick<
  ReturnType<typeof prefs.getState>, "ultimoNomeSala" | "ultimoBaralho" | "nome" | "papel"
>) {
  return { nomeSala: ultimoNomeSala, baralho: ultimoBaralho, nome, papel }
}

export async function copiarConvite(codigo: string) {
  await navigator.clipboard.writeText(new URL(`/s/${codigo}`, window.location.origin).href)
}
