import type { Locale } from "@trustytoolkit/utils/i18n"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { alternatesOf, canonicalOf } from "./head.ts"

describe("canonicalOf", () => {
  it("is absolute and has no trailing slash", () => {
    expect(canonicalOf("en", "merge-pdf")).toBe("https://trustytoolkit.com/merge-pdf")
  })
})

describe("alternatesOf", () => {
  context("when a page is in one language", () => {
    it("is empty", () => {
      expect(alternatesOf(["en"], "merge-pdf")).toEqual([])
    })
  })

  context("when a page is in several languages", () => {
    it("links each of them, with the default one as the fallback", () => {
      // A language the site doesn't have yet.
      const pl = "pl" as Locale
      expect(alternatesOf(["en", pl], "merge-pdf")).toEqual([
        { hreflang: "en", href: "https://trustytoolkit.com/merge-pdf" },
        { hreflang: "pl", href: "https://trustytoolkit.com/pl/merge-pdf" },
        { hreflang: "x-default", href: "https://trustytoolkit.com/merge-pdf" },
      ])
    })
  })
})
