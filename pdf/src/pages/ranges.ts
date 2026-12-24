/** Pages next to each other, counted from 1. Both ends are included. */
export type Range = { from: number; to: number }

export type Parsed = { ranges: Range[] } | { problem: "unclear" | "outside" }

/** Commas may be missing, and a phone may turn a hyphen into a dash. */
const separators = /[\s,;，、]+/u
const part = /^(\d*)(-?)(\d*)$/

const readPart = (text: string, count: number): Range | "unclear" | "outside" => {
  const [, first = "", dash = "", last = ""] = part.exec(text) ?? []
  if (first === "" && last === "") return "unclear"
  const one = first === "" ? 1 : Number(first)
  // "5-" goes on to the last page. While someone is still typing, it means just that.
  const other = dash === "" ? one : last === "" ? count : Number(last)
  const range = { from: Math.min(one, other), to: Math.max(one, other) }
  return range.from < 1 || range.to > count ? "outside" : range
}

/** Reads what a person typed, such as "1-3, 7". The ranges stay in the order they were typed. */
export const parse = (text: string, count: number): Parsed => {
  const parts = text
    .normalize("NFKC")
    .replace(/[‐‑‒–—―−]/g, "-")
    .replace(/\s*-\s*/g, "-")
    .split(separators)
    .filter(Boolean)
    .map((value) => readPart(value, count))
  if (parts.includes("unclear")) return { problem: "unclear" }
  if (parts.includes("outside")) return { problem: "outside" }
  return { ranges: parts.filter((value) => typeof value !== "string") }
}

export const write = (ranges: readonly Range[]): string =>
  ranges.map(({ from, to }) => (from === to ? `${from}` : `${from}-${to}`)).join(", ")

export const pagesOf = (ranges: readonly Range[]): ReadonlySet<number> =>
  new Set(
    ranges.flatMap(({ from, to }) => Array.from({ length: to - from + 1 }, (_, i) => from + i)),
  )

/** Pages as ranges of those that follow each other, in the order that they are given. */
export const rangesOf = (pages: readonly number[]): Range[] => {
  const starts = pages.flatMap((page, index) => (pages[index - 1] === page - 1 ? [] : [index]))
  return starts.map((start, index) => {
    const last = (starts[index + 1] ?? pages.length) - 1
    return { from: pages[start] ?? 0, to: pages[last] ?? 0 }
  })
}

export const everyPage = (count: number): Range[] => [{ from: 1, to: count }]

const inOrder = (ranges: Range[]): Range[] => ranges.toSorted((a, b) => a.from - b.from)

const drop = (ranges: readonly Range[], gone: Range): Range[] =>
  ranges.flatMap((range) =>
    range.to < gone.from || range.from > gone.to
      ? [range]
      : [
          { from: range.from, to: gone.from - 1 },
          { from: gone.to + 1, to: range.to },
        ].filter(({ from, to }) => from <= to),
  )

/**
 * Adds pages, or takes them away. Added ones join the ranges they touch, while two typed ranges
 * that touch each other, as in "1-3, 4-6", stay apart.
 */
export const change = (ranges: readonly Range[], pages: Range, chosen: boolean): Range[] => {
  if (!chosen) return drop(ranges, pages)
  const touches = ({ from, to }: Range) => from <= pages.to + 1 && to >= pages.from - 1
  const joined = [...ranges.filter(touches), pages]
  const range = {
    from: Math.min(...joined.map(({ from }) => from)),
    to: Math.max(...joined.map(({ to }) => to)),
  }
  return inOrder([...ranges.filter((other) => !touches(other)), range])
}
