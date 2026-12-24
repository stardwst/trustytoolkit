import {
  contentOf,
  forTwo,
  hex,
  load,
  pdf,
  sample,
  save,
  tableOf,
  widthsOf,
} from "@trustytoolkit/pdf/fixtures"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { remove } from "./remove.ts"

const removed = async (bytes: Uint8Array, pages: ReadonlySet<number>): Promise<Blob> =>
  (await remove(bytes, pages)).blob

describe("remove", () => {
  it("leaves the other pages in their order", async () => {
    const doc = await load(await removed(await save(await pdf(5)), new Set([2, 4])))
    expect(widthsOf(doc)).toEqual([101, 103, 105])
  })

  it("really takes the pages out of the file", async () => {
    const doc = await load(await removed(await save(await pdf(3)), new Set([2])))
    expect(contentOf(doc)).toContain(hex("Page 1"))
    expect(contentOf(doc)).not.toContain(hex("Page 2"))
  })

  it("takes out who signed them, though the document as a whole leads there too", async () => {
    const source = await sample("certified-page.pdf")
    expect(contentOf(await load(new Blob([source as BlobPart])))).toContain("(Ann)")
    const content = contentOf(await load(await removed(source, new Set([2]))))
    expect(content).toContain(hex("Page 1"))
    expect(content).not.toContain("(Ann)")
  })

  it("leaves the field of a person who still has to sign on another", async () => {
    const doc = await load(await removed(await save(await forTwo()), new Set([1])))
    const names = doc
      .getForm()
      .getFields()
      .map((field) => field.getName())
    expect(names).toEqual(["form1.Page2.signature"])
  })

  it("takes out what a design program kept of them", async () => {
    const source = await sample("private-data.pdf")
    expect(contentOf(await load(await removed(source, new Set([2]))))).not.toContain("SECRET")
  })

  it("takes out their pictures, also those that something on another page lists", async () => {
    const source = await sample("shared-list-annotation.pdf")
    const content = contentOf(await load(await removed(source, new Set([2]))))
    expect(content).toContain("% FIRST")
    expect(content).not.toContain("% SECRET")
  })

  context("when one of many has a flaw that readers pass over", () => {
    it.each([
      ["odd-annotation.pdf", "/Subtype /Square"],
      ["odd-bookmark.pdf", "/Title (Second)"],
      ["odd-field.pdf", "/V (second VALUE)"],
    ])("keeps it, in %s", async (file, expected) => {
      expect(contentOf(await load(await removed(await sample(file), new Set([2]))))).toContain(
        expected,
      )
    })
  })

  it("numbers the objects of the pages that are left from 1 on, in an old version", async () => {
    const pages = new Set(Array.from({ length: 198 }, (_, index) => index + 2))
    const file = await removed(await sample("long-old.pdf"), pages)
    const { size, used, misplaced } = await tableOf(file)
    expect([...used]).toEqual(Array.from({ length: size - 1 }, (_, index) => index + 1))
    expect(misplaced).toEqual([])
    expect(size).toBeLessThan(file.size / 3)
  })

  it("keeps the files attached to the document", async () => {
    const doc = await pdf(2, (built) =>
      built.attach(new TextEncoder().encode("<invoice/>"), "invoice.xml"),
    )
    expect(contentOf(await load(await removed(await save(doc), new Set([1]))))).toContain(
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
