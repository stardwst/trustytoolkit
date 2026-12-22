import { describe, expect, it } from "vitest"

import { defaultLocale, format, localePath, locales, translated } from "./i18n.ts"

describe("locales", () => {
  it("include the default one", () => {
    expect(locales).toContain(defaultLocale)
  })
})

describe("localePath", () => {
  it("leaves the default language without a prefix", () => {
    expect(localePath("en")).toBe("/")
    expect(localePath("en", "merge-pdf")).toBe("/merge-pdf")
  })

  it("prefixes every other language", () => {
    expect(localePath("pl")).toBe("/pl")
    expect(localePath("pl", "merge-pdf")).toBe("/pl/merge-pdf")
  })
})

describe("translated", () => {
  it("lists the languages that have messages", () => {
    expect(translated({ en: {} })).toEqual(["en"])
  })
})

describe("format", () => {
  it("fills in placeholders", () => {
    expect(format("{count} files, {size}", { count: 2, size: "3 MB" })).toBe("2 files, 3 MB")
  })

  it("keeps a placeholder that has no value", () => {
    expect(format("Hello {name}", {})).toBe("Hello {name}")
  })
})
