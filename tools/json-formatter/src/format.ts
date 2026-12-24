import { invisible, lookalikes } from "./characters.ts"
import { remember, type Names } from "./names.ts"

/** What is wrong. The page has a sentence for each. */
export type Mistake =
  | "value"
  | "start"
  | "name"
  | "bare"
  | "colon"
  | "comma"
  | "trailing"
  | "quotes"
  | "escaped"
  | "lookalike"
  | "comment"
  | "invisible"
  | "word"
  | "other"
  | "markup"
  | "number"
  | "thousands"
  | "open"
  | "control"
  | "escape"
  | "unclosed"
  | "extra"

export type Fault = { mistake: Mistake; offset: number }

type Part = { start: number; end: number }

export type Outcome =
  | {
      chunks: string[]
      /** The first name that is in its object already, with its quotes. */
      repeated: Part | undefined
    }
  | { fault: Fault }
  /** There is nothing wrong with it, but the result would be too large. */
  | { huge: true }

/** Browsers run out of memory not far above this. */
export const largest = 250_000_000

/** Long strings are quicker to put together from pieces of a middle size. */
const chunk = 65_536

/** After how much text to look whether the work is still needed. It takes about a tenth of a second. */
const stretch = 2_000_000

const space = /[ \t\n\r]*/y
const number = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y
/** What people mean as one number, to tell `01` or `1.` from a number with something behind it. */
const numeric = /[-+.\d][-+.\w]*/y
const word = /[\p{L}_$][\p{L}\p{N}_$]*/uy
const escape = /\\(?:["\\/bfnrt]|u[\da-fA-F]{4})/y

const endOf = (pattern: RegExp, text: string, from: number): number => {
  pattern.lastIndex = from
  return pattern.test(text) ? pattern.lastIndex : from
}

class Broken extends Error {
  readonly fault: Fault

  constructor(mistake: Mistake, offset: number) {
    super(mistake)
    this.fault = { mistake, offset }
  }
}

const quote = 34
const backslash = 92

/** Where the string that starts here ends. */
const endOfString = (text: string, start: number): number => {
  for (let at = start + 1; at < text.length; at += 1) {
    const code = text.charCodeAt(at)
    if (code === quote) return at + 1
    if (code === backslash) {
      const end = endOf(escape, text, at)
      if (end === at) throw new Broken("escape", at)
      at = end - 1
    } else if (code === 10 || code === 13) {
      throw new Broken("open", start)
    } else if (code < 32) {
      throw new Broken("control", at)
    }
  }
  throw new Broken("open", start)
}

/** What people write instead of what is due. */
const mistakeAt = (text: string, at: number, otherwise: Mistake): Mistake => {
  const character = text.charAt(at)
  if (character in lookalikes) return "lookalike"
  // JSON's own space is skipped before, so this is another one, as web pages have them.
  if (invisible.test(character)) return "invisible"
  if (/['‘’“”„«»`\uFF02]/.test(character)) return "quotes"
  if (text.startsWith('\\"', at)) return "escaped"
  return /^(?:\/[/*]|#)/.test(text.slice(at, at + 2)) ? "comment" : otherwise
}

/** Whether a number is cut by a comma here, as in `1,000`. */
const isThousands = (text: string, at: number): boolean =>
  /\d,$/.test(text.slice(Math.max(0, at - 2), at)) && /^\d{3}(?!\d)/.test(text.slice(at, at + 4))

const mistakenName = (text: string, at: number): Mistake => {
  if (isThousands(text, at)) return "thousands"
  return mistakeAt(text, at, /[\p{L}\p{N}_$-]/u.test(text.charAt(at)) ? "bare" : "name")
}

/** Words that other languages have for a value. */
const foreign = /^(?:true|false|null|none|nil|nan|infinity|undefined)$/i

const mistakenValue = (text: string, at: number, isFirst: boolean): Mistake => {
  if (isFirst && /^<[!?/\p{L}]/u.test(text.slice(at, at + 3))) return "markup"
  return mistakeAt(text, at, /[,:\]}]/.test(text.charAt(at)) ? "value" : "start")
}

/** Where a value other than an object or an array ends. */
const endOfValue = (text: string, at: number, isFirst: boolean): number => {
  if (text.charCodeAt(at) === quote) return endOfString(text, at)
  const wordEnd = endOf(word, text, at)
  if (wordEnd > at) {
    const known = text.slice(at, Math.min(wordEnd, at + 10))
    if (/^(?:true|false|null)$/.test(known)) return wordEnd
    // Something else altogether, such as a line of code.
    throw new Broken(isFirst && !foreign.test(known) ? "other" : "word", at)
  }
  const written = endOf(numeric, text, at)
  if (written === at) throw new Broken(mistakenValue(text, at, isFirst), at)
  if (endOf(number, text, at) !== written) {
    if (text.startsWith("-Infinity", at)) throw new Broken("word", at)
    if (isThousands(text, at)) throw new Broken("thousands", at)
    const hasDigit = /\d/.test(text.slice(at, Math.min(written, at + 9)))
    throw new Broken(isFirst && !hasDigit ? "other" : "number", at)
  }
  return written
}

/** Half of a character, which no file in UTF-8 can hold. */
const half = /\p{Surrogate}/gu

const escapeHalf = (code: string): string => `\\u${code.charCodeAt(0).toString(16)}`

type Open = { offset: number; close: "}" | "]"; names?: Names }

/**
 * Lays JSON out with an indent, or without any space. It only copies what it finds, as `JSON.parse`
 * would round long numbers, drop names that appear twice, and move names that are numbers to the front.
 * Only half characters are written as an escape, which means the same.
 *
 * It stops now and then, so that whoever runs it can look for something else to do.
 */
// oxlint-disable-next-line func-style -- Only this form can stop.
function* rewrite(text: string, indent: string | undefined): Generator<void, Outcome> {
  const chunks: string[] = []
  const open: Open[] = []
  const memory = remember()
  const hasHalves = text.search(half) !== -1
  let repeated: Part | undefined
  let huge = false
  let made = ""
  let size = 0
  let at = 0

  const write = (piece: string) => {
    // It is still read to its end, as people have to hear first if it is broken.
    if (huge) return
    made += piece
    if (made.length < chunk) return
    chunks.push(made)
    size += made.length
    made = ""
    if (size <= largest) return
    huge = true
    chunks.length = 0
  }
  const line = () => {
    if (indent !== undefined && !huge) write(`\n${indent.repeat(open.length)}`)
  }
  const skip = () => {
    // Mostly there is none, and a pattern takes a moment to say so.
    if (text.charCodeAt(at) > 32) return
    at = endOf(space, text, at)
  }
  const copyTo = (end: number) => {
    const piece = text.slice(at, end)
    write(hasHalves ? piece.replace(half, escapeHalf) : piece)
    at = end
    skip()
  }

  /** Only the first one that is there twice is of interest. */
  const checkName = (object: Open, end: number) => {
    if (repeated !== undefined) return
    const { names, known } = memory.add(object.names, text.slice(at, end))
    object.names = names
    if (known) repeated = { start: at, end }
  }

  /** The name of an entry and its colon. */
  const copyName = (object: Open) => {
    if (at === text.length) return
    if (text.charCodeAt(at) !== quote) throw new Broken(mistakenName(text, at), at)
    const end = endOfString(text, at)
    checkName(object, end)
    copyTo(end)
    if (at === text.length) return
    if (text[at] !== ":") throw new Broken(mistakeAt(text, at, "colon"), at)
    write(indent === undefined ? ":" : ": ")
    at += 1
    skip()
  }

  /** Goes to where the next value starts. Says whether there is one. */
  const goOn = (): boolean => {
    for (let last = open.at(-1); last !== undefined; last = open.at(-1)) {
      if (at === text.length) return false
      if (text[at] === last.close) {
        open.pop()
        memory.drop(last.names)
        line()
        copyTo(at + 1)
      } else {
        if (text[at] !== ",") throw new Broken(mistakeAt(text, at, "comma"), at)
        const comma = at
        copyTo(at + 1)
        if (text[at] === "}" || text[at] === "]") throw new Broken("trailing", comma)
        line()
        if (last.close === "}") copyName(last)
        return true
      }
    }
    return false
  }

  skip()
  const first = at
  let due = stretch
  for (let more = true; more;) {
    if (at === text.length) break
    if (at > due) {
      due = at + stretch
      yield
    }
    const start = text[at]
    if (start === "{" || start === "[") {
      const close = start === "{" ? "}" : "]"
      const offset = at
      copyTo(at + 1)
      if (text[at] === close) {
        copyTo(at + 1)
        more = goOn()
      } else {
        const entry: Open = { offset, close }
        open.push(entry)
        line()
        if (close === "}") copyName(entry)
      }
    } else {
      copyTo(endOfValue(text, at, at === first))
      more = goOn()
    }
  }

  const unclosed = open.at(-1)
  if (unclosed !== undefined) throw new Broken("unclosed", unclosed.offset)
  if (at < text.length) throw new Broken(mistakeAt(text, at, "extra"), at)
  if (first === text.length) throw new Broken("value", 0)
  if (huge) return { huge }
  chunks.push(made)
  return { chunks, repeated }
}

/** An `indent` of `undefined` takes out all space between entries. Its work goes on with each `next`. */
// oxlint-disable-next-line func-style -- Only this form can stop.
export function* formatting(text: string, indent: string | undefined): Generator<void, Outcome> {
  try {
    return yield* rewrite(text, indent)
  } catch (error) {
    if (error instanceof Broken) return { fault: error.fault }
    throw error
  }
}

export const formatJson = (text: string, indent: string | undefined): Outcome => {
  const work = formatting(text, indent)
  let step = work.next()
  while (step.done !== true) step = work.next()
  return step.value
}
