import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { formatOf, formats, writeDate } from "./dates.ts"

const date = new Date(2026, 2, 5, 23, 59)

describe("a date", () => {
  it("can be written in several ways", () => {
    expect(formats.map((format) => writeDate(date, format, "en"))).toEqual([
      "March 5, 2026",
      "05/03/2026",
      "03/05/2026",
      "05.03.2026",
      "2026-03-05",
    ])
  })

  it("is first written as is usual where the person is", () => {
    expect(["en-US", "en-GB", "pl", "de", "sv"].map(formatOf)).toEqual([
      "month-slash",
      "day-slash",
      "day-dot",
      "day-dot",
      "iso",
    ])
  })

  context("when the usual way isn't among them", () => {
    it("is written so that nobody can misread it", () => {
      expect(formatOf("ja")).toBe("long")
    })
  })
})
