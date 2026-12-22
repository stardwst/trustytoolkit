import { defaultLocale, format, localePath, locales, translated } from "./i18n.ts"
import { context, describe, expect, it } from "./test.ts"

describe("locales", () => {
  it("include the default one", () => {
    expect(locales).toContain(defaultLocale)
  })
})

describe("localePath", () => {
  context("when the language is the default one", () => {
    it("has no prefix", () => {
      expect(localePath("en")).toBe("/")
      expect(localePath("en", "merge-pdf")).toBe("/merge-pdf")
    })
  })

  context("when the language is another one", () => {
    it("starts with the language", () => {
      expect(localePath("pl")).toBe("/pl")
      expect(localePath("pl", "merge-pdf")).toBe("/pl/merge-pdf")
    })
  })
})

describe("translated", () => {
  it("lists the languages that have messages", () => {
    expect(translated({ en: {} })).toEqual(["en"])
  })
})

describe("format", () => {
  context("when every placeholder has a value", () => {
    it("fills them in", () => {
      expect(format("{count} files, {size}", { count: 2, size: "3 MB" })).toBe("2 files, 3 MB")
    })
  })

  context("when a placeholder has no value", () => {
    it("keeps it, so that it gets noticed", () => {
      expect(format("Hello {name}", {})).toBe("Hello {name}")
    })
  })
})
