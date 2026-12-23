import type { Range } from "@trustytoolkit/pdf/pages/ranges"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { partsOf, type Mode } from "./parts.ts"

const report = { file: "report.pdf", pages: 12 }
const chosen: Range[] = [
  { from: 1, to: 3 },
  { from: 7, to: 7 },
]
const names = (mode: Mode, ranges = chosen) => partsOf(mode, ranges, report).map(({ name }) => name)

describe("the files that a split makes", () => {
  it("are one, with all chosen pages in the document's order", () => {
    expect(partsOf("together", chosen.toReversed(), report)).toEqual([
      { name: "report-07_01-03.pdf", pages: [1, 2, 3, 7] },
    ])
    expect(names("together", [])).toEqual([])
  })

  it("are one for each range, whose pages may overlap", () => {
    expect(names("ranges")).toEqual(["report-01-03.pdf", "report-07.pdf"])
    const overlapping = [chosen[0], { from: 3, to: 5 }, chosen[0]].filter((range) => !!range)
    expect(partsOf("ranges", overlapping, report).map(({ pages }) => pages)).toEqual([
      [1, 2, 3],
      [3, 4, 5],
    ])
  })

  it("are one for each chosen page", () => {
    expect(names("pages")).toEqual([
      "report-01.pdf",
      "report-02.pdf",
      "report-03.pdf",
      "report-07.pdf",
    ])
  })

  context("when no page is chosen", () => {
    it("are one for every page, if each page gets its own", () => {
      expect(names("pages", [])).toHaveLength(12)
      expect(names("ranges", [])).toEqual([])
    })
  })

  context("when many pages are chosen here and there", () => {
    it("have a name of a sensible length", () => {
      const scattered = Array.from({ length: 200 }, (_, i) => ({ from: 2 * i + 1, to: 2 * i + 1 }))
      const [part] = partsOf("together", scattered, { ...report, pages: 400 })
      expect(part?.name).toBe("report-pages.pdf")
    })
  })
})
