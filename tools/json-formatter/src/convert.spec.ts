import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { convert } from "./convert.ts"

describe("convert", () => {
  it("makes a text, and says how large it was and is", async () => {
    const result = await convert({ source: '{ "a": "é" }' })
    expect(result).toMatchObject({
      type: "made",
      preview: '{"a":"é"}',
      whole: true,
      sizes: { before: 13, after: 10 },
    })
  })

  it("makes a file", async () => {
    const source = new File(['\uFEFF{"a":1}'], "a.json")
    const result = await convert({ source, indent: "\t" })
    expect(result).toMatchObject({ preview: '{\n\t"a": 1\n}' })
  })

  it("says where a text is broken", async () => {
    expect(await convert({ source: "[1,\n2,]" })).toMatchObject({
      type: "broken",
      mistake: "trailing",
      offset: 5,
      place: { line: 2, column: 2 },
    })
  })

  it("leaves out a mark at the start, and says so", async () => {
    const text = '\uFEFF{"a":1}'
    for (const source of [text, new File([text], "a.json")]) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other is easier to read.
      expect(await convert({ source })).toMatchObject({ preview: '{"a":1}', marked: true })
    }
    expect(await convert({ source: "[1]" })).toMatchObject({ marked: false })
  })

  it("counts a mark for where to go in the text, but not for the column", async () => {
    const broken = { type: "broken", offset: 2, place: { column: 2 } }
    expect(await convert({ source: "\uFEFF[x]" })).toMatchObject(broken)
  })

  it("says where a name is there again", async () => {
    const source = '{\n  "port": 1,\n  "port": 2\n}'
    expect(await convert({ source })).toMatchObject({
      type: "made",
      repeated: { line: 3, column: 3, before: "  ", mark: '"port"', after: ": 2" },
    })
  })

  it("says that a result would be too large", async () => {
    const source = "[".repeat(20_000) + "]".repeat(20_000)
    expect(await convert({ source, indent: "  " })).toEqual({ type: "huge" })
  })

  context("when nobody needs it any more", () => {
    it("ends before it is done", async () => {
      const control = new AbortController()
      const source = `[${"1,".repeat(5_000_000)}1]`
      const work = convert({ source }, undefined, control.signal)
      control.abort()
      await expect(work).rejects.toThrow("abort")
    })
  })

  context("when there is nothing", () => {
    it("isn't a mistake in a text, but is in a file", async () => {
      expect(await convert({ source: " \n" })).toEqual({ type: "nothing" })
      expect(await convert({ source: new File([], "a.json") })).toMatchObject({ mistake: "value" })
    })
  })

  context("when a file has an unknown encoding", () => {
    it("says so", async () => {
      const source = new File([Uint8Array.from([0x22, 0xe9, 0x22])], "a.json")
      expect(await convert({ source })).toEqual({ type: "unreadable", problem: "other" })
    })
  })

  context("when the result is long", () => {
    it("shows no more than 5,000 lines, as many are slow", async () => {
      const result = await convert({ source: `[${"1,".repeat(9000)}1]`, indent: "  " })
      if (result.type !== "made") throw new Error("It wasn't made.")
      expect(result.preview.split("\n")).toHaveLength(5000)
      expect(result.whole).toBe(false)
    })

    it("cuts a long line, and doesn't end before it", async () => {
      const source = `{"image":"${"🎉".repeat(150_000)}","name":"x"}`
      const result = await convert({ source, indent: "  " })
      if (result.type !== "made") throw new Error("It wasn't made.")
      expect(result.preview.length).toBeGreaterThan(199_990)
      expect(result.preview.isWellFormed()).toBe(true)
    })

    it("shows whole lines of the beginning, and has all of it", async () => {
      const source = JSON.stringify(
        Array.from({ length: 4000 }, (_, index) => `${index}`.padEnd(90)),
      )
      const result = await convert({ source, indent: "  " })
      if (result.type !== "made") throw new Error("It wasn't made.")
      expect(result.whole).toBe(false)
      expect(result.preview.length).toBeLessThanOrEqual(200_000)
      expect(result.preview).toMatch(/,$/)
      const all = await result.blob.text()
      expect(all).toBe(JSON.stringify(JSON.parse(source), null, 2))
      expect(all.startsWith(result.preview)).toBe(true)
    })
  })
})
