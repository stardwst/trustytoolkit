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

  context("when there is nothing", () => {
    it("isn't a mistake in a text, but is in a file", async () => {
      expect(await convert({ source: " \n" })).toEqual({ type: "nothing" })
      expect(await convert({ source: new File([], "a.json") })).toMatchObject({ mistake: "value" })
    })
  })

  context("when a file has an unknown encoding", () => {
    it("says so", async () => {
      const source = new File([Uint8Array.from([0x22, 0xe9, 0x22])], "a.json")
      expect(await convert({ source })).toEqual({ type: "unreadable" })
    })
  })

  context("when the result is long", () => {
    it("shows whole lines of the beginning, and has all of it", async () => {
      const source = JSON.stringify(Array.from({ length: 100_000 }, (_, index) => index))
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
