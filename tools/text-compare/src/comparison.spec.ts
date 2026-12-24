import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { createComparer, mostLines, type Input, type Side } from "./comparison.ts"
import { nothingIgnored, type Ignore } from "./ignore.ts"

const file = (content: string, name = "a.txt"): Side => ({ file: new File([content], name) })

const compare = async (first: Side, second: Side, ignore: Partial<Ignore> = {}) => {
  const input: Input = { first, second, ignore: { ...nothingIgnored, ...ignore } }
  const comparer = createComparer()
  const result = await comparer.compare(input)
  return { comparer, result }
}

const compared = async (first: Side, second: Side, ignore?: Partial<Ignore>) => {
  const { comparer, result } = await compare(first, second, ignore)
  if (result.type !== "compared") throw new Error(`The result is ${result.type}.`)
  return { ...result, comparer }
}

describe("createComparer", () => {
  it("waits for both texts", async () => {
    const { result } = await compare({ text: "a" }, { text: "" })
    expect(result).toEqual({ type: "nothing" })
  })

  it("takes an empty file for an empty text", async () => {
    expect(await compared(file(""), { text: "a" })).toMatchObject({ counts: { added: 1 } })
  })

  it("puts every difference into the diff, also ignored ones", async () => {
    const { counts, patch } = await compared(file("A\nb\n", "my list.txt"), file("a\nb\n"), {
      case: true,
    })
    expect(counts).toMatchObject({ removed: 0, added: 0, edited: 0, alike: 1 })
    expect(await patch.text()).toBe(
      "diff --git a/my list.txt b/my list.txt\n--- a/my list.txt\t\n+++ b/my list.txt\t\n@@ -1,2 +1,2 @@\n-A\n+a\n b\n",
    )
  })

  context("when one text was typed and the other is a file for Windows", () => {
    it("gives both the same line ends", async () => {
      const first = file("a\r\nb\r\n")
      expect(await compared(first, { text: "a\nb\n" })).toMatchObject({
        isSame: true,
        isAdapted: true,
      })
      expect(await compared({ text: "a\nb\n" }, first)).toMatchObject({ isSame: true })
      expect(await compared(file("a\r\nb\n"), { text: "a\nb\n" })).toMatchObject({ isSame: false })
    })
  })

  context("when a file can't be used", () => {
    it("says which and why", async () => {
      const bytes = { file: new File([Uint8Array.from([0xe9, 0x21])], "old.txt") }
      expect((await compare(file("a"), bytes)).result).toEqual({
        type: "unreadable",
        which: "second",
        problem: "other",
      })
      const long = file("a\n".repeat(mostLines + 1))
      expect((await compare(long, file("a"))).result).toEqual({ type: "long", which: "first" })
    })
  })

  it("draws rows of the last comparison only", async () => {
    const { comparer, id, split, sheets } = await compared(file("a"), file("b"))
    expect(await comparer.draw({ id, rows: split })).toEqual(sheets?.split)
    await comparer.compare({ first: file("a"), second: file("a"), ignore: nothingIgnored })
    expect(await comparer.draw({ id, rows: split })).toBeUndefined()
  })

  it("draws long lines only when they are needed, and stops when they aren't any more", async () => {
    const lines = (end: string) =>
      file(
        Array.from({ length: 300 }, (_, line) =>
          Array.from({ length: 2500 }, (_word, at) =>
            at % 5 ? `word${line}` : `w${at}${end}`,
          ).join(" "),
        ).join("\n"),
      )
    const { comparer, id, split, sheets } = await compared(lines("a"), lines("b"))
    expect(sheets).toBeUndefined()
    const control = new AbortController()
    const started = performance.now()
    setTimeout(() => control.abort(), 100)
    await expect(comparer.draw({ id, rows: split }, undefined, control.signal)).rejects.toThrow()
    expect(performance.now() - started).toBeLessThan(1500)
  })

  it("says when a file has carriage returns that end no line", async () => {
    const { hasReturns, split } = await compared(file("a\rb"), file("a\r\nb"))
    expect(hasReturns).toEqual({ first: true, second: false })
    expect(split.length).toBeGreaterThan(3)
  })

  context("when only ignored differences are left", () => {
    it.each([
      ["capital letters", "Total\n", "total\n", { case: true }],
      [
        "both kinds of a small sigma",
        "\u039F\u0394\u039F\u03A3 \u0391\n",
        "\u03BF\u03B4\u03BF\u03C2\u03B1\n",
        { case: true, space: true },
      ],
      ["white space", "a b\n", "ab\n", { space: true }],
      ["line ends", "a \r\n", "a\n", { ends: true }],
      ["blank lines", "a\n\n", "a\n", { blank: true }],
    ])("counts %s, and doesn't call the texts the same", async (_, first, second, ignore) => {
      const { isSame, counts } = await compared(file(first), file(second), ignore)
      expect(isSame).toBe(false)
      expect(counts).toEqual({ removed: 0, added: 0, edited: 0, alike: 1 })
    })
  })

  it("ends when nobody needs it any more", async () => {
    const lines = (seed: number) =>
      file(Array.from({ length: 40_000 }, (_, at) => `${(at * at * seed) % 97}`).join("\n"))
    const control = new AbortController()
    const input = { first: lines(3), second: lines(5), ignore: nothingIgnored }
    const work = createComparer().compare(input, undefined, control.signal)
    setTimeout(() => control.abort(), 20)
    await expect(work).rejects.toThrow()
  })
})
