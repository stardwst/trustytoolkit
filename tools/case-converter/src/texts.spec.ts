import { readFileSync } from "node:fs"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { convert, type Case } from "./convert.ts"
import { languages, type Language } from "./letters.ts"

const linesOf = (name: string): string[] =>
  readFileSync(new URL(`../texts/${name}.txt`, import.meta.url), "utf8")
    .split("\n")
    .filter((line) => line !== "")

const pairsOf = (name: string) =>
  linesOf(name).map((line) => {
    const [typed = "", expected = ""] = line.split(" ||| ")
    return { typed, expected }
  })

const letters = [
  "a",
  "I",
  "x",
  "Ż",
  "é",
  "Ö",
  "ł",
  "ı",
  "İ",
  "ş",
  "Ğ",
  "į",
  "ǰ",
  "Ә",
  "ß",
  "ẞ",
  "ﬁ",
]

const parts = [
  "the THE The tHe a I i of and NASA iPhone McDonald's O'NEILL don't I'M HERE BCDEFGHIJ A1B2 Q3 4B",
  "straße STRASSE ǅ ǆ ŉ ʼn ﬀ istanbul ıstanbul İSTANBUL IJSBERG ijsberg Įėžas οδυσσεύς ΟΔΥΣΣΕΎΣ ΣΟΦΟΣ",
  "ёжик ЁЖИК привет ПРИВЕТ 東京 工作。 한국어 مرحبا שלום नमस्ते 😀 e\u0301 \u0301 \u200B \u00AD ’ ‘ “ „ \uD800",
  "www.example.com https://x.org/a?b=1#c src/main.ts ~/docs C:\\Users v2.1.0 km/h KM/H node.js #tag @handle",
  "1990s 21st 3.30PM 9 A.M. p.m. U.S. Ph.D. e.g. etc. Mr. DR. MRS. Inc. z.B. т.д. EU:n paral·lel soft\u00ADhyphen",
  "R&D r&d at&t I/O T-shirt state-of-the-art IN-HOUSE rock 'n' roll 's Avonds IJ vs. VI ii",
]
  .flatMap((line) => line.split(" "))
  .concat(letters)

const signs = [
  " ",
  " ",
  " ",
  " ",
  "\n",
  ". ",
  "! ",
  "? ",
  "… ",
  '" ',
  ' "',
  ": ",
  ", ",
  " — ",
].concat(["; ", "-", "_", "", " (", ") "])

/** Lines of words and signs in any order, the same ones each time. */
const generated = (count: number): string[] => {
  let state = 12_345
  // Mulberry32. A simpler generator soon repeats itself.
  const below = (limit: number): number => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) % limit
  }
  const all = new Set<string>()
  while (all.size < count) {
    let line = ""
    for (let words = 1 + below(14); words > 0; words -= 1) {
      line += (parts[below(parts.length)] ?? "") + (signs[below(signs.length)] ?? "")
    }
    all.add(line)
  }
  return [...all]
}

/** The lines that change once more when the case is applied to its own result. */
const unsteady = (to: Case, language: Language, texts: readonly string[]) =>
  texts.flatMap((text) => {
    const once = convert({ text, to, language })
    const twice = convert({ text: once.text, to, language })
    return once.text === twice.text ? [] : [{ text, once, twice }]
  })

describe("convert", () => {
  context("when prose is typed right already", () => {
    it.each(["de", "en", "es", "fr", "it", "nl", "pl", "pt", "ru", "sv", "tr"] as const)(
      "gives back each line and the whole text in %s",
      (name) => {
        const language = name === "en" || name === "nl" || name === "tr" ? name : "other"
        const sentence = (text: string) => convert({ text, to: "sentence", language })
        // Two lines of a poem. Nothing before the first shows that it goes on.
        const verse = ["rain falls on the roof", "the moon is small tonight"]
        const lines = linesOf(`ordinary-${name}`)

        const changed = lines.filter((line) => sentence(line).text !== line)
        expect(changed).toEqual(name === "en" ? verse : [])
        for (const line of lines) expect(sentence(line).lines.ordinary, line).toBe(1)

        const whole = sentence(lines.join("\n")).text.split("\n")
        expect(lines.filter((line, index) => line !== whole[index])).toEqual(
          name === "en" ? verse.slice(0, 1) : [],
        )
      },
    )
  })

  context("when a line has to be repaired", () => {
    // Nearly all that differ need a list of names or, in German, of nouns. The numbers may only fall.
    it.each([
      ["repair-en-caps", "sentence", "en", 70],
      ["repair-en-headline", "sentence", "en", 66],
      ["repair-en-lower", "sentence", "en", 74],
      ["repair-pl-caps", "sentence", "other", 19],
      ["repair-pl-headline", "sentence", "other", 14],
      ["repair-de-caps", "sentence", "other", 51],
      ["repair-de-headline", "sentence", "other", 47],
      ["title-en", "title", "en", 32],
    ] as const)("differs from an editor in no more lines of %s", (name, to, language, count) => {
      const differing = pairsOf(name).filter(
        ({ typed, expected }) => convert({ text: typed, to, language }).text !== expected,
      )
      expect(differing.length).toBeLessThanOrEqual(count)
    })
  })

  context("when a case is applied to its own result", () => {
    // Without the letters that become two or another one, as `ß` becomes `SS`.
    const texts = generated(5000)
    const steady = texts.filter((text) => !/[ßẞŉǰﬁﬀİı]/u.test(text))

    it.each(languages)(
      "changes nothing more in titles and capitalized words in %s",
      { timeout: 30_000 },
      (language) => {
        expect(unsteady("title", language, steady)).toEqual([])
        expect(unsteady("each", language, steady)).toEqual([])
      },
    )

    it.each(languages)("changes only what has become a headline in sentences in %s", (language) => {
      // `john Smith Jones` gets its third capital from the case, and three make a headline.
      const others = unsteady("sentence", language, steady).filter(
        ({ once, twice }) => twice.lines.headline <= once.lines.headline,
      )
      expect(others).toEqual([])
    })

    it.each(languages)("changes nothing more when it alternates in %s", (language) => {
      expect(unsteady("alternating", language, steady)).toEqual([])
    })

    it.each(["title", "each", "sentence", "alternating"] as const)(
      "changes few lines more that have such letters in %s",
      { timeout: 30_000 },
      (to) => expect(unsteady(to, "en", texts).length).toBeLessThanOrEqual(13),
    )
  })
})
