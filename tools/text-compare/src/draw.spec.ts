import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { draw as drawing, type Line } from "./draw.ts"
import { kinds, none, type Row } from "./rows.ts"
import { finish } from "./work.ts"

const { edited, replaced, same } = kinds

const draw = (first: readonly string[], second: readonly string[], row: Row) =>
  finish(drawing(first, second, row))

/** Changes in square brackets, signs in angle brackets, and dots with a number for what is left out. */
const written = (line: Line | undefined): string =>
  (line?.parts ?? [])
    .map(({ text, isChanged, isSign, left, changes }) => {
      if (left !== undefined)
        return `...${isChanged ? "!" : ""}${left}${changes ? `+${changes}` : ""}`
      const shown = isSign ? `<${text}>` : text
      return isChanged ? `[${shown}]` : shown
    })
    .join("") + (line?.end ? `(${line.end})` : "")

const compare = (first: string, second: string) => {
  const drawn = draw([first], [second], { first: 0, second: 0, kind: edited })
  return { ...drawn, first: written(drawn.first), second: written(drawn.second) }
}

describe("draw", () => {
  it.each([
    ["words", "the brown fox", "the red fox jumps", "the [brown] fox", "the [red] fox[ jumps]"],
    ["some letters of a word", "colour", "color", "colo[u]r", "color"],
    ["whole words that share little", "cat", "dig", "[cat]", "[dig]"],
    ["a letter with its accents", "cafe\u0301s", "cafes", "caf[e\u0301]s", "caf[e]s"],
    ["an emoji as one", "a 👩‍👧 b", "a 👩‍👦 b", "a [👩‍👧] b", "a [👩‍👦] b"],
    ["a space", "a b", "ab", "a[<\u2423>]b", "ab"],
    ["another line end", "a\r\n", "a\n", "a(crlf)", "a(lf)"],
    ["a missing line break", "a\n", "b", "[a](lf)", "[b](none)"],
  ])("marks %s", (_, first, second, before, after) => {
    expect(compare(first, second)).toMatchObject({ first: before, second: after })
  })

  context("when two lines look the same", () => {
    it.each([
      ["a no-break space", "a b", "a\u00A0b", ["U+0020"], ["U+00A0"]],
      ["a zero-width space", "ab", "a\u200Bb", [], ["U+200B"]],
      ["a joined letter", "é", "e\u0301", ["U+00E9"], ["U+0065", "U+0301"]],
      ["a Cyrillic letter", "pаy", "pay", ["U+0430"], ["U+0061"]],
      ["a tab", "\tx", "  x", ["U+0009"], ["U+0020"]],
      ["a zero character", "a\0", "a", ["U+0000"], []],
      ["half a character", "\uD83D", "\uD83E", undefined, undefined],
    ])("names %s", (_, first, second, before, after) => {
      const { hints } = compare(first, second)
      if (before === undefined) return expect(hints).toEqual([])
      const codes = hints.map((hint) => [
        hint.first.named.map(({ code }) => code),
        hint.second.named.map(({ code }) => code),
      ])
      return expect(codes).toEqual([[before, after]])
    })

    it("always names something", () => {
      const unseen = [" ", "\u00A0", "\u200B", "a", "\t"]
      for (let seed = 0; seed < 3125; seed += 1) {
        const signs = Array.from({ length: 5 }, (_, at) => unseen[Math.floor(seed / 5 ** at) % 5])
        const [first, second] = [signs.join(""), signs.toReversed().join("")]
        if (first !== second) expect(compare(first, second).hints).not.toEqual([])
      }
    })
  })

  it("shows characters that would move the text around them", () => {
    const drawn = draw(["a\u202Eb\r\n"], [], { first: 0, second: none, kind: same })
    expect(written(drawn.first)).toBe("a<U+202E>b")
  })

  it("shows a line with nothing but white space", () => {
    const drawn = draw([], [" \t\n"], { first: none, second: 0, kind: replaced })
    expect(written(drawn.second)).toBe("[<\u2423\u2192\t>]")
  })

  it("leaves out what is far from a change", () => {
    const { first } = compare(`${"a".repeat(5000)} one b\n`, `${"a".repeat(5000)} two b\n`)
    expect(first).toBe(`...4701${"a".repeat(299)} [one] b`)
  })

  it("shows a sign with nothing but its own code", () => {
    const drawn = draw([], ["\uFEFF  \n"], { first: none, second: 0, kind: replaced })
    expect(written(drawn.second)).toBe("[<U+FEFF>][<\u2423\u2423>]")
  })

  it("never shows half of a character", () => {
    const { first } = compare(`${"😀".repeat(15_000)}a`, `${"😀".repeat(15_000)}b`)
    expect(first).toBe(`...29700${"😀".repeat(150)}[a]`)
  })

  context("when something hard to see is next to a change that everybody sees", () => {
    it.each([
      ["a zero-width space", "total \u200B100", "total 200", "total [<U+200B>1]00", "U+200B", ""],
      [
        "a no-break space",
        "price\u00A010 euro",
        "price 20 euro",
        "price[<U+00A0>10] euro",
        "U+00A0",
        "U+0020",
      ],
    ])("names %s", (_, one, other, first, before, after) => {
      const drawn = compare(one, other)
      expect(drawn.first.replaceAll("][", "")).toBe(first)
      const codes = drawn.hints.map((hint) => [hint.first, hint.second])
      expect(
        codes.map((sides) => sides.map(({ named }) => named.map(({ code }) => code).join())),
      ).toEqual([[before, after]])
    })
  })

  context("when a long line has several changes", () => {
    const words = Array.from({ length: 20_000 }, (_, at) => `word${at}`)

    it.each([1, 3, 40, 499, 500, 501, 600, 6000])("shows or counts all %d of them", (count) => {
      const step = Math.floor(words.length / count)
      const after = words.map((word, at) =>
        at % step === 0 && at < count * step ? `NEW${at}` : word,
      )
      const { first, second } = draw([words.join(" ")], [after.join(" ")], {
        first: 0,
        second: 0,
        kind: edited,
      })
      for (const line of [first, second]) {
        const marks = line?.parts.filter(({ isChanged }) => isChanged).length ?? 0
        const more = line?.parts.at(-1)?.changes ?? 0
        expect(marks + more).toBe(count)
        expect(marks).toBe(Math.min(count, 500))
        const [text, left] = [
          line?.parts.map((part) => part.text).join("") ?? "",
          line?.parts ?? [],
        ]
        const hidden = left.reduce((sum, part) => sum + (part.left ?? 0), 0)
        expect(text.length + hidden).toBe((line === first ? words : after).join(" ").length)
      }
      // Each has some of the text around it.
      expect(written(second)).toMatch(/word1 word2 /)
    })

    it("says that what is left out of a long change differs too", () => {
      const { second } = compare("a b", `a ${words.join(" ")} b`)
      expect(second).toMatch(/^a \[word0 .*\]\.\.\.!\d+\[.*word19999 ?\] ?b$/)
    })
  })

  it("is quick with very long lines", () => {
    const text = (word: string) =>
      `${"lorem ipsum ".repeat(100_000)}${word}${" dolor".repeat(100_000)}`
    const started = performance.now()
    const { first } = compare(text("one"), text("two"))
    expect(first).toContain("[one]")
    expect(first.length).toBeLessThan(2000)
    expect(performance.now() - started).toBeLessThan(5000)
  })
})
