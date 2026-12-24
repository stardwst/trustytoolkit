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
