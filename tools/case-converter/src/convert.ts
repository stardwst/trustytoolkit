import { alternate, capitalize, lower, upper, type Language } from "./letters.ts"

export const cases = [
  "upper",
  "lower",
  "sentence",
  "title",
  "each",
  "alternating",
  "camel",
  "snake",
  "kebab",
] as const

export type Case = (typeof cases)[number]

/** Those of the APA's style. */
const small = new Set(
  "a an the and as at but by for if in nor of off on or per so to up via yet".split(" "),
)

/** After these, a period doesn't end a sentence. */
const shortened = new Set(["mr", "mrs", "ms", "dr", "prof", "st", "vs", "cf"])

type Word = {
  text: string
  start: number
  /** Whether it starts a sentence. */
  opens: boolean
  /** Whether it comes after a colon or a dash. */
  resumes: boolean
  /** A link or an address, which stays as it is. */
  fixed: boolean
}

const word = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’][\p{L}\p{M}]+)*/gu

const isAddress = (token: string): boolean =>
  /:\/\/|@|^\W*www\.|\w\.(?:com|org|net|edu|gov|io|dev)(?![\p{L}\d])/iu.test(token)

const endsSentence = (between: string, before: string): boolean => {
  // The question mark of Greek looks like a semicolon.
  const greek = /^;\s/.test(between) && /\p{Script=Greek}\p{M}*$/u.test(before)
  if (greek || /[!?…]["'”’»)\]]*\s/.test(between)) return true
  if (!/\.["'”’»)\]]*\s/.test(between)) return false
  return (
    !between.startsWith(".") || !(/^\p{L}$/u.test(before) || shortened.has(before.toLowerCase()))
  )
}

/** The words of a line. A link or an address counts as one. */
const wordsIn = (line: string): Word[] => {
  const words: Word[] = []
  let before: string | undefined
  let end = 0
  const add = (text: string, start: number, fixed: boolean) => {
    const between = line.slice(end, start)
    const opens = before === undefined || endsSentence(between, before)
    const resumes = /:\s|[–—]|\s-+\s/.test(between)
    words.push({ text, start, opens, resumes, fixed })
    before = text
    end = start + text.length
  }
  for (const { 0: token, index } of line.matchAll(/\S+/g)) {
    if (isAddress(token)) add(token, index, true)
    else for (const found of token.matchAll(word)) add(found[0], index + found.index, false)
  }
  return words
}

/** Whether a word has a capital that no rule explains, such as `NASA` or `iPhone`. */
const isSpecial = (text: string, language: Language): boolean =>
  !(language === "nl" && /^IJ\P{Lu}*$/u.test(text)) && /^\P{L}*\p{L}.*\p{Lu}/u.test(text)

const change = (
  line: string,
  language: Language,
  to: (word: Word, small: string, isLast: boolean) => string,
): string => {
  const shouted = !/\p{Ll}/u.test(line)
  const words = wordsIn(line)
  let made = ""
  let end = 0
  for (const [index, found] of words.entries()) {
    const { text, start, fixed } = found
    made += line.slice(end, start)
    made +=
      fixed || (!shouted && isSpecial(text, language))
        ? text
        : to(found, lower(text, language), index === words.length - 1)
    end = start + text.length
  }
  return made + line.slice(end)
}

const sentence = (line: string, language: Language): string =>
  change(line, language, ({ opens }, text) =>
    opens || (language === "other" && /^i(?:['’](?:m|ve|ll|d))?$/.test(text))
      ? capitalize(text, language)
      : text,
  )

const title = (line: string, language: Language): string =>
  change(line, language, ({ opens, resumes }, text, isLast) =>
    language === "other" && small.has(text) && !opens && !resumes && !isLast
      ? text
      : capitalize(text, language),
  )

const alternating = (line: string, language: Language): string =>
  line.replace(word, (text) => alternate(lower(text, language), language))

/** The parts of a name for code, in small letters. */
const partsOf = (line: string): string[] =>
  line
    .replace(/['’]/g, "")
    .replace(/(?<=[\p{Ll}\p{N}])(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll})/gu, " ")
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .filter((part) => part !== "")
    .map((part) => lower(part, "other"))

const byLine: Record<
  Exclude<Case, "upper" | "lower">,
  (line: string, language: Language) => string
> = {
  sentence,
  title,
  each: (line, language) => change(line, language, (_, text) => capitalize(text, language)),
  alternating,
  camel: (line) =>
    partsOf(line)
      .map((part, index) => (index === 0 ? part : capitalize(part, "other")))
      .join(""),
  snake: (line) => partsOf(line).join("_"),
  kebab: (line) => partsOf(line).join("-"),
}

export type Input = { text: string; to: Case; language: Language }

export const convert = ({ text, to, language }: Input): string => {
  if (to === "upper") return upper(text, language)
  if (to === "lower") return lower(text, language)
  return text.replace(/[^\r\n]+/g, (line) => byLine[to](line, language))
}
