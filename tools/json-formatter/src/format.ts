/** What is wrong. The page has a sentence for each. */
export type Mistake =
  | "value"
  | "name"
  | "colon"
  | "comma"
  | "trailing"
  | "quotes"
  | "comment"
  | "invisible"
  | "word"
  | "number"
  | "open"
  | "control"
  | "escape"
  | "unclosed"
  | "extra"
  | "huge"

export type Fault = { mistake: Mistake; offset: number }

export type Outcome = { chunks: string[] } | { fault: Fault }

/** Browsers run out of memory not far above this. */
const largest = 250_000_000

/** Long strings are quicker to put together from pieces of a middle size. */
const chunk = 65_536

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

/** What people write instead of a string or a value, where one is due. */
const mistakeAt = (text: string, at: number, otherwise: Mistake): Mistake => {
  // JSON's own space is skipped before, so this is another one, as web pages have them.
  if (/[\s\p{Cf}]/u.test(text.charAt(at))) return "invisible"
  if (/['‘’“”„«»`]/.test(text.charAt(at))) return "quotes"
  return /^(?:\/[/*]|#)/.test(text.slice(at, at + 2)) ? "comment" : otherwise
}

/** Where a value other than an object or an array ends. */
const endOfValue = (text: string, at: number): number => {
  if (text.charCodeAt(at) === quote) return endOfString(text, at)
  const wordEnd = endOf(word, text, at)
  if (wordEnd > at) {
    if (/^(?:true|false|null)$/.test(text.slice(at, Math.min(wordEnd, at + 6)))) return wordEnd
    throw new Broken("word", at)
  }
  const written = endOf(numeric, text, at)
  if (written === at) throw new Broken(mistakeAt(text, at, "value"), at)
  if (endOf(number, text, at) !== written) {
    throw new Broken(text.startsWith("-Infinity", at) ? "word" : "number", at)
  }
  return written
}

/**
 * Lays JSON out with an indent, or without any space. It only copies what it finds, as `JSON.parse`
 * would round long numbers, drop names that appear twice, and move names that are numbers to the front.
 */
const rewrite = (text: string, indent: string | undefined): string[] => {
  const chunks: string[] = []
  const open: { offset: number; close: "}" | "]" }[] = []
  let made = ""
  let size = 0
  let at = 0

  const write = (piece: string) => {
    made += piece
    if (made.length < chunk) return
    chunks.push(made)
    size += made.length
    made = ""
    if (size > largest) throw new Broken("huge", 0)
  }
  const line = () => {
    if (indent !== undefined) write(`\n${indent.repeat(open.length)}`)
  }
  const skip = () => {
    // Mostly there is none, and a pattern takes a moment to say so.
    if (text.charCodeAt(at) > 32) return
    at = endOf(space, text, at)
  }
  const copyTo = (end: number) => {
    write(text.slice(at, end))
    at = end
    skip()
  }

  /** The name of an entry and its colon. */
  const copyName = () => {
    if (at === text.length) return
    if (text.charCodeAt(at) !== quote) throw new Broken(mistakeAt(text, at, "name"), at)
    copyTo(endOfString(text, at))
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
        line()
        copyTo(at + 1)
      } else {
        if (text[at] !== ",") throw new Broken(mistakeAt(text, at, "comma"), at)
        const comma = at
        copyTo(at + 1)
        if (text[at] === "}" || text[at] === "]") throw new Broken("trailing", comma)
        line()
        if (last.close === "}") copyName()
        return true
      }
    }
    return false
  }

  skip()
  for (let more = true; more;) {
    if (at === text.length) break
    const start = text[at]
    if (start === "{" || start === "[") {
      const close = start === "{" ? "}" : "]"
      const offset = at
      copyTo(at + 1)
      if (text[at] === close) {
        copyTo(at + 1)
        more = goOn()
      } else {
        open.push({ offset, close })
        line()
        if (close === "}") copyName()
      }
    } else {
      copyTo(endOfValue(text, at))
      more = goOn()
    }
  }

  const unclosed = open.at(-1)
  if (unclosed !== undefined) throw new Broken("unclosed", unclosed.offset)
  if (at < text.length) throw new Broken(mistakeAt(text, at, "extra"), at)
  if (made === "" && chunks.length === 0) throw new Broken("value", 0)
  chunks.push(made)
  return chunks
}

/** An `indent` of `undefined` takes out all space between entries. */
export const formatJson = (text: string, indent: string | undefined): Outcome => {
  try {
    return { chunks: rewrite(text, indent) }
  } catch (error) {
    if (error instanceof Broken) return { fault: error.fault }
    throw error
  }
}
