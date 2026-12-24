import { useState } from "react"

import { change, pagesOf, parse, write, type Range } from "./ranges.ts"

type Typed = { text: string; ranges: Range[]; problem?: "unclear" | "outside" }

/** The pages a person has chosen, by typing or by clicking. Each shows what the other did. */
export type Ranges = Typed & {
  count: number
  pages: ReadonlySet<number>
  type: (text: string) => void
  set: (ranges: Range[]) => void
  /** Chooses pages, or takes them out again. */
  choose: (pages: readonly Range[], chosen: boolean) => void
}

export const useRanges = (count: number, onChange: () => void): Ranges => {
  const [typed, setTyped] = useState<Typed>({ text: "", ranges: [] })

  const update = (next: Typed) => {
    setTyped(next)
    onChange()
  }
  const set = (ranges: Range[]) => update({ text: write(ranges), ranges })

  return {
    ...typed,
    count,
    pages: pagesOf(typed.ranges),
    type: (text) => {
      const parsed = parse(text, count)
      // The pages chosen so far stay until it is clear which ones are meant.
      if ("problem" in parsed) update({ text, ranges: typed.ranges, problem: parsed.problem })
      else update({ text, ranges: parsed.ranges })
    },
    set,
    choose: (pages, chosen) =>
      set(pages.reduce((ranges, range) => change(ranges, range, chosen), typed.ranges)),
  }
}
