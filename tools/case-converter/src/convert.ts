import { isForm, isNamed, isNumeral, styleForm } from "./forms.ts"
import { alternate, capitalize, lower, upper, type Language } from "./letters.ts"
import {
  hasStarts,
  isRest,
  isSmall,
  isSpecial,
  linesIn,
  type Kind,
  type Line,
  type Word,
} from "./lines.ts"
import { fixedIn } from "./pieces.ts"

export { smallWords } from "./lines.ts"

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

/** Those that make a name for code of each line. */
export const isForCode = (to: Case): boolean => to === "camel" || to === "snake" || to === "kebab"

type Styled = "sentence" | "title" | "each"

const isStyled = (to: Case): to is Styled => to === "sentence" || to === "title" || to === "each"

export type Input = { text: string; to: Case; language: Language }

export type Output = {
  text: string
  /** How many lines were typed in which way, where that counts. */
  lines: Record<Kind, number>
  /** Whether words that seem to start a sentence stay small, as they were typed so. */
  hesitant: boolean
  /** The first few names of sites and files that stay as they are. Nothing marks them for sure. */
  guessed: string[]
}

/** Words of one letter. A single capital that isn't one of them means something, as in `vitamin C`. */
const single: Record<Language, string> = {
  en: "aio",
  az: "o",
  nl: "u",
  lt: "oįėuiaà",
  tr: "o",
  // Of any language that has them, but without those that are more often a letter of their own.
  other: "aeiouyàèéêóôåöæøwzkv\u0430\u0432\u0438\u043A\u043E\u0441\u0443\u044F\u0456\u0454οηήὁἡὦ",
}

const isLetter = (text: string): boolean => /^\p{L}\p{M}*$/u.test(text)

/** The English word for the person who speaks. */
const isMe = (small: string, language: Language): boolean =>
  language === "en" && /^i(?:['’´`]\p{L}+)*$/u.test(small)

/** A single letter in capitals that means something. */
const isSign = ({ text, tied }: Word, small: string, follows: string, language: Language) =>
  isLetter(text) && (tied || follows === "." || !single[language].includes(small))

/** `Q3`, `4B` or `H2O`, but not `1990S`. */
const isCode = (text: string): boolean =>
  /\p{Lu}/u.test(text) &&
  /\d/.test(text) &&
  /^\p{Lu}?(?:\d+\p{Lu})*\d*$/u.test(text) &&
  !/^\d{2,}S$/.test(text)

/** `r&d` as `R&D`, and `m&ms` as `M&Ms`. */
const raise = (text: string, language: Language): string =>
  upper(text.replace("&amp;", "&"), language)
    .replace(/(?<=&\p{Lu})S$/u, "s")
    .replace("&", text.includes("&amp;") ? "&amp;" : "&")

type Place = { line: Line; index: number }

/** Changes a word in small letters or a mix. Rules that hold for each of the three cases come first. */
const restyle = (found: Word, { line, index }: Place, to: Styled, language: Language): string => {
  const { text, opens, quoted, resumes, cut, tied, hyphen, fixed } = found
  const caps = line.kind === "caps"
  if (fixed) return text
  const small = lower(text, language)
  const starts = opens === "line" || opens === "sure"
  if (isForm(text)) {
    const formed = styleForm(text, { caps, title: to !== "sentence", language })
    return starts && formed === small ? capitalize(formed, language) : formed
  }
  if (text.includes("&")) {
    return text === small && (starts || to !== "sentence") ? raise(text, language) : text
  }
  if (text.includes("/")) return caps ? small : text
  // With Caps Lock on, only a mix of both means something.
  if (
    caps
      ? /^\p{L}/u.test(text) && /(?!ß)\p{Ll}/u.test(text) && /\p{Lu}/u.test(text)
      : isSpecial(text, language)
  ) {
    return text
  }
  const written = text === text.toUpperCase()
  if (isNumeral(text, line.words[index - 1]?.text, language) && (written || to !== "sentence")) {
    return text.toUpperCase()
  }
  if (isCode(text)) return text
  // A capital behind digits would be another word: `21st`, `1990s`.
  if (/^\p{N}/u.test(text) || isRest(found, language)) return small

  if (to === "sentence") {
    const follows = line.text.charAt(found.start + text.length)
    // A year in Polish: `2024 r.`
    const isYear =
      language === "other" && small === "r" && /\d{4}\s$/.test(line.text.slice(0, found.start))
    const stays =
      (written && !isYear && isSign(found, small, follows, language)) ||
      (follows === "." && isNamed(small, language))
    return starts || quoted || stays || isMe(small, language) ? capitalize(small, language) : small
  }
  if (to === "each" || language !== "en" || (written && tied)) return capitalize(small, language)
  const isLast = index === line.words.length - 1
  // `Rock 'n' Roll` and `Guns n' Roses`
  const isAnd = cut || /^['’]/.test(line.text.slice(found.start + text.length))
  const isLittle = isSmall(small) && (small !== "n" || isAnd)
  // `In-House` and `Check-In`, but `State-of-the-Art`.
  const isEdge = hyphen.behind !== hyphen.before
  return isLittle && !starts && !quoted && !resumes && !isLast && !isEdge
    ? small
    : capitalize(small, language)
}

/** An ordinary line keeps all its capitals. Only starts of sentences get one. */
const amend = (found: Word, starts: boolean, language: Language): string => {
  const { text, fixed } = found
  if (fixed || /^\p{N}/u.test(text) || isRest(found, language)) return text
  if (text.includes("&"))
    return starts && text === lower(text, language) ? raise(text, language) : text
  if (text.includes("/") || isSpecial(text, language)) return text
  return starts || isMe(text, language) ? capitalize(text, language) : text
}

const put = (line: Line, to: (found: Word, index: number) => string): string => {
  let made = ""
  let end = 0
  for (const [index, found] of line.words.entries()) {
    made += line.text.slice(end, found.start) + to(found, index)
    end = found.start + found.text.length
  }
  return made + line.text.slice(end)
}

/** The parts of a name for code, in small letters. */
const partsOf = (line: string, language: Language): string[] =>
  line
    .normalize("NFC")
    .replace(/['’´`·‧\u00AD\u200B\u2060\uFEFF]/g, "")
    // Its dot would stay behind as a sign of its own that nobody sees.
    .replace(/İ/g, language === "tr" || language === "az" ? "İ" : "I")
    // `userIDs` are IDs, and not an I with Ds.
    .replace(/(?<=[\p{Ll}\p{N}])(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}(?!s(?!\p{Ll}))\p{Ll})/gu, " ")
    .split(/[^\p{L}\p{N}\p{M}\u200C\u200D]+/u)
    .filter((part) => part !== "")
    .map((part) => lower(part, language))

const camel = (parts: readonly string[], language: Language): string =>
  parts
    .map((part, index) => {
      if (index === 0) return part
      // Two numbers would become one.
      const isNumber = /^\p{N}/u.test(part) && /\p{N}$/u.test(parts[index - 1] ?? "")
      return isNumber ? `_${part}` : capitalize(part, language)
    })
    .join("")

const alternating = (line: string, language: Language): string => {
  const change = (text: string) =>
    text.replace(
      /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:(?:\p{Cf}+|['’´`·‧])\p{L}[\p{L}\p{N}\p{M}]*)*/gu,
      (found) => alternate(lower(found, language), language),
    )
  let made = ""
  let end = 0
  for (const { text, start } of fixedIn(line)) {
    made += change(line.slice(end, start)) + text
    end = start + text.length
  }
  return made + change(line.slice(end))
}

const plain: Record<Exclude<Case, Styled>, (line: string, language: Language) => string> = {
  upper,
  lower,
  alternating,
  camel: (line, language) => camel(partsOf(line, language), language),
  snake: (line, language) => partsOf(line, language).join("_"),
  kebab: (line, language) => partsOf(line, language).join("-"),
}

const byLine = (text: string, change: (line: string) => string): string =>
  text.replace(/[^\r\n]+/g, change)

const guessedIn = (text: string): string[] => {
  const found = new Set<string>()
  for (const [line] of text.matchAll(/[^\r\n]+/g)) {
    for (const { text: name, guess } of fixedIn(line))
      if (guess && name.length < 60) found.add(name)
    if (found.size > 2) break
  }
  return [...found].slice(0, 3)
}

export const convert = ({ text, to, language }: Input): Output => {
  const lines = { caps: 0, headline: 0, ordinary: 0 }
  if (!isStyled(to)) {
    const guessed = to === "alternating" ? guessedIn(text) : []
    return {
      text: byLine(text, (line) => plain[to](line, language)),
      lines,
      hesitant: false,
      guessed,
    }
  }

  const all = linesIn(text, language)
  const typed = to === "sentence" && hasStarts(all, language)
  let hesitant = false
  let count = 0
  const made = byLine(text, () => {
    const line = all[count]
    if (line === undefined) return ""
    count += 1
    const { kind } = line
    if (/\p{L}/u.test(line.text)) lines[kind] += 1
    if (to !== "sentence" || kind !== "ordinary") {
      return put(line, (found, index) => restyle(found, { line, index }, to, language))
    }
    return put(line, (found) => {
      const { opens } = found
      const isStart = opens === "line" || opens === "sure"
      const starts = isStart && !(typed && (opens === "sure" || line.goesOn))
      if (isStart && !starts && !found.fixed && /^\p{Ll}/u.test(found.text)) {
        hesitant ||= !isSpecial(found.text, language)
      }
      return amend(found, starts, language)
    })
  })
  return { text: made, lines, hesitant, guessed: guessedIn(text) }
}
