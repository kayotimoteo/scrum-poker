const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
const FORMATO_CODIGO = new RegExp(`^[${ALFABETO}]{6}$`, "i")
const CARTAS = [1, 2, 3, 5, 8, 13, 20, 40, 100] as const
export const BARALHOS = [8, 13, 20, 40, 100] as const

export type Voto = (typeof CARTAS)[number]
export type Baralho = (typeof BARALHOS)[number]

/** A fonte aleatória deve produzir números no intervalo [0, 1). */
export function gerarCodigoSala(aleatorio: () => number): string {
  return Array.from({ length: 6 }, () => ALFABETO[Math.floor(aleatorio() * ALFABETO.length)]).join("")
}

/** Retorna o código canônico em maiúsculas, ou null se inválido. */
export function normalizarCodigoSala(codigo: string): string | null {
  const texto = codigo.trim()
  return FORMATO_CODIGO.test(texto) ? texto.toUpperCase() : null
}

export function cartasDoBaralho(baralho: Baralho): readonly Voto[] {
  return CARTAS.filter((carta) => carta <= baralho)
}
