const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
const CODE_PATTERN = new RegExp(`^[${ALPHABET}]{6}$`, "i")
const CARDS = [1, 2, 3, 5, 8, 13, 20, 40, 100] as const
export const DECKS = [8, 13, 20, 40, 100] as const

export type Vote = (typeof CARDS)[number]
export type Deck = (typeof DECKS)[number]

/** The random source must return numbers in the range [0, 1). */
export function generateRoomCode(randomSource: () => number): string {
  return Array.from({ length: 6 }, () => ALPHABET[Math.floor(randomSource() * ALPHABET.length)]).join("")
}

/** Return the canonical uppercase code or null if invalid. */
export function normalizeRoomCode(code: string): string | null {
  const textValue = code.trim()
  return CODE_PATTERN.test(textValue) ? textValue.toUpperCase() : null
}

export function deckCards(deck: Deck): readonly Vote[] {
  return CARDS.filter((card) => card <= deck)
}
