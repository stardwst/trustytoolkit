import type { Matrix } from "./placement.ts"

/** A piece of text as pdf.js finds it. A PDF often splits a line into several. */
export type Piece = { text: string; transform: Matrix; width: number }

/** A line of text on a page, in points from the top left of the page as people see it. */
export type Line = {
  text: string
  left: number
  right: number
  baseline: number
  size: number
  /** Where a blank to write on starts, such as in "Name: ______". */
  blank?: number
}

type Placed = Omit<Line, "blank">

const rule = /[_.…‥‗]{3,}/

const place = ({ text, transform, width }: Piece, view: Matrix): Placed | undefined => {
  const [a, b, c, d, e, f] = view
  const [ta, tb, tc, td, te, tf] = transform
  const across = a * ta + c * tb
  const down = b * ta + d * tb
  // Text that runs up the page's side isn't something to sign by.
  if (across <= 0 || Math.abs(down) > across * 0.05) return undefined
  const scale = Math.hypot(a, b)
  const left = a * te + c * tf + e
  return {
    text,
    left,
    right: left + width * scale,
    baseline: b * te + d * tf + f,
    size: Math.hypot(a * tc + c * td, b * tc + d * td),
  }
}

/** Joins two pieces of a line, with a space if there is one between them on the page. */
const join = (line: Placed, next: Placed): Placed => {
  const apart = next.left - line.right > line.size * 0.15
  const spaced = apart && !line.text.endsWith(" ") && !next.text.startsWith(" ")
  return {
    ...line,
    text: `${line.text}${spaced ? " " : ""}${next.text}`,
    right: Math.max(line.right, next.right),
    size: Math.max(line.size, next.size),
  }
}

const continues = (line: Placed, next: Placed): boolean =>
  Math.abs(line.baseline - next.baseline) < Math.max(line.size, next.size) * 0.4 &&
  next.left >= line.left &&
  // Columns, and two places to sign side by side, stay apart.
  next.left - line.right < Math.max(line.size, next.size) * 2.5

const withBlank = (line: Placed): Line => {
  const text = line.text.trim().replace(/\s+/g, " ")
  const start = text.search(rule)
  if (start === -1) return { ...line, text }
  // Letters differ in width, but this is close enough to start writing.
  return { ...line, text, blank: line.left + ((line.right - line.left) * start) / text.length }
}

/** Puts the text of a page together into lines, in the order in which the PDF has them. */
export const linesOf = (pieces: readonly Piece[], view: Matrix): Line[] => {
  const lines: Placed[] = []
  const placed = pieces
    .filter(({ text }) => text.trim() !== "")
    .flatMap((piece) => place(piece, view) ?? [])
  for (const next of placed) {
    const last = lines.at(-1)
    if (last !== undefined && continues(last, next)) lines[lines.length - 1] = join(last, next)
    else lines.push(next)
  }
  return lines.map(withBlank)
}

/** A line's text without the row of underscores, which a screen reader would spell out. */
export const nameOf = ({ text }: Line): string =>
  text.replace(new RegExp(rule, "g"), " ").replace(/\s+/g, " ").trim()
