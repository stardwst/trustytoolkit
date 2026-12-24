import { PDFName, PDFNumber, type PDFDocument } from "@cantoo/pdf-lib"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { pdf, save } from "./fixtures.ts"
import { treeOf } from "./strict.ts"

const name = PDFName.of
const read = async (doc: PDFDocument) => treeOf(new Blob([new Uint8Array(await save(doc))]))

describe("treeOf", () => {
  it("reads the pages in their order", async () => {
    const { pages, faults } = await read(await pdf(3))
    expect(pages.map((page) => page["/MediaBox"])).toEqual(
      [101, 102, 103].map((x) => [0, 0, x, 200]),
    )
    expect(faults).toEqual([])
  })

  context("when the tree is wrong", () => {
    it("says where, although pdf-lib doesn't mind", async () => {
      const doc = await pdf(2, ({ catalog }, [first]) => {
        catalog.Pages().set(name("Count"), PDFNumber.of(3))
        first?.node.delete(name("Parent"))
      })
      const { faults } = await read(doc)
      expect(faults).toHaveLength(2)
      expect(faults[0]).toContain("has the parent undefined")
      expect(faults[1]).toContain("counts 3 pages, not 2")
    })
  })
})
