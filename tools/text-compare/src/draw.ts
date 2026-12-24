import { changesIn } from "./changes.ts"
import { blocksOf } from "./hunks.ts"
import { isBlank } from "./ignore.ts"
import { contentOf, endOf } from "./lines.ts"
import { codeOf, hintOf, lookOf, type Hint } from "./looks.ts"
import { kinds, none, type Row } from "./rows.ts"
import { finish } from "./work.ts"

export type Part = {
  text: string
  /** It differs from the other line. */
  isChanged?: true
  /** The text stands for a character that can't be seen, or that would move what is around it. */
  isSign?: true
  /** Characters that were left out here. */
  left?: number
}

export type Line = {
  number: number
  parts: Part[]
  /** How the line ends, where that differs from the other one or there is no line break. */
  end?: "crlf" | "lf" | "none"
}

/** What a row shows. */
export type Drawn = {
  first?: Line
  second?: Line
  /** What differs, where that is hard to see. */
  hints: Hint[]
  /** There are more hints than these. */
  hasMore: boolean
}

/** A place where two lines differ. */
type Piece = { first: string; second: string; isSame: boolean }

/** Longer lines are only marked as a whole between what they have in common at both ends. */
const longest = 20_000

const words = new Intl.Segmenter(undefined, { granularity: "word" })
const letters = new Intl.Segmenter(undefined, { granularity: "grapheme" })

const cut = (text: string, by: Intl.Segmenter): string[] =>
  Array.from(by.segment(text), ({ segment }) => segment)

/** Whether a place is between two characters, and not inside of one. */
const isGap = (text: string, at: number): boolean =>
  !/[\uDC00-\uDFFF]/.test(text[at] ?? "") && !/^\p{M}/u.test(text.slice(at, at + 2))

/** Splits off what two lines have in common at both ends. */
const middleOf = (first: string, second: string) => {
  const most = Math.min(first.length, second.length)
  let start = 0
  while (start < most && first.charCodeAt(start) === second.charCodeAt(start)) start += 1
  while (start > 0 && !(isGap(first, start) && isGap(second, start))) start -= 1
  let end = 0
  let [before, after] = [first.length, second.length]
  while (end < most - start && first.charCodeAt(before - 1) === second.charCodeAt(after - 1)) {
    end += 1
    before -= 1
    after -= 1
  }
  while (end > 0 && !(isGap(first, before) && isGap(second, after))) {
    end -= 1
    before += 1
    after += 1
  }
  return {
    head: first.slice(0, start),
    first: first.slice(start, before),
    second: second.slice(start, after),
    tail: first.slice(before),
  }
}

/** Whether two lines are hard to tell apart. Only what differs matters, and only if it is short. */
const looksSame = (first: string, second: string): boolean => {
  const middle = middleOf(first, second)
  return (
    Math.max(middle.first.length, middle.second.length) <= longest &&
    lookOf(middle.first) === lookOf(middle.second)
  )
}

const same = (text: string): Piece => ({ first: text, second: text, isSame: true })

/** Marks only some letters where the rest of a word is the same, and the word as a whole otherwise. */
const narrow = (first: string, second: string): Piece[] => {
  if (first === "" || second === "") return [{ first, second, isSame: false }]
  const [before, after] = [cut(first, letters), cut(second, letters)]
  const most = Math.min(before.length, after.length)
  let start = 0
  while (start < most && before[start] === after[start]) start += 1
  let end = 0
  while (end < most - start && before.at(-1 - end) === after.at(-1 - end)) end += 1
  if (2 * (start + end) < most && lookOf(first) !== lookOf(second)) {
    return [{ first, second, isSame: false }]
  }
  const middle = (all: string[]) => all.slice(start, all.length - end).join("")
  return [
    same(before.slice(0, start).join("")),
    { first: middle(before), second: middle(after), isSame: false },
    same(before.slice(before.length - end).join("")),
  ]
}

const piecesOf = (first: string, second: string): Piece[] => {
  const { head, tail, ...middle } = middleOf(first, second)
  if (Math.max(middle.first.length, middle.second.length) > longest) {
    return [same(head), { ...middle, isSame: false }, same(tail)]
  }
  // The words around take part too, so that a word isn't cut where only its end changed.
  const lead = head.length > longest ? head.slice(0, -longest) : ""
  const rest = tail.length > longest ? tail.slice(longest) : ""
  const [before, after] = [first, second].map((line) =>
    cut(line.slice(lead.length, line.length - rest.length), words),
  )
  if (before === undefined || after === undefined) return []
  const pieces: Piece[] = [same(lead)]
  let at = 0
  for (const { from, to, start, end } of blocksOf(finish(changesIn(before, after)))) {
    pieces.push(
      same(before.slice(at, from).join("")),
      ...narrow(before.slice(from, to).join(""), after.slice(start, end).join("")),
    )
    at = to
  }
  pieces.push(same(before.slice(at).join("")), same(rest))
  return pieces
}

/** These would move the text around them, or end the line. A tab only takes up space. */
const moving = /[\p{Cc}\p{Bidi_Control}\u2028\u2029]/u

/** Everything else that nobody sees. */
const unseen = /[\p{White_Space}\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}]/u

const signs: Record<string, string> = { " ": "\u2423", "\t": "\u2192\t" }

/** Puts signs in place of characters that can't be seen. */
const reveal = (
  text: string,
  isChanged: boolean,
  isHidden: (character: string) => boolean,
): Part[] => {
  const parts: Part[] = []
  for (const character of text) {
    const isSign = isHidden(character)
    const shown = isSign ? (signs[character] ?? codeOf(character)) : character
    const last = parts.at(-1)
    const joins = last && (last.isSign ?? false) === isSign && (!isSign || character in signs)
    if (joins) last.text += shown
    else parts.push({ text: shown, ...(isSign && { isSign }), ...(isChanged && { isChanged }) })
  }
  return parts
}

const isMoving = (character: string): boolean => character !== "\t" && moving.test(character)

const isUnseen = (character: string): boolean => unseen.test(character)

/** How much is drawn of a long part, at each end. */
const room = { same: 300, changed: 2000 }

const skip = (left: number): Part => ({ text: "", left })

const startOf = (text: string, length: number): string => {
  let end = length
  while (end > 0 && !isGap(text, end)) end -= 1
  return text.slice(0, end)
}

const endingOf = (text: string, length: number): string => {
  let start = text.length - length
  while (start < text.length && !isGap(text, start)) start += 1
  return text.slice(start)
}

/** The start and the end of a line need only what is next to a change. */
const shorten = (
  text: string,
  most: number,
  isFirst: boolean,
  isLast: boolean,
): (string | Part)[] => {
  if (text.length <= 2 * most) return [text]
  const start = isFirst ? "" : startOf(text, most)
  const end = isLast ? "" : endingOf(text, most)
  return [start, skip(text.length - start.length - end.length), end]
}

/** A line can hold this many changes. The rest is left out. */
const mostParts = 1000

const partsOf = (
  pieces: readonly { text: string; isSame: boolean; isAlike: boolean }[],
): Part[] => {
  const shown = pieces.filter(({ text }) => text !== "")
  const parts = shown.flatMap(({ text, isSame, isAlike }, index) => {
    const isHidden = !isSame && (isAlike || isBlank(text)) ? isUnseen : isMoving
    const [isFirst, isLast] = [index === 0, index === shown.length - 1]
    const isBetween = isSame && !(isFirst && isLast)
    const most = isBetween ? room.same : room.changed
    return shorten(text, most, isBetween && isFirst, isBetween && isLast).flatMap((some) =>
      typeof some === "string" ? reveal(some, !isSame, isHidden) : [some],
    )
  })
  if (parts.length <= mostParts) return parts
  const left = parts
    .slice(mostParts)
    .reduce((sum, { text, left: count = 0 }) => sum + text.length + count, 0)
  return [...parts.slice(0, mostParts), skip(left)]
}

const ends = { "\r\n": "crlf", "\n": "lf", "": "none" } as const

const lineOf = (line: string, index: number, parts: Part[], isEndShown: boolean): Line => ({
  number: index + 1,
  parts,
  ...(isEndShown && { end: ends[endOf(line)] }),
})

/** A line without anything to compare it with. */
const alone = (line: string, index: number, isDifferent: boolean): Line => {
  const text = contentOf(line)
  const parts = partsOf([{ text, isSame: !isDifferent || !isBlank(text), isAlike: false }])
  return lineOf(line, index, parts, isDifferent && endOf(line) === "")
}

/** More than this would be a text of its own. */
const mostHints = 3

const hintsOf = (first: string, second: string, pieces: readonly Piece[]): Hint[] => {
  const hints = pieces
    .filter((piece) => !piece.isSame && looksSame(piece.first, piece.second))
    .map((piece) => hintOf(piece.first, piece.second))
  if (hints.length === 0 && first !== second && looksSame(first, second)) {
    const middle = middleOf(first, second)
    hints.push(hintOf(middle.first, middle.second))
  }
  return [...new Map(hints.map((hint) => [JSON.stringify(hint), hint])).values()]
}

const edited = (before: string, after: string, { first, second }: Row): Drawn => {
  const [one, other] = [contentOf(before), contentOf(after)]
  const pieces = piecesOf(one, other)
  const isAlike = looksSame(one, other)
  const side = (name: "first" | "second") =>
    partsOf(
      pieces.map((piece) => ({
        text: piece[name],
        isSame: piece.isSame,
        isAlike: isAlike || looksSame(piece.first, piece.second),
      })),
    )
  const isEndShown = endOf(before) !== endOf(after)
  const hints = hintsOf(one, other, pieces)
  return {
    first: lineOf(before, first, side("first"), isEndShown),
    second: lineOf(after, second, side("second"), isEndShown),
    hints: hints.slice(0, mostHints),
    hasMore: hints.length > mostHints,
  }
}

/** Prepares a row for the page. */
export const draw = (first: readonly string[], second: readonly string[], row: Row): Drawn => {
  const [before, after] = [first[row.first], second[row.second]]
  if (row.kind === kinds.edited && before !== undefined && after !== undefined) {
    return edited(before, after, row)
  }
  const isDifferent = row.kind === kinds.replaced
  return {
    ...(row.first !== none && { first: alone(before ?? "", row.first, isDifferent) }),
    ...(row.second !== none && { second: alone(after ?? "", row.second, isDifferent) }),
    hints: [],
    hasMore: false,
  }
}
