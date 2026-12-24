import {
  contentOf,
  forTwo,
  load,
  pdf,
  sample,
  save,
  sign,
  widthsOf,
} from "@trustytoolkit/pdf/fixtures"
import { context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { pack, split } from "./split.ts"

const parts = [
  { name: "a.pdf", pages: [1, 2] },
  { name: "b.pdf", pages: [2, 3] },
]

const names = async (zip: Blob): Promise<string[]> => {
  const text = new TextDecoder("latin1").decode(await zip.arrayBuffer())
  // Each name is there twice: next to its file, and in the list at the end.
  return [...new Set([...text.matchAll(/[ab]\.pdf/g)].map(([name]) => name))]
}

describe("split", () => {
  it("makes a PDF of each part", async () => {
    const files: { name: string; blob: Blob }[] = []
    for await (const file of split(await save(await pdf(3)), parts)) files.push(file)
    expect(files.map(({ name }) => name)).toEqual(["a.pdf", "b.pdf"])
    const docs = await Promise.all(files.map(({ blob }) => load(blob)))
    expect(docs.map(widthsOf)).toEqual([
      [101, 102],
      [102, 103],
    ])
  })

  it("reports how far it is", async () => {
    const report = vi.fn<(share: number) => void>()
    await pack(await save(await pdf(3)), parts, report)
    expect(report.mock.calls.flat()).toEqual([0.5, 1])
  })

  it("leaves no signature that would be reported as broken", async () => {
    const signed = await pdf(2, (doc, [page]) => page && sign(doc, page, "Ann"))
    const { blob: file } = await pack(await save(signed), [{ name: "a.pdf", pages: [1] }])
    expect(contentOf(await load(file))).not.toContain("(Ann)")
  })

  it("leaves the field of a person who still has to sign", async () => {
    const files = ["a.pdf", "b.pdf"].map((name, index) => ({ name, pages: [index + 1] }))
    const fields: string[][] = []
    for await (const { blob } of split(await save(await forTwo()), files)) {
      const form = (await load(blob)).getForm()
      fields.push(form.getFields().map((field) => field.getName()))
    }
    expect(fields).toEqual([[], ["form1.Page2.signature"]])
  })

  it("says whether something of other pages may be left in one of them", async () => {
    const clear = await pack(await save(await pdf(3)), parts)
    expect(clear.mayHoldMore).toBe(false)
    const unclear = [
      { name: "a.pdf", pages: [2] },
      { name: "b.pdf", pages: [1] },
    ]
    expect((await pack(await sample("predictor-tiff.pdf"), unclear)).mayHoldMore).toBe(true)
    expect((await pack(await sample("predictor-tiff.pdf"), unclear.slice(1))).mayHoldMore).toBe(
      true,
    )
  })

  context("when it makes several files", () => {
    it("puts them into a zip file", async () => {
      const { blob: zip } = await pack(await save(await pdf(3)), parts)
      expect(zip.type).toBe("application/zip")
      expect(await names(zip)).toEqual(["a.pdf", "b.pdf"])
    })
  })

  context("when the file can't be used", () => {
    it("fails", async () => {
      await expect(pack(new Uint8Array(), parts)).rejects.toThrow()
    })
  })
})
