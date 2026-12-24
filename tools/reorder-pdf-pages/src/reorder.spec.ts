import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  type PDFDocument,
  type PDFRef,
} from "@cantoo/pdf-lib"
import {
  addField,
  addLink,
  contentOf,
  forTwo,
  load,
  pdf,
  sample,
  save,
  sign,
  tableOf,
  widthsOf,
} from "@trustytoolkit/pdf/fixtures"
import { treeOf, type Dict } from "@trustytoolkit/pdf/strict"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { reorder } from "./reorder.ts"

const name = PDFName.of

const reordered = async (doc: PDFDocument, order: number[]): Promise<PDFDocument> =>
  load(await reorder(await save(doc), order))

/** The number, counted from 1, of the page that an array leads to. */
const pageOf = (doc: PDFDocument, target: PDFArray | undefined): number =>
  doc.getPages().findIndex(({ ref }) => ref === target?.get(0)) + 1

describe("reorder", () => {
  it("puts the pages in the order that was asked for", async () => {
    // Each page has a width of its own: 101, 102 and so on.
    expect(widthsOf(await reordered(await pdf(4), [3, 1, 4, 2]))).toEqual([103, 101, 104, 102])
  })

  it.each([[[1, 2]], [[1, 2, 2]], [[1, 2, 4]], [[1, 2, 3, 3]]])(
    "refuses an order that loses or repeats a page: %s",
    async (order) => {
      await expect(reorder(await save(await pdf(3)), order)).rejects.toThrow("every page once")
    },
  )

  it("keeps links leading to the same page, however they say which", async () => {
    const doc = await pdf(3, ({ context: file }, [first, second, third]) => {
      if (first === undefined || second === undefined || third === undefined) return
      addLink(first, { Dest: [third.ref, "Fit"] })
      // By its place, counted from 0.
      addLink(second, { Dest: file.obj([2, "Fit"]) })
    })
    const saved = await reordered(doc, [3, 2, 1])
    const targets = saved
      .getPages()
      .slice(1)
      .map(({ node }) => node.Annots()?.lookup(0, PDFDict).lookup(name("Dest"), PDFArray))
    expect(targets.map((target) => pageOf(saved, target))).toEqual([1, 1])
  })

  it("keeps bookmarks, and where the document opens", async () => {
    const doc = await pdf(3, ({ catalog, context: file }, pages) => {
      const item = file.register(file.obj({ Title: "Part", Dest: [pages[1]?.ref as never, "Fit"] }))
      catalog.set(name("Outlines"), file.obj({ First: item, Last: item, Count: 1 }))
      catalog.set(name("OpenAction"), file.obj([pages[2]?.ref as never, "Fit"]))
    })
    const saved = await reordered(doc, [2, 3, 1])
    const outline = saved.catalog.lookup(name("Outlines"), PDFDict).lookup(name("First"), PDFDict)
    expect(pageOf(saved, outline.lookup(name("Dest"), PDFArray))).toBe(1)
    expect(pageOf(saved, saved.catalog.lookup(name("OpenAction"), PDFArray))).toBe(2)
  })

  it("keeps the number that readers show for a page", async () => {
    const doc = await pdf(4, ({ catalog, context: file }) => {
      // i, ii, 1, 2
      catalog.set(name("PageLabels"), file.obj({ Nums: [0, { S: "r" }, 2, { S: "D" }] }))
    })
    const saved = await reordered(doc, [3, 4, 2, 1])
    const labels = saved.catalog.lookup(name("PageLabels"), PDFDict).lookup(name("Nums"), PDFArray)
    const entries = Array.from({ length: labels.size() / 2 }, (_, index) => {
      const style = labels.lookup(2 * index + 1, PDFDict)
      const first = style.lookupMaybe(name("St"), PDFNumber)?.asNumber()
      return [labels.lookup(2 * index, PDFNumber).asNumber(), String(style.get(name("S"))), first]
    })
    expect(entries).toEqual([
      [0, "/D", 1],
      [2, "/r", 2],
      [3, "/r", 1],
    ])
  })

  it("keeps what was filled into a form", async () => {
    const doc = await pdf(2, (made, [first]) => first && addField(made, first, "name", "Ann"))
    const saved = await reordered(doc, [2, 1])
    expect(saved.getForm().getTextField("name").getText()).toBe("Ann")
    expect(saved.getPage(1).node.Annots()?.size()).toBe(1)
  })

  context("when pages have something from the group they are in", () => {
    it("keeps it with them", async () => {
      const doc = await pdf(3)
      const { context: file, catalog } = doc
      const root = catalog.Pages()
      const [first, second, third] = root.Kids().asArray()
      const group = file.register(
        file.obj({
          Type: "Pages",
          Parent: catalog.get(name("Pages")),
          Kids: [second, third] as never,
          Count: 2,
          Rotate: 90,
        }),
      )
      doc.getPages().forEach(({ node }, index) => index > 0 && node.set(name("Parent"), group))
      root.set(name("Kids"), file.obj([first, group] as never))
      const saved = await reordered(doc, [2, 1, 3])
      expect(widthsOf(saved)).toEqual([102, 101, 103])
      expect(saved.getPages().map((page) => page.getRotation().angle)).toEqual([90, 0, 90])
    })
  })

  context("when pages are in groups, in groups of their own", () => {
    /** The root has what page 1 and the outer group don't, and each group what those in it don't. */
    const grouped = () =>
      pdf(5, (doc, pages) => {
        const { context: file, catalog } = doc
        const root = catalog.Pages()
        const rootRef = catalog.get(name("Pages"))
        const refs = pages.map(({ ref }) => ref)
        const fonts = (font: string) => file.obj({ Font: { [font]: { Type: "Font" } } })
        const group = (
          parent: PDFRef,
          own: Record<string, number | number[] | PDFDict>,
          count: number,
        ) => file.register(file.obj({ Type: "Pages", Parent: parent, Count: count, ...own }))
        const outer = group(
          rootRef as PDFRef,
          { MediaBox: [0, 0, 300, 400], CropBox: [10, 10, 200, 300], Rotate: 90 },
          4,
        )
        const inner = group(outer, { MediaBox: [0, 0, 500, 600], Resources: fonts("Inner") }, 2)
        file.lookup(outer, PDFDict).set(name("Resources"), fonts("Outer"))
        file.lookup(outer, PDFDict).set(name("Kids"), file.obj([refs[1], inner, refs[4]] as never))
        file.lookup(inner, PDFDict).set(name("Kids"), file.obj([refs[2], refs[3]] as never))
        root.set(name("Kids"), file.obj([refs[0], outer] as never))
        root.set(name("Resources"), fonts("Root"))
        root.set(name("MediaBox"), file.obj([0, 0, 100, 200]))
        root.set(name("CropBox"), file.obj([5, 5, 90, 190]))
        pages.forEach(({ node }, index) => {
          if (index > 0) node.set(name("Parent"), index === 1 || index === 4 ? outer : inner)
          for (const key of ["Resources", "MediaBox", "CropBox", "Rotate"]) node.delete(name(key))
        })
        // What a page says itself counts more than what its groups do.
        pages[3]?.node.set(name("Rotate"), PDFNumber.of(180))
      })

    const look = (page: Dict | undefined) =>
      ["/Resources", "/MediaBox", "/CropBox", "/Rotate"].map((key) => page?.[key])

    it("gives each page what it had, in a tree that strict readers take", async () => {
      const bytes = await save(await grouped())
      const before = await treeOf(new Blob([new Uint8Array(bytes)]))
      expect(before.faults).toEqual([])
      expect(new Set(before.pages.map((page) => JSON.stringify(look(page)))).size).toBe(4)
      const order = [4, 2, 5, 1, 3]
      const after = await treeOf(await reorder(bytes, order))
      expect(after.faults).toEqual([])
      expect(after.pages.map(look)).toEqual(order.map((page) => look(before.pages[page - 1])))
    })
  })

  context("when the document lists a page twice", () => {
    it("moves each place by itself", async () => {
      const file = await sample("page-listed-twice.pdf")
      const saved = await load(await reorder(file, [3, 1, 2]))
      expect(saved.getPageCount()).toBe(3)
      expect(new Set(saved.getPages().map(({ ref }) => ref)).size).toBe(3)
    })
  })

  context("when the document is signed", () => {
    it("takes the signature out, and keeps what it looks like", async () => {
      const doc = await pdf(2, (made, [first]) => first && sign(made, first, "Ann"))
      const saved = await reordered(doc, [2, 1])
      expect(saved.getPage(1).node.Annots()?.lookup(0, PDFDict).get(name("Subtype"))).toBe(
        name("Stamp"),
      )
      expect(contentOf(saved)).not.toContain("/FT /Sig")
    })
  })

  it("leaves the field of a person who still has to sign", async () => {
    const doc = await load(await reorder(await save(await forTwo()), [2, 1]))
    const names = doc
      .getForm()
      .getFields()
      .map((field) => field.getName())
    expect(names).toEqual(["form1.Page2.signature"])
  })

  it("writes a table of objects that strict readers take", async () => {
    const { size, lines, used, misplaced } = await tableOf(
      await reorder(await save(await pdf(5)), [5, 4, 3, 2, 1]),
    )
    expect(lines).toEqual(Array.from({ length: size }, (_, number) => number))
    expect([...used]).toEqual(lines.slice(1))
    expect(misplaced).toEqual([])
  })
})
