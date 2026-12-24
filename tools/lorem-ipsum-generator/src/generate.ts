import { classic, words } from "./latin.ts"

export const units = ["paragraphs", "sentences", "words", "bytes"] as const

export type Unit = (typeof units)[number]

/** The most of each. That is more than a layout needs, and still made at once. */
export const limits: Record<Unit, number> = {
  paragraphs: 100,
  sentences: 1000,
  words: 10_000,
  bytes: 100_000,
}

export type Settings = { unit: Unit; count: number; classic: boolean }

/** Numbers without a pattern to the eye, and always the same ones (mulberry32). */
const sequence = () => {
  let state = 45
  return (from: number, to: number): number => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return from + (((mixed ^ (mixed >>> 14)) >>> 0) % (to - from + 1))
  }
}

const capitalize = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1)

/** Paragraphs without an end, each as its sentences. */
const paragraphs = function* (startsClassic: boolean): Generator<string[]> {
  const next = sequence()
  let recent: string[] = []

  const word = (): string => {
    let found = ""
    // The same word twice within a few looks like a mistake.
    do found = words[next(0, words.length - 1)] ?? ""
    while (recent.includes(found))
    recent = [...recent.slice(-5), found]
    return found
  }

  const sentence = (): string => {
    const length = next(5, 14)
    // A comma in longer ones, away from both ends.
    const comma = length > 8 ? next(3, length - 4) : undefined
    const made = Array.from({ length }, (_, index) => word() + (index === comma ? "," : ""))
    return `${capitalize(made.join(" "))}.`
  }

  if (startsClassic) yield [...classic]
  for (;;) yield Array.from({ length: next(4, 7) }, sentence)
}

const wordsOf = (sentence: string): string[] => sentence.replace(/\.$/, "").split(" ")

const endWith = (own: readonly string[]): string => `${own.join(" ").replace(/,$/, "")}.`

/** One sentence of two, as a last one of a single word looks like a mistake. */
const merge = (sentence: string, next: readonly string[]): string[] => [
  ...wordsOf(sentence),
  ...next.map((word) => word.toLowerCase()),
]

/** Exactly so many sentences, or words, in paragraphs. */
const take = ({ unit, count, classic: startsClassic }: Settings): string[][] => {
  const taken: string[][] = []
  let left = count
  for (const paragraph of paragraphs(startsClassic)) {
    const own: string[] = []
    for (const sentence of paragraph) {
      if (left <= 0) break
      const all = wordsOf(sentence)
      const kept = unit === "words" ? all.slice(0, left) : all
      const last = own.length > 0 ? own : taken.at(-1)
      const before = last?.at(-1)
      if (unit === "words" && left === 1 && last !== undefined && before !== undefined) {
        last[last.length - 1] = endWith(merge(before, kept))
      } else own.push(endWith(kept))
      left -= unit === "words" ? kept.length : 1
    }
    if (own.length > 0) taken.push(own)
    if (left <= 0) break
  }
  return taken
}

/** A word of exactly so many letters that isn't among the last ones. */
const wordOf = (length: number, before: readonly string[]): string | undefined => {
  const recent = new Set(before.slice(-5).map((word) => word.toLowerCase().replace(",", "")))
  const fitting = words.filter((word) => word.length === length && !recent.has(word))
  return fitting[before.length % fitting.length]
}

/** One word for so many letters, or several where none is that long. */
const fill = (length: number, before: readonly string[]): string | undefined => {
  const one = wordOf(length, before)
  if (one !== undefined || length < 15) return one
  const next = wordOf(5, before) ?? ""
  const rest = fill(length - 6, [...before, next])
  return rest === undefined ? undefined : `${next} ${rest}`
}

/** The first of the words, and where they don't end at `length`, another one that does. */
const fit = (own: readonly string[], length: number): string | undefined => {
  for (let count = own.length; count > 0; count -= 1) {
    const kept = own.slice(0, count)
    const text = kept.join(" ")
    if (text.length === length && count > 1 && !text.endsWith(",")) return text
    const last = fill(length - text.length - 1, kept)
    if (last !== undefined) return `${text} ${last}`
  }
  return undefined
}

/** Exactly so many letters, in one paragraph. */
const bytes = ({ count, classic: startsClassic }: Settings): string => {
  const made: string[] = []
  // The space after a sentence counts with it.
  let left = count + 1
  for (const paragraph of paragraphs(startsClassic)) {
    for (const sentence of paragraph) {
      if (sentence.length + 1 <= left) {
        made.push(sentence)
        left -= sentence.length + 1
        if (left === 0) return made.join(" ")
        continue
      }
      const own = wordsOf(sentence)
      const end = fit(own, left - 2)
      if (end !== undefined) return [...made, `${end}.`].join(" ")
      const before = made.pop()
      // Too short for two words.
      if (before === undefined) return `${capitalize(wordOf(count - 1, []) ?? "")}.`.slice(-count)
      const merged = fit(merge(before, own), left + before.length - 1)
      return [...made, `${merged}.`].join(" ")
    }
  }
  return ""
}

/** The same settings always make the same text, and more of it starts like less. */
export const generate = (settings: Settings): string[] => {
  const { unit, count, classic: startsClassic } = settings
  if (unit === "bytes") return [bytes(settings)]
  if (unit === "paragraphs") {
    const made: string[] = []
    for (const paragraph of paragraphs(startsClassic)) {
      made.push(paragraph.join(" "))
      if (made.length === count) break
    }
    return made
  }
  return take(settings).map((sentences) => sentences.join(" "))
}

export const write = (made: readonly string[], html: boolean): string =>
  html ? made.map((text) => `<p>${text}</p>`).join("\n") : made.join("\n\n")
