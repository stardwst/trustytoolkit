import { describe, expect, it } from "@trustytoolkit/utils/test"

import { upper } from "./letters.ts"

/** Node has the rules of ICU, as Chromium does. */
const known = (text: string): string => text.toLocaleUpperCase("el")

describe("upper", () => {
  it("takes the accents from every Greek letter, as ICU does", () => {
    const letters = [...Array(0x90).keys()]
      .map((offset) => String.fromCodePoint(0x370 + offset))
      .concat([...Array(0x100).keys()].map((offset) => String.fromCodePoint(0x1f00 + offset)))
      .filter((letter) => /\p{Script=Greek}/u.test(letter) && /\p{L}/u.test(letter))
    for (const letter of letters) {
      const word = `β${letter}β`
      expect([letter, upper(word, "other")]).toEqual([letter, known(word).normalize("NFC")])
    }
  })

  it.each([
    "Οδυσσέας",
    "μάιος",
    "ρολόι",
    "Μαΐου προϋπόθεση",
    "άυλος",
    "νεράιδα",
    "ή η Ή",
    "αυτός ή εκείνος",
    "ἐν ἀρχῇ ἦν ὁ λόγος",
    "ᾠδή",
    "κορόιδο, γάιδαρος",
  ])("writes %s as ICU does", (text) => {
    expect(upper(text, "other")).toBe(known(text).normalize("NFC"))
    expect(upper(text.normalize("NFD"), "other")).toBe(known(text).normalize("NFC"))
  })

  it("leaves accents of other scripts, and rules of other languages", () => {
    expect(upper("é й cafe\u0301", "other")).toBe("É Й CAFE\u0301")
    expect(upper("istanbul άλφα", "tr")).toBe("İSTANBUL ΑΛΦΑ")
  })
})
