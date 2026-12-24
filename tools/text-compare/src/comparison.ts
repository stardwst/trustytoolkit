import { decode, type Encoding } from "./decode.ts"
import { draw, type Drawn } from "./draw.ts"
import { blocksOf } from "./hunks.ts"
import { compareLines, nothingIgnored, type Ignore } from "./ignore.ts"
import { countLines, endsOf, linesOf, type Ends } from "./lines.ts"
import { patchOf } from "./patch.ts"
import { layOut, rowAt, type Layout, type Rows } from "./rows.ts"
import { pace, type Work } from "./work.ts"

/** Text from the page, or a file. Text that was typed or pasted has lost how its lines ended. */
export type Side = { text: string } | { file: File }

export type Input = { first: Side; second: Side; ignore: Ignore }

export type Which = "first" | "second"

/** What stands for each row of a comparison that is small enough to be sent as a whole. */
type Sheets = { split: Drawn[]; single: Drawn[] }

export type Comparison = Layout & {
  type: "compared"
  id: number
  /** Not one character differs. */
  isSame: boolean
  ends: Record<Which, Ends>
  encodings: Record<Which, Encoding>
  /** Typed text was given the line ends of the file that it is compared with. */
  isAdapted: boolean
  /** Every difference, also those that are ignored. */
  patch: Blob
  sheets?: Sheets
}

export type Result =
  | { type: "nothing" }
  | { type: "unreadable"; which: Which; problem: "wide" | "other" }
  | { type: "long"; which: Which }
  | Comparison

/** The most lines that a text can have. */
export const mostLines = 200_000

/** Up to this many rows are sent with the result, so that nothing flickers while people type. */
const small = 1000

type Read = { text: string; encoding: Encoding; isTyped: boolean }

const read = async (side: Side): Promise<Read | { problem: "wide" | "other" }> => {
  if ("text" in side) return { text: side.text, encoding: "utf-8", isTyped: true }
  const decoded = decode(new Uint8Array(await side.file.arrayBuffer()))
  return "problem" in decoded ? decoded : { ...decoded, isTyped: false }
}

const isWindows = ({ crlf, lf }: Ends): boolean => crlf > 0 && lf === 0

/** Typed text only has line feeds, which would make every line differ from a file for Windows. */
const adapt = (typed: Read, file: Read): Read | undefined => {
  if (!typed.isTyped || file.isTyped || !typed.text.includes("\n")) return undefined
  if (!isWindows(endsOf(linesOf(file.text)))) return undefined
  return { ...typed, text: typed.text.replaceAll("\n", "\r\n") }
}

const nameOf = ({ first, second }: Input): string => {
  if ("file" in first) return first.file.name
  return "file" in second ? second.file.name : "text.txt"
}

type Texts = { first: string[]; second: string[] }

const compareTexts = function* (
  { first, second }: Texts,
  { ignore }: Input,
): Work<Layout & { exact: ReturnType<typeof blocksOf> }> {
  const fates = yield* compareLines(first, second, ignore)
  const layout = yield* layOut(first, second, fates)
  const isExact = !Object.values(ignore).includes(true)
  const all = isExact ? fates : yield* compareLines(first, second, nothingIgnored)
  return { ...layout, exact: blocksOf({ removed: all.first, added: all.second }) }
}

const drawAll = ({ first, second }: Texts, rows: Rows): Drawn[] =>
  Array.from({ length: rows.length / 3 }, (_, index) => draw(first, second, rowAt(rows, index)))

/** Compares two texts, and keeps the last ones to draw parts of the result when they are needed. */
export const createComparer = () => {
  let texts: Texts & { id: number } = { first: [], second: [], id: 0 }

  return {
    compare: async (input: Input, _report?: unknown, signal?: AbortSignal): Promise<Result> => {
      const id = texts.id + 1
      texts = { first: [], second: [], id }
      const [one, other] = await Promise.all([read(input.first), read(input.second)])
      if ("problem" in one) return { type: "unreadable", which: "first", problem: one.problem }
      if ("problem" in other) return { type: "unreadable", which: "second", problem: other.problem }
      if ([one, other].some(({ text, isTyped }) => isTyped && text === ""))
        return { type: "nothing" }

      const adapted = [adapt(one, other), adapt(other, one)] as const
      const [first, second] = [adapted[0] ?? one, adapted[1] ?? other]
      if (countLines(first.text) > mostLines) return { type: "long", which: "first" }
      if (countLines(second.text) > mostLines) return { type: "long", which: "second" }

      const lines = { first: linesOf(first.text), second: linesOf(second.text) }
      const { exact, ...layout } = await pace(compareTexts(lines, input), signal)
      texts = { ...lines, id }
      return {
        type: "compared",
        id,
        ...layout,
        isSame: first.text === second.text,
        ends: { first: endsOf(lines.first), second: endsOf(lines.second) },
        encodings: { first: first.encoding, second: second.encoding },
        isAdapted: adapted.some((text) => text !== undefined),
        patch: new Blob(patchOf(nameOf(input), lines.first, lines.second, exact), {
          type: "text/x-diff",
        }),
        ...(layout.split.length <= 3 * small && {
          sheets: { split: drawAll(lines, layout.split), single: drawAll(lines, layout.single) },
        }),
      }
    },

    /** Gives nothing if there is a newer comparison. */
    draw: ({ id, rows }: { id: number; rows: Rows }): Promise<Drawn[] | undefined> =>
      Promise.resolve(id === texts.id ? drawAll(texts, rows) : undefined),
  }
}

export type Comparer = ReturnType<typeof createComparer>
