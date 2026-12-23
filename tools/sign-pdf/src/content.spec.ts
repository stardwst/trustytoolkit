import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { savesOf } from "./content.ts"

describe("savesOf", () => {
  it("counts what is left open", () => {
    expect(savesOf("q q Q 1 0 0 1 0 0 cm q\n")).toEqual({ open: 2, stray: [] })
  })

  context("when a Q has nothing to restore", () => {
    it("says where, and doesn't let it close a later q", () => {
      expect(savesOf("q Q Q q")).toEqual({ open: 1, stray: [4] })
    })
  })

  context("when q and Q are not operators", () => {
    it.each([
      ["in a comment", "% q q Q Q\nq"],
      ["in a string", "(Q \\) Q) Tj q"],
      ["in strings within a string", "(a (b) Q Q ) Tj q"],
      ["a name", "/Q gs /q Do q"],
      ["in an inline image", "BI /W 4 /H 1 ID \u00ff Q Q ( \nEI q"],
      ["in an inline image that runs into its end", "BI /W 1 ID Q(EI q"],
    ])("passes over those %s", (_, code) => {
      expect(savesOf(code)).toEqual({ open: 1, stray: [] })
    })
  })

  context("when operators touch brackets", () => {
    it("still sees them", () => {
      expect(savesOf("[(a)]TJ\rQ<00>Tj q")).toEqual({ open: 1, stray: [8] })
    })
  })
})
