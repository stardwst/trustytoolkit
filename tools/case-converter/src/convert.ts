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

/** Those that make a name for code of each line, where no language counts. */
export const isForCode = (to: Case): boolean => to === "camel" || to === "snake" || to === "kebab"

/** The words that the APA's style leaves small, and the `n` of `Rock 'n' Roll`. */
export const smallWords =
  "a an the and as at but by for if in nor of off on or per so to up via yet 'n'".split(" ")

const small = new Set(smallWords.map((text) => text.replaceAll("'", "")))

/** After these, a period doesn't end a sentence. */
const shortened = new Set(["mr", "mrs", "ms", "dr", "prof", "st", "vs", "cf"])

/** Short forms that are small even where all the others are large, as in `U.S.` */
const smallForms = new Set(["e.g", "i.e", "a.m", "p.m"])

/** Dutch words that are only the rest of one, as in `'s avonds`. The next one gets the capital. */
const remains = new Set(["s", "t", "n", "k", "m", "r"])

const name = String.raw`[\p{L}\p{N}_-]+`

/**
 * What a capital could break: links, e-mail addresses, handles, paths, and names of sites and files.
 * Those without a scheme have a slash after a dot, or small letters behind it, as in `node.js`.
 */
const address = new RegExp(
  [
    String.raw`(?<!\S)\S*(?::\/\/|@)\S*`,
    String.raw`(?<!\S)[^\s\p{L}\p{N}]*(?:www\.|(?:~|\.\.?|\p{L}:)[/\\])\S+`,
    String.raw`(?<![\p{L}\p{N}_.-])${name}(?:\.${name})*\.\p{L}${name}\/\S*`,
    // Two letters at least before the dot, as short forms such as `p.ex.` have one.
    String.raw`(?<![\p{L}\p{N}_.-])(?=[\p{N}_-]*\p{L})(?=${name.replace("+", "{2}")})${name}(?:\.${name})*\.\p{Ll}[\p{Ll}\p{N}]+(?!['’]?[\p{L}\p{N}])`,
  ].join("|"),
  "gu",
)

const form = String.raw`(?<![\p{L}\p{N}.])\p{L}{1,2}(?:\.\p{L}{1,2})+(?![\p{L}\p{N}])`
const word = new RegExp(
  String.raw`${form}|[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’][\p{L}\p{M}]+)*`,
  "gu",
)

/** Signs after a link belong to the sentence around it. A pattern would take long for many of them. */
const withoutSigns = (text: string): string => {
  let end = text.length
  while (end > 0 && ".,;:!?…)]\"'”’»".includes(text.charAt(end - 1))) end -= 1
  return text.slice(0, end)
}

type Piece = { text: string; start: number }

const addressesIn = (line: string): Piece[] =>
  Array.from(line.matchAll(address), ({ 0: found, index }) => ({
    text: withoutSigns(found),
    start: index,
  }))

/**
 * The first few names of sites and files in a text that stay as they are. Nothing marks them for sure:
 * a sentence without a space after its period looks the same.
 */
export const guessedIn = ({ text, to }: Input): string[] => {
  const found = new Set<string>()
  if (isForCode(to)) return []
  for (const { 0: match } of text.matchAll(address)) {
    const own = withoutSigns(match)
    if (own.length < 60 && !/:\/\/|@|www\.|^[^\p{L}\p{N}]*(?:~|\.\.?|\p{L}:)[/\\]/u.test(own))
      found.add(own)
    if (found.size === 3) break
  }
  return [...found]
}

type Word = Piece & {
  /** Whether it starts a sentence. */
  opens: boolean
  /** Whether it comes after a colon or a dash. */
  resumes: boolean
  /** Whether an apostrophe stands before it, for letters left out. */
  cut: boolean
  /** A link or an address, which stays as it is. */
  fixed: boolean
}

const isForm = (text: string): boolean => text.includes(".")

const endsSentence = (between: string, before: Word): boolean => {
  const { text, fixed } = before
  // The question mark of Greek looks like a semicolon.
  const greek = /^;\s/.test(between) && /\p{Script=Greek}\p{M}*$/u.test(text)
  if (greek || /[!?…]["'”’»)\]]*\s/.test(between)) return true
  if (!/\.["'”’»)\]]*\s/.test(between)) return false
  const short = !fixed && (/^\p{L}$/u.test(text) || isForm(text))
  return !between.startsWith(".") || !(short || shortened.has(text.toLowerCase()))
}

/** The words of a line. A link or an address counts as one. */
const wordsIn = (line: string, language: Language): Word[] => {
  const words: Word[] = []
  let end = 0
  const add = (text: string, start: number, fixed: boolean) => {
    const between = line.slice(end, start)
    const before = words.at(-1)
    const cut = /(?<!\p{L})['’‘]$/u.test(line.slice(Math.max(0, start - 2), start))
    const passes = before?.opens === true && isRest(before, language)
    words.push({
      text,
      start,
      opens: before === undefined || passes || endsSentence(between, before),
      resumes: /:\s|[–—]|\s-+\s/.test(between),
      cut,
      fixed,
    })
    end = start + text.length
  }
  const addAll = (from: number, to: number) => {
    for (const found of line.slice(from, to).matchAll(word))
      add(found[0], from + found.index, false)
  }
  let from = 0
  for (const { text, start } of addressesIn(line)) {
    addAll(from, start)
    add(text, start, true)
    from = start + text.length
  }
  addAll(from, line.length)
  return words
}

const isRest = ({ text, cut }: Word, language: Language): boolean =>
  language === "nl" && cut && remains.has(text.toLowerCase())

/** Whether a word has a capital that no rule explains, such as `NASA`, `iPhone`, `Ph.D` or `3D`. */
const isSpecial = (text: string, language: Language): boolean =>
  !(language === "nl" && /^IJ\P{Lu}*$/u.test(text)) &&
  (/^\P{L}*\p{L}.*\p{Lu}/u.test(text) || /^\p{N}.*\p{Lu}/u.test(text))

/** Typed with Caps Lock. A single letter can be a capital for another reason. */
const isShouted = (line: string): boolean => !/\p{Ll}/u.test(line) && /\p{Lu}[^]*\p{Lu}/u.test(line)

/** Roman numerals from 2 to 39, but for those that are words or names too: Vi, Xi and kisses. */
const isNumeral = (text: string): boolean =>
  /^(?=..)x{0,3}(?:ix|iv|v?i{0,3})$/i.test(text) && !/^(?:vi|xi|x+)$/i.test(text)

type Options = {
  /** What becomes of a word in small letters. */
  to: (word: Word, small: string, isLast: boolean) => string
  /** Whether numerals in small letters get capitals. */
  numerals: boolean
}

const change = (line: string, language: Language, { to, numerals }: Options): string => {
  const shouted = isShouted(line)
  const words = wordsIn(line, language)

  const changed = (found: Word, isLast: boolean): string => {
    const { text, opens } = found
    const inSmall = lower(text, language)
    if (isForm(text)) {
      if (shouted && !smallForms.has(inSmall)) {
        return inSmall.replace(/[^.]+/g, (part) => capitalize(part, language))
      }
      const kept = shouted ? inSmall : text
      return opens && kept === inSmall ? capitalize(kept, language) : kept
    }
    if (!shouted && isSpecial(text, language)) return text
    if (isNumeral(text) && (numerals || !/\p{Ll}/u.test(text))) return text.toUpperCase()
    // A capital behind digits would be another word: `21st`, `1990s`.
    if (/^\p{N}/u.test(text) || isRest(found, language)) return inSmall
    return to(found, inSmall, isLast)
  }

  let made = ""
  let end = 0
  for (const [index, found] of words.entries()) {
    made += line.slice(end, found.start)
    made += found.fixed ? found.text : changed(found, index === words.length - 1)
    end = found.start + found.text.length
  }
  return made + line.slice(end)
}

const sentence = (line: string, language: Language): string =>
  change(line, language, {
    numerals: false,
    to: ({ opens }, text) =>
      opens || (language === "other" && /^i(?:['’](?:m|ve|ll|d))?$/.test(text))
        ? capitalize(text, language)
        : text,
  })

const title = (line: string, language: Language): string =>
  change(line, language, {
    numerals: true,
    to: ({ opens, resumes, cut }, text, isLast) => {
      const isSmall = small.has(text) && (text !== "n" || cut)
      return language === "other" && isSmall && !opens && !resumes && !isLast
        ? text
        : capitalize(text, language)
    },
  })

const each = (line: string, language: Language): string =>
  change(line, language, { numerals: true, to: (_, text) => capitalize(text, language) })

/** Changes all but the links and addresses. */
const around = (line: string, to: (text: string) => string): string => {
  let made = ""
  let end = 0
  for (const { text, start } of addressesIn(line)) {
    made += to(line.slice(end, start)) + text
    end = start + text.length
  }
  return made + to(line.slice(end))
}

const alternating = (line: string, language: Language): string =>
  around(line, (text) =>
    text.replace(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’][\p{L}\p{M}]+)*/gu, (found) =>
      alternate(lower(found, language), language),
    ),
  )

/** The parts of a name for code, in small letters. */
const partsOf = (line: string): string[] =>
  line
    .replace(/['’]/g, "")
    .replace(/(?<=[\p{Ll}\p{N}])(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll})/gu, " ")
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .filter((part) => part !== "")
    .map((part) => lower(part, "other"))

const byLine: Record<Case, (line: string, language: Language) => string> = {
  upper: (line, language) => around(line, (text) => upper(text, language)),
  lower: (line, language) => around(line, (text) => lower(text, language)),
  sentence,
  title,
  each,
  alternating,
  camel: (line) =>
    partsOf(line)
      .map((part, index) => (index === 0 ? part : capitalize(part, "other")))
      .join(""),
  snake: (line) => partsOf(line).join("_"),
  kebab: (line) => partsOf(line).join("-"),
}

export type Input = { text: string; to: Case; language: Language }

export const convert = ({ text, to, language }: Input): string =>
  text.replace(/[^\r\n]+/g, (line) => byLine[to](line, language))
