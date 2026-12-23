import type { Locale } from "@trustytoolkit/utils/i18n"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { alternatesOf, canonicalOf, openGraphLocale, scriptJson, structuredDataOf } from "./head.ts"

describe("canonicalOf", () => {
  it("is absolute and has no trailing slash", () => {
    expect(canonicalOf("en", "merge-pdf")).toBe("https://trustytoolkit.com/merge-pdf")
  })
})

describe("openGraphLocale", () => {
  it("adds the language's main region", () => {
    expect(openGraphLocale("en")).toBe("en_US")
    expect(openGraphLocale("pl" as Locale)).toBe("pl_PL")
  })
})

describe("structuredDataOf", () => {
  const text = { locale: "en", title: "Merge PDF", description: "Combine files." } as const

  context("when the page is the home page", () => {
    it("describes the site", () => {
      expect(structuredDataOf(text)).toMatchObject({
        "@type": "WebSite",
        name: "Trusty Toolkit",
        url: "https://trustytoolkit.com/",
      })
    })
  })

  context("when the page is a tool", () => {
    it("describes a free app", () => {
      expect(structuredDataOf({ ...text, page: "merge-pdf" })).toMatchObject({
        "@type": "WebApplication",
        name: "Merge PDF",
        url: "https://trustytoolkit.com/merge-pdf",
        offers: { price: 0 },
      })
    })
  })

  context("when the page is a text", () => {
    it("describes a page, and offers nothing", () => {
      const data = structuredDataOf({ ...text, page: "licenses", article: true })
      expect(data).toMatchObject({ "@type": "WebPage", url: "https://trustytoolkit.com/licenses" })
      expect(data).not.toHaveProperty("offers")
    })
  })
})

describe("scriptJson", () => {
  it("can't end its script element, and reads back the same", () => {
    const data = { name: "</script><b>" }
    expect(scriptJson(data)).not.toContain("<")
    expect(JSON.parse(scriptJson(data))).toEqual(data)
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
