import { gapAfter, gapBefore } from "./chunks.ts"
import { contentOf, endOf } from "./lines.ts"
import { codeOf, hintOf, isUnseen, namesIn, spotsIn, type Hint, type Spot } from "./looks.ts"
import { differing, looksSame, piecesOf, type Piece } from "./pieces.ts"
import { kinds, none, type Row } from "./rows.ts"
import type { Work } from "./work.ts"

export type Part = {
  text: string
  /** It differs from the other line. */
  isChanged?: true
  /** The text stands for a character that can't be seen, or that would move what is around it. */
  isSign?: true
  /** Characters that were left out here. With `isChanged`, they differ from the other line. */
  left?: number
  /** The changes in what was left out at the end, where a line has too many. */
  changes?: number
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

/** These would move the text around them, or end the line. A tab only takes up space. */
const moving = /[\p{Cc}\p{Bidi_Control}\u2028\u2029]/u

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
    const isAfterSign = /[\u2423\t]$/.test(last?.text ?? "")
    const joins =
      last && (last.isSign ?? false) === isSign && (!isSign || (character in signs && isAfterSign))
    if (joins) last.text += shown
    else parts.push({ text: shown, ...(isSign && { isSign }), ...(isChanged && { isChanged }) })
  }
  return parts
}

const isMoving = (character: string): boolean => character !== "\t" && moving.test(character)

/** How much is drawn of a long part, at each end. With many changes in a line, less is enough. */
const room = { same: 300, between: 60, changed: 2000 }

/** From so many changes in a line on, there is less between them. */
const many = 20

/** The start and the end of a line need only what is next to a change. */
const shorten = (
  text: string,
  most: number,
  { isFirst, isLast, isChanged }: { isFirst: boolean; isLast: boolean; isChanged: boolean },
): (string | Part)[] => {
  if (text.length <= 2 * most) return [text]
  const start = isFirst ? "" : text.slice(0, gapBefore(text, most))
  const end = isLast ? "" : text.slice(gapAfter(text, text.length - most))
  const left = text.length - start.length - end.length
  return [start, { text: "", left, ...(isChanged && { isChanged }) }, end]
}

/** One line's side of a piece, and the characters in it that nobody would see. */
type Stretch = { text: string; isSame: boolean; hidden: (character: string) => boolean }

const partsOf = (
  { text, isSame, hidden }: Stretch,
  { isFirst, isLast, most }: { isFirst: boolean; isLast: boolean; most: number },
): Part[] =>
  text === ""
    ? []
    : shorten(text, most, { isFirst, isLast, isChanged: !isSame }).flatMap((some) =>
        typeof some === "string" ? reveal(some, !isSame, hidden) : [some],
      )

/** So much of a line is drawn. The page says how many more changes there are. */
const most = { changes: 500, parts: 2000 }

const ends = { "\r\n": "crlf", "\n": "lf", "": "none" } as const

const lineOf = (line: string, index: number, parts: Part[], isEndShown: boolean): Line => ({
  number: index + 1,
  parts,
  ...(isEndShown && { end: ends[endOf(line)] }),
})

/** Nobody could find a sign in more than that. */
const oddIn = (first: string, second: string): Spot[] =>
  Math.max(first.length, second.length) <= room.changed ? spotsIn(first, second) : []

/** Which characters of a change need a sign: all unseen ones if there is nothing else. */
const hiddenIn = (text: string, spots: readonly Spot[]) => {
  const odd = new Set(spots.flatMap(({ first, second }) => [...first, ...second]))
  const isEmpty = isUnseen(text)
  return (character: string): boolean =>
    isMoving(character) || (isUnseen(character) && (isEmpty || odd.has(character)))
}

/** A line without anything to compare it with. */
const alone = (line: string, index: number, isDifferent: boolean): Line => {
  const text = contentOf(line)
  const isSame = !isDifferent
  const hidden = isDifferent ? hiddenIn(text, oddIn(text, "")) : isMoving
  const place = { isFirst: false, isLast: false, most: room.changed }
  return lineOf(
    line,
    index,
    partsOf({ text, isSame, hidden }, place),
    isDifferent && endOf(line) === "",
  )
}

/** More than this would be a text of its own. */
const mostHints = 3

/** What is hard to see in a piece, and which characters need a sign for that. */
const noticesOf = (
  { first, second }: Piece,
  isAlike: boolean,
): { hints: Hint[]; hidden: Record<"first" | "second", (character: string) => boolean> } => {
  const looksAlike = looksSame(first, second)
  if (isAlike || looksAlike) {
    const hints = looksAlike ? [hintOf(first, second)] : []
    return { hints, hidden: { first: isUnseen, second: isUnseen } }
  }
  const spots = oddIn(first, second)
  return {
    hints: spots.map(namesIn),
    hidden: { first: hiddenIn(first, spots), second: hiddenIn(second, spots) },
  }
}

const lengthOf = (pieces: readonly Piece[], side: "first" | "second"): number =>
  pieces.reduce((sum, piece) => sum + piece[side].length, 0)

const edited = function* (before: string, after: string, { first, second }: Row): Work<Drawn> {
  const [one, other] = [contentOf(before), contentOf(after)]
  const pieces = yield* piecesOf(one, other)
  const isAlike = looksSame(one, other)
  const total = pieces.reduce((count, { isSame }) => count + (isSame ? 0 : 1), 0)
  const [left, right]: [Part[], Part[]] = [[], []]
  const hints = new Map<string, Hint>()

  let [changes, index] = [0, 0]
  for (; index < pieces.length; index += 1) {
    const piece = pieces[index]
    if (piece === undefined) break
    const isFull = changes === most.changes || Math.max(left.length, right.length) > most.parts
    if (isFull && !piece.isSame) break
    const place = {
      isFirst: piece.isSame && index === 0 && pieces.length > 1,
      isLast: piece.isSame && index === pieces.length - 1 && pieces.length > 1,
      most: !piece.isSame ? room.changed : total > many ? room.between : room.same,
    }
    const { isSame } = piece
    const notices = isSame ? undefined : noticesOf(piece, isAlike)
    const side = (name: "first" | "second") =>
      partsOf({ text: piece[name], isSame, hidden: notices?.hidden[name] ?? isMoving }, place)
    for (const part of side("first")) left.push(part)
    for (const part of side("second")) right.push(part)
    for (const hint of notices?.hints ?? []) {
      if (hints.size <= mostHints) hints.set(JSON.stringify(hint), hint)
    }
    if (!isSame) changes += 1
    if (index % 64 === 63) yield
  }

  if (changes < total) {
    const rest = pieces.slice(index)
    left.push({ text: "", left: lengthOf(rest, "first"), changes: total - changes })
    right.push({ text: "", left: lengthOf(rest, "second"), changes: total - changes })
  }
  // The parts can look different on their own, though the lines as a whole don't.
  if (hints.size === 0 && isAlike && one !== other) {
    const hint = hintOf(...differing(one, other))
    hints.set("", hint)
  }
  const isEndShown = endOf(before) !== endOf(after)
  return {
    first: lineOf(before, first, left, isEndShown),
    second: lineOf(after, second, right, isEndShown),
    hints: [...hints.values()].slice(0, mostHints),
    hasMore: hints.size > mostHints,
  }
}

/** Prepares a row for the page. */
export const draw = function* (
  first: readonly string[],
  second: readonly string[],
  row: Row,
): Work<Drawn> {
  const [before, after] = [first[row.first], second[row.second]]
  if (row.kind === kinds.edited && before !== undefined && after !== undefined) {
    return yield* edited(before, after, row)
  }
  const isDifferent = row.kind === kinds.replaced
  return {
    ...(row.first !== none && { first: alone(before ?? "", row.first, isDifferent) }),
    ...(row.second !== none && { second: alone(after ?? "", row.second, isDifferent) }),
    hints: [],
    hasMore: false,
  }
}
