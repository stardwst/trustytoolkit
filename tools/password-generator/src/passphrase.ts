import type { Pick } from "./random.ts"

/** Without one between them, words could run together into others. */
export const separators = { hyphen: "-", period: ".", space: " " } as const

export type Separator = keyof typeof separators

export type PassphraseSettings = {
  count: number
  separator: Separator
  capitals: boolean
  digit: boolean
}

const capitalize = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1)

export const makePassphrase = (
  { count, separator, capitals, digit }: PassphraseSettings,
  words: readonly string[],
  pick: Pick,
): string => {
  const chosen = Array.from({ length: count }, () => words[pick(words.length)] ?? "")
  const styled = capitals ? chosen.map(capitalize) : chosen
  const place = digit ? pick(count) : undefined
  return styled
    .map((word, index) => (index === place ? `${word}${pick(10)}` : word))
    .join(separators[separator])
}

/** Capitals add nothing, as each word gets one. */
export const passphraseBits = (
  { count, digit }: PassphraseSettings,
  words: readonly string[],
): number => count * Math.log2(words.length) + (digit ? Math.log2(10 * count) : 0)
