/** Where something is in a text, with what is around it. */
export type Place = {
  line: number
  column: number
  before: string
  /** What is there. Empty where the text or the line ends. */
  mark: string
  after: string
}

const breaks = /\r\n|\r|\n/g

const around = { before: 30, mark: 60, after: 20 }

/** Without the halves of characters that a cut left at the ends. */
const whole = (text: string): string => text.replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g, "")

/** How many characters a part has. It counts and makes no list, as a line can have all of 100 MB. */
const countIn = (text: string, start: number, end: number): number => {
  let count = 0
  for (let at = start; at < end; at += 1) {
    if ((text.codePointAt(at) ?? 0) > 0xffff) at += 1
    count += 1
  }
  return count
}

/** Without a length, the place is one character. */
export const placeOf = (text: string, offset: number, length?: number): Place => {
  let line = 1
  let start = 0
  for (const { 0: end, index } of text.matchAll(breaks)) {
    if (index + end.length > offset) break
    line += 1
    start = index + end.length
  }
  const [character = ""] = /^[^\r\n]/u.exec(text.slice(offset, offset + 2)) ?? []
  const mark =
    length === undefined
      ? character
      : whole(text.slice(offset, offset + Math.min(length, around.mark)))
  const from = Math.max(start, offset - around.before)
  const next = offset + (length ?? mark.length)
  const [rest = ""] = /^[^\r\n]*/.exec(text.slice(next, next + around.after)) ?? []
  const goesOn = !/^(?:[\r\n]|$)/.test(text.slice(next + rest.length, next + rest.length + 1))
  return {
    line,
    column: countIn(text, start, offset) + 1,
    before: (from > start ? "…" : "") + whole(text.slice(from, offset)),
    mark: length !== undefined && length > around.mark ? `${mark}…` : mark,
    after: whole(rest) + (goesOn ? "…" : ""),
  }
}
