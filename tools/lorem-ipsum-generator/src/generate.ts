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

const wordsOf = (sentence: string): string[] => sentence.split(" ")

const cut = (sentence: string, count: number): string =>
  `${wordsOf(sentence).slice(0, count).join(" ").replace(/[,.]$/, "")}.`

/** Takes sentences until `count` of what `sizeOf` counts is there, and cuts the last one to fit. */
const take = (
  { count, classic: startsClassic }: Settings,
  sizeOf: (sentence: string) => number,
): string[][] => {
  const taken: string[][] = []
  let left = count
  for (const paragraph of paragraphs(startsClassic)) {
    const own: string[] = []
    for (const sentence of paragraph) {
      if (left <= 0) break
      const size = sizeOf(sentence)
      own.push(size > left ? cut(sentence, left) : sentence)
      left -= size
    }
    taken.push(own)
    if (left <= 0) break
  }
  return taken
}

/** Exactly so many letters, in one paragraph. */
const bytes = ({ count, classic: startsClassic }: Settings): string => {
  let text = ""
  for (const paragraph of paragraphs(startsClassic)) {
    text += `${paragraph.join(" ")} `
    // What comes after it can be needed for its last word.
    if (text.length > count + 40) break
  }
  if (count < 2) return text.slice(0, count)
  // Before the period stands a letter. Where a space or a sign would, the next word goes on instead.
  const kept = text.slice(0, count - 1).replace(/[^a-z]+$/i, "")
  const rest = text
    .slice(kept.length)
    .replace(/[^a-z]/gi, "")
    .toLowerCase()
  return `${kept}${rest.slice(0, count - 1 - kept.length)}.`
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
  const sizeOf = unit === "words" ? (sentence: string) => wordsOf(sentence).length : () => 1
  return take(settings, sizeOf).map((sentences) => sentences.join(" "))
}

export const write = (made: readonly string[], html: boolean): string =>
  html ? made.map((text) => `<p>${text}</p>`).join("\n") : made.join("\n\n")
