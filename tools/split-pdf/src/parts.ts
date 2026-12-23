import { pagesOf, write, type Range } from "@trustytoolkit/pdf/pages/ranges"
import { baseOf } from "@trustytoolkit/pdf/pages/session"

/** One file with all chosen pages, one for each range, or one for each page. */
export const modes = ["together", "ranges", "pages"] as const

export type Mode = (typeof modes)[number]

/** A file to make. Its pages are counted from 1. */
export type Part = { name: string; pages: number[] }

const inOrder = (pages: Iterable<number>): number[] => [...pages].toSorted((a, b) => a - b)

/** More would make a name that some systems don't accept. */
const longestName = 60

/** The files that a split makes. With no pages chosen, one for each page is one for every page. */
export const partsOf = (
  mode: Mode,
  ranges: readonly Range[],
  { file, pages: count }: { file: string; pages: number },
): Part[] => {
  const base = baseOf(file)
  // With zeros in front, so that files sort in the order of their pages.
  const digits = String(count).length
  const number = (page: number) => String(page).padStart(digits, "0")
  const span = ({ from, to }: Range) =>
    from === to ? number(from) : `${number(from)}-${number(to)}`

  switch (mode) {
    case "together": {
      const pages = inOrder(pagesOf(ranges))
      const label = ranges.map(span).join("_")
      const name = label.length > longestName ? "pages" : label
      return pages.length === 0 ? [] : [{ name: `${base}-${name}.pdf`, pages }]
    }
    case "ranges": {
      const distinct = new Map(ranges.map((range) => [write([range]), range]))
      return [...distinct.values()].map((range) => ({
        name: `${base}-${span(range)}.pdf`,
        pages: inOrder(pagesOf([range])),
      }))
    }
    case "pages": {
      const chosen = ranges.length === 0 ? [{ from: 1, to: count }] : ranges
      return inOrder(pagesOf(chosen)).map((page) => ({
        name: `${base}-${number(page)}.pdf`,
        pages: [page],
      }))
    }
  }
}
