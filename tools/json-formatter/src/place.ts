/** Where something is in a text, with what is around it. */
export type Place = {
  line: number
  column: number
  before: string
  /** The character itself. Empty where the text or the line ends. */
  mark: string
  after: string
}

const breaks = /\r\n|\r|\n/g

const around = { before: 30, after: 20 }

/** Without the halves of characters that a cut left at the ends. */
const whole = (text: string): string => text.replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g, "")

export const placeOf = (text: string, offset: number): Place => {
  let line = 1
  let start = 0
  for (const { 0: end, index } of text.matchAll(breaks)) {
    if (index + end.length > offset) break
    line += 1
    start = index + end.length
  }
  const [mark = ""] = /^[^\r\n]/u.exec(text.slice(offset, offset + 2)) ?? []
  const from = Math.max(start, offset - around.before)
  const next = offset + mark.length
  const [rest = ""] = /^[^\r\n]*/.exec(text.slice(next, next + around.after)) ?? []
  const goesOn = !/^(?:[\r\n]|$)/.test(text.slice(next + rest.length, next + rest.length + 1))
  return {
    line,
    column: Array.from(text.slice(start, offset)).length + 1,
    before: (from > start ? "…" : "") + whole(text.slice(from, offset)),
    mark,
    after: whole(rest) + (goesOn ? "…" : ""),
  }
}
