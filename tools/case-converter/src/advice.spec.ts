import { describe, expect, it } from "@trustytoolkit/utils/test"

import { adviceOn } from "./advice.ts"
import { convert, type Case } from "./convert.ts"
import { languageOf, type Language } from "./letters.ts"

const about = (text: string, to: Case, language: Language = "en") => {
  const input = { text, to, language }
  return adviceOn(input, convert(input))
}

describe("adviceOn", () => {
  it("suggests Turkish for its letters, while no language with them is chosen", () => {
    expect(about("ağır", "upper")).toEqual(["turkish"])
    expect(about("ağır", "snake", "other")).toEqual(["turkish"])
    expect(about("ağır", "upper", "tr")).toEqual([])
    expect(about("agir", "upper")).toEqual([])
  })

  it("explains what becomes of ß", () => {
    expect(about("Straße", "upper")).toEqual(["sharp"])
    expect(about("Straße", "lower")).toEqual([])
  })

  it("says that Georgian stays, and letters that the browser doesn't know", () => {
    expect(about("ა", "upper")).toEqual(["georgian"])
    expect(about("\u0378", "lower")).toEqual(["unknown"])
  })

  it("explains titles in English, and in other languages", () => {
    expect(about("a", "title")).toEqual(["short"])
    expect(about("a", "title", "nl")).toEqual(["foreign"])
    expect(about(" ", "title")).toEqual([])
  })

  it("explains sentences by how the lines were typed", () => {
    expect(about("Anna", "sentence")).toEqual(["ordinary"])
    expect(about("The Lord of the Rings", "sentence")).toEqual(["headline"])
    expect(about("Tom and Jerry", "sentence")).toEqual(["ordinary"])
    expect(about("HELLO\nhi", "sentence")).toEqual(["ordinary", "headline", "caps"])
    expect(about("One foo. two. Three.", "sentence")).toEqual(["ordinary", "hesitant"])
    expect(about(" ", "sentence")).toEqual([])
  })

  it("says what Caps Lock means in each case that keeps other capitals", () => {
    expect(about("USA", "title")).toEqual(["caps", "short"])
    expect(about("USA", "each")).toEqual(["caps"])
    expect(about("USA", "lower")).toEqual([])
  })

  it("tells about the English I, where a small one was typed", () => {
    expect(about("Mam psa i kota.", "sentence")).toEqual(["me", "ordinary"])
    expect(about("Mam psa i kota.", "sentence", "other")).toEqual(["ordinary"])
    expect(about("I am, i.e. was", "sentence")).toEqual(["ordinary"])
  })
})

describe("languageOf", () => {
  it("is the language of the page, or any other", () => {
    expect(languageOf("en")).toBe("en")
    expect(languageOf("tr-TR")).toBe("tr")
    expect(languageOf("pl")).toBe("other")
  })
})
