import {
  contentOf,
  hex,
  load,
  pdf,
  sample,
  save,
  tableOf,
  widthsOf,
} from "@trustytoolkit/split-pdf/pages/fixtures.ts"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { remove } from "./remove.ts"

describe("remove", () => {
  it("leaves the other pages in their order", async () => {
    const doc = await load(await remove(await save(await pdf(5)), new Set([2, 4])))
    expect(widthsOf(doc)).toEqual([101, 103, 105])
  })

  it("really takes the pages out of the file", async () => {
    const doc = await load(await remove(await save(await pdf(3)), new Set([2])))
    expect(contentOf(doc)).toContain(hex("Page 1"))
    expect(contentOf(doc)).not.toContain(hex("Page 2"))
  })

  it("takes out what a design program kept of them", async () => {
    const source = await sample("private-data.pdf")
    expect(contentOf(await load(await remove(source, new Set([2]))))).not.toContain("SECRET")
  })

  it("numbers the objects of the pages that are left from 1 on, in an old version", async () => {
    const pages = new Set(Array.from({ length: 198 }, (_, index) => index + 2))
    const file = await remove(await sample("long-old.pdf"), pages)
    const { size, used, misplaced } = await tableOf(file)
    expect([...used]).toEqual(Array.from({ length: size - 1 }, (_, index) => index + 1))
    expect(misplaced).toEqual([])
    expect(size).toBeLessThan(file.size / 3)
  })

  it("keeps the files attached to the document", async () => {
    const doc = await pdf(2, (built) =>
      built.attach(new TextEncoder().encode("<invoice/>"), "invoice.xml"),
    )
    expect(contentOf(await load(await remove(await save(doc), new Set([1]))))).toContain(
      "<invoice/>",
    )
  })

  context("when no page would be left", () => {
    it("fails", async () => {
      await expect(remove(await save(await pdf(2)), new Set([1, 2]))).rejects.toThrow(
        "at least one page",
      )
    })
  })
})
