import { isForm, isShortened } from "./forms.ts"
import type { Language } from "./letters.ts"
import { fixedIn, type Piece } from "./pieces.ts"

/** The words that the APA's style leaves small, and the `n` of `Rock 'n' Roll`. */
export const smallWords =
  "a an the and as at but by for if in nor of off on or per so to up via yet 'n'".split(" ")

export const isSmall = (() => {
  const all = new Set(smallWords.map((text) => text.replaceAll("'", "")))
  return (text: string): boolean => all.has(text)
})()

/** Dutch words that are only the rest of one, as in `'s avonds`. The next one gets the capital. */
const remains = new Set(["s", "t", "n", "k", "m", "r"])

const form = String.raw`(?<![\p{L}\p{N}.])(?:\p{L}{1,2}(?:\.\p{L}{1,2})+|(?:\p{Lu}\.)+\p{Lu}\p{Ll}{2,4})(?![\p{L}\p{N}])(?:\.?['’]\p{L}{1,2}(?!\p{L}))?`

/** Inside of a word: characters that can't be seen, such as a soft hyphen, and the signs of `don't` and `paral·lel`. */
const inner = "(?:\\p{Cf}+|['’´`·‧])"

/** The ending of a short form in Finnish and Swedish, as in `EU:n`. */
const suffix = String.raw`(?:(?<=\p{Lu}):(?:\p{Ll}{1,5}|\p{Lu}{1,2})(?!\p{L}))?`

const word = new RegExp(
  String.raw`${form}|[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:${inner}\p{L}[\p{L}\p{N}\p{M}]*)*${suffix}`,
  "gu",
)

/**
 * How a word comes after a sentence's end: `sure` after a sign for it, `short` after a period that
 * belongs to a short form.
 */
type Opening = "line" | "sure" | "short" | undefined

export type Word = Piece & {
  opens: Opening
  /** Whether it comes after a colon or a dash. */
  resumes: boolean
  /** Whether an apostrophe stands before it, for letters left out. */
  cut: boolean
  /** Whether a sign ties it to another letter, as in `R&D`, `I/O` or `C++`. */
  tied: boolean
  /** Whether a hyphen comes before or behind it. */
  hyphen: { before: boolean; behind: boolean }
  /** A link or an address, which stays as it is. */
  fixed: boolean
}

const closing = String.raw`(?:["'”“’‘»«)\]}*_~]|\[[\p{L}\p{N}]{1,3}\])*`

const ending = new RegExp(
  String.raw`([^\s.!?…;]*(?:\.[^\s.!?…;]+)*)([.!?…]+|;)${closing}\s+[^\p{L}\p{N}]*$`,
  "u",
)

/** So much of a line is looked at before a word. A longer one isn't a short form. */
const reach = 60

/** What the start of a line can have before its first word, as in `1) first` or `- [ ] first`. */
const marker = /^[^\p{L}\p{N}]*(?:(?:\d{1,3}|\p{L})\)|\d{1,3}\.(?!\d))/u

const openingOf = (line: string, start: number, language: Language): Opening => {
  const [, before = "", signs] = ending.exec(line.slice(Math.max(0, start - reach), start)) ?? []
  if (signs === undefined) return undefined
  // The question mark of Greek looks like a semicolon.
  if (signs === ";") return /\p{Script=Greek}\p{M}*$/u.test(before) ? "sure" : undefined
  if (signs !== ".") return "sure"
  const own = before.replace(/^[^\p{L}\p{N}]+/u, "")
  return /^\p{L}$/u.test(own) ||
    /^\p{L}{1,2}(?:\.\p{L}{1,4})+$/u.test(own) ||
    isShortened(own, language)
    ? "short"
    : "sure"
}

export const isRest = ({ text, cut }: Word, language: Language): boolean =>
  language === "nl" && cut && remains.has(text.toLowerCase())

/** The words of a line. A link or an address counts as one. */
export const wordsIn = (line: string, language: Language): Word[] => {
  const words: Word[] = []
  const afterMarker = marker.exec(line)?.[0].length ?? 0
  let end = 0
  let isOpen = true
  const add = (text: string, start: number, fixed: boolean) => {
    const between = line.slice(end, start)
    end = start + text.length
    const before = line.charAt(start - 1)
    const behind = line.charAt(end)
    const found: Word = {
      text,
      start,
      // The number or letter of a list isn't a word.
      opens:
        isOpen && start >= afterMarker
          ? "line"
          : /\s/.test(between)
            ? openingOf(line, start, language)
            : undefined,
      resumes: /:\s|[–—]|\s-+\s/.test(between),
      cut: /(?<!\p{L})['’‘]$/u.test(line.slice(Math.max(0, start - 2), start)),
      tied:
        (/[&/+]/.test(before) && /\p{L}/u.test(line.charAt(start - 2))) ||
        (/[&/]/.test(behind) && /\p{L}/u.test(line.charAt(end + 1))) ||
        /[+#]/.test(behind),
      hyphen: {
        before: before === "-" && /[\p{L}\p{N}]/u.test(line.charAt(start - 2)),
        behind: behind === "-" && /\p{L}/u.test(line.charAt(end + 1)),
      },
      fixed,
    }
    words.push(found)
    if (start >= afterMarker && !isRest(found, language)) isOpen = false
  }
  const addAll = (from: number, to: number) => {
    for (const found of line.slice(from, to).matchAll(word))
      add(found[0], from + found.index, false)
  }
  let from = 0
  for (const { text, start } of fixedIn(line)) {
    addAll(from, start)
    add(text, start, true)
    from = start + text.length
  }
  addAll(from, line.length)
  return words
}

/** Whether a word has a capital that no rule explains, such as `NASA`, `iPhone` or `3D`. */
export const isSpecial = (text: string, language: Language): boolean =>
  !(language === "nl" && /^IJ\P{Lu}*$/u.test(text)) &&
  (/^\P{L}*\p{L}.*\p{Lu}/u.test(text) || /^\p{N}.*\p{Lu}/u.test(text))

/** How a line was typed. That decides what its capitals mean. */
export type Kind = "caps" | "headline" | "ordinary"

const countOf = (text: string, letters: RegExp): number => text.match(letters)?.length ?? 0

/** Caps Lock was on for nearly all of it. What has small letters for its own reason doesn't count. */
const isCaps = (words: readonly Word[]): boolean => {
  let large = 0
  let small = 0
  let without = 0
  for (const { text, fixed } of words) {
    if (fixed || /^\p{N}/u.test(text) || /\p{Ll}\p{Lu}/u.test(text)) continue
    large += countOf(text, /\p{Lu}/gu)
    small += countOf(text, /(?!ß)\p{Ll}/gu)
    without += countOf(text, /\p{Lo}/gu)
  }
  // Abbreviations are all that Chinese or Arabic lines have in capitals.
  return large > 1 && large >= 9 * small && large + small > 2 * without
}

/**
 * Each word has a capital, but for the short ones that English titles leave small. Fewer than three
 * words with one could as well be names, as in `Tom and Jerry`.
 */
const isHeadline = (words: readonly Word[], language: Language): boolean => {
  let large = 0
  for (const found of words) {
    const { text, fixed, hyphen } = found
    if (fixed || isForm(text) || !/^\p{L}/u.test(text) || isSpecial(text, language)) continue
    if (/^[\p{Lu}\p{Lt}]/u.test(text)) large += /^.\P{L}*$/u.test(text) ? 0 : 1
    else if (!hyphen.before && !(language === "en" && isSmall(text)) && !isRest(found, language))
      return false
  }
  return large > 2
}

export type Line = { text: string; words: Word[]; kind: Kind }

export const readLine = (text: string, language: Language): Line => {
  const words = wordsIn(text, language)
  const kind = isCaps(words) ? "caps" : isHeadline(words, language) ? "headline" : "ordinary"
  return { text, words, kind }
}

/**
 * Whether sentences start with capitals in the text. A small letter after a period then says that no
 * sentence starts there. The English `I` says nothing.
 */
export const hasStarts = (lines: readonly Line[], language: Language): boolean =>
  lines.some(
    ({ words, kind }) =>
      kind === "ordinary" &&
      words.some(
        ({ text, opens, fixed }) =>
          (opens === "line" || opens === "sure") &&
          !fixed &&
          /^[\p{Lu}\p{Lt}]/u.test(text) &&
          !isSpecial(text, language) &&
          !(language === "en" && /^I(?:\P{L}|$)/u.test(text)),
      ),
  )
