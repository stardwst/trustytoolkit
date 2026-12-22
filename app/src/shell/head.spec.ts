import type { Locale } from "@trustytoolkit/utils/i18n"
import { describe, expect, it } from "vitest"

import { alternatesOf, canonicalOf } from "./head.ts"

describe("canonicalOf", () => {
  it("is absolute and has no trailing slash", () => {
    expect(canonicalOf("en", "merge-pdf")).toBe("https://trustytoolkit.com/merge-pdf")
  })
})

describe("alternatesOf", () => {
  it("is empty for a page in one language", () => {
    expect(alternatesOf(["en"], "merge-pdf")).toEqual([])
  })

  it("links every language, with the default one as the fallback", () => {
    // A language the site doesn't have yet.
    const pl = "pl" as Locale
    expect(alternatesOf(["en", pl], "merge-pdf")).toEqual([
      { hreflang: "en", href: "https://trustytoolkit.com/merge-pdf" },
      { hreflang: "pl", href: "https://trustytoolkit.com/pl/merge-pdf" },
      { hreflang: "x-default", href: "https://trustytoolkit.com/merge-pdf" },
    ])
  })
})
