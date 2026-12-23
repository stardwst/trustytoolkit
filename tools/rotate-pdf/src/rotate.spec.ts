import { degrees, PDFName } from "@cantoo/pdf-lib"
import {
  addField,
  addLink,
  contentOf,
  load,
  pdf,
  sample,
  save,
  sign,
  tableOf,
} from "@trustytoolkit/split-pdf/pages/fixtures.ts"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { turn } from "./rotate.ts"

const anglesOf = (doc: Awaited<ReturnType<typeof load>>) =>
  doc.getPages().map((page) => page.getRotation().angle)

describe("turn", () => {
  it("turns only the given pages, on top of how they were", async () => {
    const doc = await pdf(4, (_, pages) => {
      pages[1]?.setRotation(degrees(90))
      pages[2]?.setRotation(degrees(270))
    })
    const turns = new Map([
      [1, 270],
      [2, 90],
      [3, 180],
    ])
    expect(anglesOf(await load(await turn(await save(doc), turns)))).toEqual([270, 180, 90, 0])
  })

  context("when pages have their rotation from the group they are in", () => {
    it("goes on from there", async () => {
      const doc = await pdf(2)
      doc.catalog.Pages().set(PDFName.of("Rotate"), doc.context.obj(90))
      expect(anglesOf(await load(await turn(await save(doc), new Map([[1, 90]]))))).toEqual([
        180, 90,
      ])
    })
  })

  context("when a page's rotation is an object that isn't there", () => {
    it("goes on from no rotation", async () => {
      const turned = await turn(await sample("wrong-rotation-missing.pdf"), new Map([[1, 90]]))
      expect(anglesOf(await load(turned))).toEqual([90, 0, 0])
    })
  })

  context("when the document lists a page twice", () => {
    it.each([
      { turns: [1, 2, 3], angles: [90, 90, 90] },
      { turns: [1], angles: [90, 0, 0] },
      { turns: [3], angles: [0, 0, 90] },
    ])("turns each place by itself: $turns", async ({ turns, angles }) => {
      const turned = await turn(
        await sample("page-listed-twice.pdf"),
        new Map(turns.map((page) => [page, 90])),
      )
      expect(anglesOf(await load(turned))).toEqual(angles)
    })
  })

  it("writes a table of objects that strict readers take, in an old version", async () => {
    const file = await turn(await sample("long-old.pdf"), new Map([[1, 90]]))
    const { size, lines, used, misplaced, wanted, root } = await tableOf(file)
    expect(lines).toEqual(Array.from({ length: size }, (_, number) => number))
    expect([...used]).toEqual(lines.slice(1))
    expect(misplaced).toEqual([])
    expect([...wanted].filter((number) => !used.has(number))).toEqual([])
    expect(used).toContain(root)
  })

  context("when a reference gets the generation wrong", () => {
    it.each([
      "generation-in-reference.pdf",
      "generation-in-object.pdf",
      "generation-left-over.pdf",
    ])("keeps the object that has its number, in %s", async (file) => {
      const turned = await load(await turn(await sample(file), new Map([[1, 90]])))
      expect(contentOf(turned)).toContain("/Subtype /Square")
    })
  })

  context("when one of many has a flaw that readers pass over", () => {
    it.each([
      ["odd-annotation.pdf", "/Subtype /Square"],
      ["odd-bookmark.pdf", "/Title (Second)"],
      ["odd-field.pdf", "/V (second VALUE)"],
    ])("keeps it, for other tools to read too, in %s", async (file, expected) => {
      const turned = await load(await turn(await sample(file), new Map([[1, 90]])))
      expect(contentOf(turned)).toContain(expected)
    })
  })

  context("when one of many can't be read", () => {
    it.each(["unreadable-annotation.pdf", "unreadable-bookmark.pdf", "unreadable-field.pdf"])(
      "fails like the other tools, in %s",
      async (file) => {
        await expect(turn(await sample(file), new Map([[1, 90]]))).rejects.toThrow("damaged")
      },
    )
  })

  it("keeps links, forms and attached files", async () => {
    const doc = await pdf(2, async (built, [first, second]) => {
      if (!first || !second) return
      addLink(first, { Dest: [second.ref, "Fit"] })
      addField(built, first, "name", "Ann")
      await built.attach(new TextEncoder().encode("<invoice/>"), "invoice.xml")
    })
    const turned = await load(await turn(await save(doc), new Map([[1, 90]])))
    expect(turned.getForm().getTextField("name").getText()).toBe("Ann")
    expect(contentOf(turned)).toContain("<invoice/>")
    expect(contentOf(turned)).toMatch(/\/Dest \[ \d+ 0 R \/Fit \]/)
  })

  it("leaves no signature that would be reported as broken", async () => {
    const doc = await pdf(1, (built, [page]) => page && sign(built, page, "Ann"))
    const turned = await load(await turn(await save(doc), new Map([[1, 90]])))
    expect(turned.getForm().getFields()).toEqual([])
  })
})
