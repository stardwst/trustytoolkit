import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRef,
  PDFStream,
  PDFString,
} from "@cantoo/pdf-lib"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { check, open } from "./document.ts"
import {
  addField,
  addLink,
  bytesOf,
  contentOf,
  hex,
  load,
  pdf,
  sample,
  save,
  widthsOf,
} from "./fixtures.ts"
import { createPicker, type Options } from "./pick.ts"
import { write } from "./write.ts"

const name = PDFName.of

/** Takes pages, counted from 1, out of a document that has been saved and read again. */
const pick = async (doc: PDFDocument, pages: number[], options: Partial<Options> = {}) => {
  const source = await load(new Blob([new Uint8Array(await save(doc))]))
  const picked = createPicker(source)(
    pages.map((page) => page - 1),
    { attachments: false, ...options },
  )
  return load(await write(picked.file))
}

/** Takes pages, counted from 1, out of a PDF that pdf-lib didn't write. */
const pickSample = async (file: string, pages: number[]) => {
  const source = await open(await sample(file))
  const picker = createPicker(source)
  const picked = picker(
    pages.map((page) => page - 1),
    { attachments: true },
  )
  return load(await write(picked.file))
}

const annotationsOf = (doc: PDFDocument, page: number): PDFDict[] => {
  const annotations = doc.getPage(page - 1).node.Annots()
  return annotations?.asArray().map((_, index) => annotations.lookup(index, PDFDict)) ?? []
}

describe("picking pages", () => {
  it("keeps the chosen ones, with their size and rotation", async () => {
    const doc = await pdf(5)
    // Pages may have their size and rotation from the group they are in.
    doc.catalog.Pages().set(name("Rotate"), doc.context.obj(90))
    const picked = await pick(doc, [2, 5])
    expect(widthsOf(picked)).toEqual([102, 105])
    expect(picked.getPages().map((page) => page.getRotation().angle)).toEqual([90, 90])
  })

  it("leaves nothing of the other pages in the file", async () => {
    const picked = await pick(await pdf(3), [1, 3])
    expect(contentOf(picked)).toContain(hex("Page 1"))
    expect(contentOf(picked)).toContain(hex("Page 3"))
    expect(contentOf(picked)).not.toContain(hex("Page 2"))
  })

  it("can be done again and again with the same document", async () => {
    const picker = createPicker(await pdf(3))
    const options = { attachments: false }
    const [first, second] = [picker([0], options), picker([1, 2], options)]
    expect(widthsOf(await load(await write(first.file)))).toEqual([101])
    expect(widthsOf(await load(await write(second.file)))).toEqual([102, 103])
  })

  context("when all pages share one list of pictures", () => {
    const withSharedList = () =>
      pdf(2, (doc, pages) => {
        const drawing = (text: string) =>
          doc.context.register(
            doc.context.stream(`% ${text}`, {
              Type: "XObject",
              Subtype: "Form",
              BBox: [0, 0, 9, 9],
              Resources: {},
            }),
          )
        const list = doc.context.register(
          doc.context.obj({
            XObject: { One: drawing("First secret"), Two: drawing("Second secret") },
          }),
        )
        pages.forEach((page, index) => {
          page.node.set(name("Resources"), list)
          const code = doc.context.stream(`q /${index === 0 ? "One" : "Two"} Do Q`)
          page.node.set(name("Contents"), doc.context.register(code))
        })
      })

    it("takes only those that the page shows", async () => {
      const content = contentOf(await pick(await withSharedList(), [1]))
      expect(content).toContain("First secret")
      expect(content).not.toContain("Second secret")
    })
  })

  context("when a drawing uses its page's list", () => {
    it("keeps what the drawing needs, and nothing else", async () => {
      const doc = await pdf(1, ({ context: objects }, [page]) => {
        const stream = (code: string, dict = {}) =>
          objects.register(objects.stream(code, { Subtype: "Form", BBox: [0, 0, 9, 9], ...dict }))
        const list = {
          Outer: stream("/Middle Do"),
          Middle: stream("/Inner Do"),
          Inner: stream("% inside", { Resources: {} }),
          Other: stream("% Secret", { Resources: {} }),
        }
        page?.node.set(name("Resources"), objects.obj({ XObject: list }))
        page?.node.set(name("Contents"), objects.register(objects.stream("/Outer Do")))
      })
      const content = contentOf(await pick(doc, [1]))
      expect(content).toContain("% inside")
      expect(content).not.toContain("% Secret")
    })
  })
})

/** The names of the pictures and drawings that the first page comes with. */
const picturesOf = (doc: PDFDocument): string[] =>
  doc
    .getPage(0)
    .node.Resources()
    ?.lookup(name("XObject"), PDFDict)
    .keys()
    .map((key) => key.decodeText()) ?? []

describe("the pictures that a page needs", () => {
  context("when its code is stored as differences between bytes", () => {
    it("are found, and no others", async () => {
      expect(picturesOf(await pickSample("predictor.pdf", [1]))).toEqual(["Im1"])
    })
  })

  context("when a name in its code has a letter written as a code", () => {
    it.each([
      ["of a paragraph style, as LibreOffice writes it", "shared-list-style.pdf"],
      ["of the picture itself", "shared-list-code.pdf"],
    ])("are found, and no others, in the name %s", async (_, file) => {
      expect(picturesOf(await pickSample(file, [1]))).toEqual(["One"])
    })
  })

  // Bytes that are letters in one set, and none or a space in another, or a code for a code's sign.
  context("when its name isn't in plain letters", () => {
    it.each(["byte-82", "byte-a0", "utf-8", "coded-number-sign"])(
      "are found, and no others, with name-%s.pdf",
      async (file) => {
        const content = contentOf(await pickSample(`name-${file}.pdf`, [1]))
        expect(content).toContain("% FIRST")
        expect(content).not.toContain("% SECRET")
      },
    )

    it("have the same name as in the page's code", async () => {
      const picked = await pickSample("name-coded-number-sign.pdf", [1])
      expect(contentOf(picked)).toMatch(/\/XObject <<\s*\/C#2320 /)
    })
  })

  context("when a drawing has a list of its own that lacks one", () => {
    it("are also those that readers then take from the page's list", async () => {
      const content = contentOf(await pickSample("shared-list-lacking.pdf", [1]))
      expect(content).toContain("% FIRST")
      expect(content).not.toContain("% SECRET")
    })
  })

  context("when a graphics state has both a mask and a font", () => {
    it("are also those that the font's letters show", async () => {
      const content = contentOf(await pickSample("shared-list-state.pdf", [1]))
      expect(content).toContain("% FIRST")
      expect(content).not.toContain("% SECRET")
    })
  })

  context("when one that it doesn't show is named like a default color", () => {
    it("aren't that one", async () => {
      const content = contentOf(await pickSample("shared-list-default.pdf", [1]))
      expect(content).not.toContain("% SECRET")
    })
  })

  context("when a drawing with a list of its own shows one without", () => {
    it("are also those that the inner one takes from the page's list", async () => {
      expect(picturesOf(await pickSample("shared-list-nested.pdf", [1]))).toEqual(["One", "Outer"])
    })
  })

  context("when its code is stored in a way that can't be read for certain", () => {
    it("are all that it lists", async () => {
      expect(picturesOf(await pickSample("predictor-tiff.pdf", [1]))).toEqual(["Im1", "Im2"])
    })
  })

  context("when a soft mask is a drawing without a list of its own", () => {
    it("are those that the mask shows", async () => {
      expect(picturesOf(await pickSample("soft-mask.pdf", [1]))).toEqual(["Im1"])
    })
  })
})

describe("a list of pictures for all pages", () => {
  context("when something on a page that stays has it too", () => {
    it.each([
      ["a stamp", "annotation"],
      ["a state of a checkbox", "checkbox"],
      ["a pattern", "pattern"],
      ["a font", "font"],
      ["a mask", "mask"],
      ["the form, for its fields", "form"],
    ])("brings only what the page shows, with %s", async (_, file) => {
      const content = contentOf(await pickSample(`shared-list-${file}.pdf`, [1]))
      expect(content).toContain("% FIRST")
      expect(content).not.toContain("% SECRET")
    })
  })
})

describe("a file from a program that people use", () => {
  /** What is in all of the file, whether a page leads to it or not. */
  const partsOf = (doc: PDFDocument) => {
    const objects = doc.context.enumerateIndirectObjects().map(([, object]) => object)
    const dicts = objects.flatMap((object) => {
      if (object instanceof PDFStream) return [object.dict]
      return object instanceof PDFDict ? [object] : []
    })
    const textOf = (dict: PDFDict, key: string): string[] => {
      const value = dict.lookup(name(key))
      const isText = value instanceof PDFString || value instanceof PDFHexString
      return isText ? [value.decodeText()] : []
    }
    return {
      pictures: dicts
        .filter((dict) => dict.lookup(name("Subtype")) === name("Image"))
        .map((dict) => dict.lookup(name("Width"), PDFNumber).asNumber()),
      fonts: dicts
        .filter((dict) => dict.has(name("FontFile2")))
        .map((dict) => dict.lookup(name("FontName"), PDFName).decodeText().slice(7)),
      descriptions: dicts.flatMap((dict) => textOf(dict, "Alt")),
      chapters: dicts.flatMap((dict) => (dict.has(name("Dest")) ? textOf(dict, "Title") : [])),
    }
  }
  const fonts = ["LiberationSans", "LiberationSerif", "LiberationMono"]

  // Each page has a picture and a font of its own. LibreOffice lists all of them for every page.
  it.each([1, 2, 3])("gives page %i of LibreOffice's only what is on it", async (page) => {
    expect(partsOf(await pickSample("libreoffice.pdf", [page]))).toEqual({
      pictures: [30 + page],
      fonts: [fonts[page - 1]],
      descriptions: [`Picture ${page}`],
      chapters: [`Chapter ${page}`],
    })
  })

  it.each([1, 2, 3])("gives page %i of Ghostscript's only what is on it", async (page) => {
    expect(partsOf(await pickSample("ghostscript.pdf", [page]))).toEqual({
      pictures: [30 + page],
      fonts: [fonts[page - 1]],
      descriptions: [],
      chapters: [`Chapter ${page}`],
    })
  })
})

describe("what may be left of other pages", () => {
  const isUnclear = async (file: string, pages: number[]) =>
    createPicker(await open(await sample(file)))(pages, { attachments: false }).mayHoldMore

  it("is nothing, if it is clear what each page needs", async () => {
    expect(await isUnclear("libreoffice.pdf", [0])).toBe(false)
    expect(await isUnclear("shared-list-annotation.pdf", [0])).toBe(false)
  })

  context("when a page's code can't be read", () => {
    it("is reported, as the page keeps all that the document lists", async () => {
      expect(await isUnclear("predictor-tiff.pdf", [0])).toBe(true)
    })

    it("isn't reported if no page is left out", async () => {
      expect(await isUnclear("predictor-tiff.pdf", [0, 1])).toBe(false)
    })
  })

  context("when something that a page draws with can't be read", () => {
    it.each(["shared-list-unreadable-state.pdf", "shared-list-unreadable-list.pdf"])(
      "is reported, as it may lead to anything: %s",
      async (file) => {
        expect(await isUnclear(file, [0])).toBe(true)
      },
    )

    it("isn't reported if that leads nowhere", async () => {
      expect(await isUnclear("shared-list-empty-array.pdf", [0])).toBe(false)
    })
  })

  context("when a field's parent is wrong, and a picture of another page", () => {
    it("isn't that picture", async () => {
      const doc = await pdf(2, ({ context: objects }, [page]) => {
        const picture = objects.register(objects.stream("% Secret", { Subtype: "Image" }))
        const field = { Type: "Annot", Subtype: "Widget", Rect: [0, 0, 9, 9], Parent: picture }
        page?.node.addAnnot(objects.register(objects.obj(field)))
      })
      const content = contentOf(await pick(doc, [1]))
      expect(content).toContain("/Subtype /Widget")
      expect(content).not.toContain("% Secret")
    })
  })
})

describe("one of many that has a flaw which readers pass over", () => {
  it("stays, if it is a note", async () => {
    const picked = await pickSample("odd-annotation.pdf", [1])
    const [note] = annotationsOf(picked, 1)
    const look = note?.lookup(name("AP"), PDFDict).lookup(name("N"))
    expect(String(look)).toContain("/BBox [ 0 0 150 60 ]")
  })

  it("stays, if it is a bookmark, as do those after it", async () => {
    const picked = await pickSample("odd-bookmark.pdf", [1, 3])
    const titles = contentOf(picked).match(/(?<=\/Title \()\w+/g)
    expect(titles).toEqual(expect.arrayContaining(["First", "Second", "Third"]))
    // It leads to its page by the page's new number.
    const second = picked.catalog
      .lookup(name("Outlines"), PDFDict)
      .lookup(name("First"), PDFDict)
      .lookup(name("Next"), PDFDict)
    expect(second.lookup(name("Dest"), PDFArray).get(0)).toBe(picked.getPage(0).ref)
  })

  it("stays, if it is a field", async () => {
    const form = (await pickSample("odd-field.pdf", [1])).getForm()
    expect(form.getTextField("second").getText()).toBe("second VALUE")
  })
})

describe("a number that readers don't agree on", () => {
  it("stays as the file has it", async () => {
    const picker = createPicker(await open(await sample("odd-numbers.pdf")))
    const { file } = picker([0], { attachments: false })
    const text = Buffer.from(await bytesOf(await write(file))).toString("latin1")
    expect(text).toContain("/MediaBox [ 0 0 3-00 200 ]")
    expect(text).toContain("/BBox [ 0 0 60.5.5 --60 ]")
  })
})

describe("a page with words that don't belong there", () => {
  it("keeps what it shows", async () => {
    expect(contentOf(await pickSample("stray-words.pdf", [1]))).toContain("(One) Tj ET")
  })
})

describe("a stream with a flaw and no line break before its text", () => {
  it("keeps its text", async () => {
    const picked = await pickSample("stream-without-line-break.pdf", [1])
    expect(contentOf(picked)).toContain("(One) Tj ET")
  })
})

describe("an optional entry that isn't what it should be", () => {
  it.each([
    "wrong-form-empty-array.pdf",
    "wrong-names-empty-array.pdf",
    "wrong-linked-files-dictionary.pdf",
    "wrong-outlines-empty-array.pdf",
    "wrong-page-labels-empty-array.pdf",
    "wrong-places-empty-array.pdf",
    "wrong-rotation-missing.pdf",
  ])("is as good as not there, in %s", async (file) => {
    expect(await check(await sample(file))).toEqual({
      pages: 3,
      signed: false,
      rights: false,
      attachments: false,
    })
    expect((await pickSample(file, [1, 3])).getPageCount()).toBe(2)
  })
})

describe("a reference to an object that isn't there", () => {
  it("doesn't lead to one that is added, which would take its number", async () => {
    const doc = await pdf(2, (built, [page]) => {
      page?.node.set(name("Missing"), PDFRef.of(built.context.largestObjectNumber + 1))
    })
    // Without object streams, which would have that number.
    const source = await open(await doc.save({ useObjectStreams: false }))
    const picked = createPicker(source)([0], { attachments: false })
    const [page] = (await load(await write(picked.file))).getPages()
    expect(page?.node.lookup(name("Missing"))).toBeUndefined()
  })
})

describe("a reference that gets the generation wrong", () => {
  it.each(["generation-in-reference.pdf", "generation-in-object.pdf", "generation-left-over.pdf"])(
    "still leads to the object with its number, in %s",
    async (file) => {
      const picked = await pickSample(file, [1])
      const [annotation] = annotationsOf(picked, 1)
      expect(annotation?.lookup(name("Subtype"))).toBe(name("Square"))
    },
  )
})

describe("links", () => {
  it("still lead to websites and to pages that are there", async () => {
    const doc = await pdf(3, (_, [first, second, third]) => {
      if (!first || !second || !third) return
      addLink(first, { A: { S: "URI", URI: PDFString.of("https://example.com") } })
      addLink(first, { Dest: [second.ref, "Fit"] })
      addLink(first, { A: { S: "GoTo", D: [third.ref, "Fit"] } })
    })
    const picked = await pick(doc, [1, 3])
    const [website, inside, ...others] = annotationsOf(picked, 1)
    expect(others).toEqual([])
    expect(String(website)).toContain("https://example.com")
    const place = inside?.lookup(name("A"), PDFDict).lookup(name("D"), PDFArray)
    expect(place?.get(0)).toBe(picked.getPage(1).ref)
  })

  it("follow the names that a document gives to places", async () => {
    const doc = await pdf(3, ({ catalog, context: objects }, [first, second, third]) => {
      if (!first || !second || !third) return
      const place = (text: string, page: PDFRef) => [PDFString.of(text), [page, "Fit"]]
      const names = [...place("gone", second.ref), ...place("here", third.ref)]
      catalog.set(name("Names"), objects.obj({ Dests: { Names: names as never } }))
      addLink(first, { Dest: PDFString.of("gone") })
      addLink(first, { Dest: PDFString.of("here") })
    })
    const picked = await pick(doc, [1, 3])
    expect(annotationsOf(picked, 1).map(String)).toEqual([expect.stringContaining("(here)")])
    expect(contentOf(picked)).not.toContain("(gone)")
  })
})

describe("places that say their page by its position", () => {
  it("lead to the same pages, and are taken out if theirs is gone", async () => {
    const picked = await pickSample("page-positions.pdf", [1, 3, 4])
    const [, second, third] = picked.getPages()
    const links = annotationsOf(picked, 1)
    // The one to page 2 is gone. The one to another file still says a position.
    expect(links).toHaveLength(3)
    expect(links[0]?.lookup(name("A"), PDFDict).lookup(name("D"), PDFArray).get(0)).toBe(third?.ref)
    expect(links[1]?.lookup(name("Dest"), PDFArray).get(0)).toBe(second?.ref)
    expect(String(links[2]?.lookup(name("A")))).toContain("/D [ 2 /Fit ]")

    const { catalog } = picked
    const bookmark = catalog.lookup(name("Outlines"), PDFDict).lookup(name("First"), PDFDict)
    expect(bookmark.lookup(name("Dest"), PDFArray).get(0)).toBe(second?.ref)
    expect(catalog.lookup(name("OpenAction"), PDFArray).get(0)).toBe(second?.ref)
    const names = catalog.lookup(name("Names"), PDFDict).lookup(name("Dests"), PDFDict)
    expect(names.lookup(name("Names"), PDFArray).lookup(1, PDFArray).get(0)).toBe(third?.ref)
    const old = catalog.lookup(name("Dests"), PDFDict).lookup(name("old"), PDFDict)
    expect(old.lookup(name("D"), PDFArray).get(0)).toBe(third?.ref)
  })
})

describe("bookmarks", () => {
  /** A chapter on page 1 with a section on page 2, and a chapter on page 3. */
  const withBookmarks = () =>
    pdf(3, ({ catalog, context: objects }, pages) => {
      const [root, one, section, two] = Array.from({ length: 4 }, () => objects.nextRef())
      if (!root || !one || !section || !two) return
      const item = (title: string, page: number, rest: object) =>
        objects.obj({
          Title: PDFString.of(title),
          Dest: [pages[page]?.ref, "Fit"],
          ...rest,
        } as never)
      objects.assign(root, objects.obj({ Type: "Outlines", First: one, Last: two, Count: 3 }))
      objects.assign(
        one,
        item("One", 0, { Parent: root, Next: two, First: section, Last: section, Count: 1 }),
      )
      objects.assign(section, item("Section", 1, { Parent: one }))
      objects.assign(two, item("Two", 2, { Parent: root, Prev: one }))
      catalog.set(name("Outlines"), root)
    })

  const outlineOf = (doc: PDFDocument) => doc.catalog.lookupMaybe(name("Outlines"), PDFDict)

  it("stay for the pages that are there", async () => {
    const picked = await pick(await withBookmarks(), [1, 3])
    const outline = outlineOf(picked)
    const first = outline?.lookup(name("First"), PDFDict)
    const second = first?.lookup(name("Next"), PDFDict)
    expect(String(first)).toContain("(One)")
    expect(first?.has(name("First"))).toBe(false)
    expect(String(second)).toContain("(Two)")
    expect(second?.has(name("Next"))).toBe(false)
    expect(String(outline?.lookup(name("Count")))).toBe("2")
    expect(contentOf(picked)).not.toContain("(Section)")
  })

  context("when a chapter's own page is gone, but not its section's", () => {
    it("keeps the chapter's name, which no longer leads anywhere", async () => {
      const chapter = outlineOf(await pick(await withBookmarks(), [2]))?.lookup(
        name("First"),
        PDFDict,
      )
      expect(String(chapter)).toContain("(One)")
      expect(chapter?.has(name("Dest"))).toBe(false)
      expect(String(chapter?.lookup(name("First")))).toContain("(Section)")
    })
  })
})

describe("forms", () => {
  it("can still be filled in, in any language", async () => {
    const doc = await pdf(2, (built, [first, second]) => {
      if (!first || !second) return
      addField(built, first, "name", "")
      addField(built, second, "secret", "")
      const field = built.getForm().getTextField("name").acroField
      field.dict.set(name("V"), PDFHexString.fromText("Zażółć gęślą jaźń"))
    })
    const picked = await pick(doc, [1])
    expect(
      picked
        .getForm()
        .getFields()
        .map((field) => field.getName()),
    ).toEqual(["name"])
    expect(picked.getForm().getTextField("name").getText()).toBe("Zażółć gęślą jaźń")
  })

  it("lose what was filled in on pages that are gone", async () => {
    const doc = await pdf(2, (built, [first, second]) => {
      if (!first || !second) return
      addField(built, first, "person.name", "Ann")
      addField(built, second, "person.salary", "Secret")
      const form = built.catalog.getOrCreateAcroForm().dict
      form.set(name("XFA"), built.context.register(built.context.stream("<salary>Secret</salary>")))
    })
    const picked = await pick(doc, [1])
    expect(
      picked
        .getForm()
        .getFields()
        .map((field) => field.getName()),
    ).toEqual(["person.name"])
    const content = contentOf(picked)
    expect(content).toContain(hex("Ann"))
    expect(content).not.toMatch(new RegExp(`Secret|${hex("Secret")}|salary`))
  })

  context("when fields are written in place, and not as objects of their own", () => {
    /** Such a field is there twice: in the form, or in a field of it, and on its page. */
    const inPlace = (isGrouped: boolean) =>
      pdf(2, (built, pages) => {
        const fields = pages.map((page, index) => {
          const field = built.context.obj({
            Type: "Annot",
            Subtype: "Widget",
            Rect: [10, 50, 90, 70],
            FT: "Tx",
            T: PDFString.of(`name${index + 1}`),
            V: PDFString.of(`Text ${index + 1}`),
          })
          page.node.set(name("Annots"), built.context.obj([field.clone()]))
          return field
        })
        const group = { T: PDFString.of("group"), Kids: fields }
        built.catalog
          .getOrCreateAcroForm()
          .dict.set(name("Fields"), built.context.obj(isGrouped ? [group] : fields))
      })

    it.each([
      [false, "name2"],
      [true, "group.name2"],
    ])("keeps those of the pages that are there (in a group: %s)", async (isGrouped, expected) => {
      const picked = await pick(await inPlace(isGrouped), [2])
      const fields = picked.getForm().getFields()
      expect(fields.map((field) => field.getName())).toEqual([expected])
      expect(picked.getForm().getTextField(expected).getText()).toBe("Text 2")
      const shown = picked.getPage(0).node.Annots()?.get(0)
      expect(fields[0]?.acroField.getWidgets()[0]?.dict).toBe(
        picked.context.lookup(shown as PDFRef),
      )
      expect(contentOf(picked)).not.toMatch(/name1|Text 1/)
    })
  })

  context("when a field that is written in place is like one of another page", () => {
    type Shape = { said: object; group: object; hasPage: boolean }

    /** On each page a field in the same box. What was typed is in the field, or in its group. */
    const alike = (shape: (index: number) => Shape, isSecondFirst: boolean, isObject: boolean) =>
      pdf(2, (built, pages) => {
        const groups = pages.map((page, index) => {
          const { said, group, hasPage } = shape(index)
          const widget = built.context.obj({
            Type: "Annot",
            Subtype: "Widget",
            Rect: [10, 50, 90, 70],
            ...(hasPage ? { P: page.ref } : {}),
            ...said,
          } as never) as unknown as PDFDict
          page.node.set(name("Annots"), built.context.obj([widget.clone()]))
          const whole = built.context.obj({ ...group, Kids: [widget] } as never)
          return isObject ? built.context.register(whole) : whole
        })
        const fields = isSecondFirst ? groups.toReversed() : groups
        built.catalog.getOrCreateAcroForm().dict.set(name("Fields"), built.context.obj(fields))
      })

    const typed = ["SECRETONE", "SECRETTWO"].map((text) => PDFString.of(text))
    const titles = ["first", "second"].map((text) => PDFString.of(text))
    const shapes: Record<string, (index: number) => Shape> = {
      "a name only in its group": (index) => ({
        said: {},
        group: { T: titles[index], FT: "Tx", V: typed[index] },
        hasPage: true,
      }),
      "a name of its own as well": (index) => ({
        said: { T: PDFString.of("name"), FT: "Tx", V: typed[index] },
        group: { T: titles[index] },
        hasPage: true,
      }),
      "a name only in its group, and doesn't say its page": (index) => ({
        said: {},
        group: { T: titles[index], FT: "Tx", V: typed[index] },
        hasPage: false,
      }),
      "a name of its own, and doesn't say its page": (index) => ({
        said: { T: PDFString.of("name"), FT: "Tx", V: typed[index] },
        group: { T: titles[index] },
        hasPage: false,
      }),
    }
    const cases = Object.keys(shapes).flatMap((shape) =>
      [true, false].flatMap((isSecondFirst) =>
        [true, false].map((isObject) => ({ shape, isSecondFirst, isObject })),
      ),
    )

    it.each(cases)(
      "has nothing of the other's, with $shape (second first: $isSecondFirst, in objects: $isObject)",
      async ({ shape, isSecondFirst, isObject }) => {
        const doc = await alike(shapes[shape]!, isSecondFirst, isObject)
        const [first, second] = await Promise.all([pick(doc, [1]), pick(doc, [2])])
        const names = [first, second].map((picked) =>
          picked
            .getForm()
            .getFields()
            .map((field) => field.getName()),
        )
        expect(contentOf(first)).not.toContain("SECRETTWO")
        expect(contentOf(second)).not.toContain("SECRETONE")
        expect(names[0]?.join()).not.toContain("second")
        expect(names[1]?.join()).not.toContain("first")
        // If it doesn't say its page, nothing may tell whose it is.
        if (!shapes[shape]!(0).hasPage) return
        expect(contentOf(first)).toContain("SECRETONE")
        expect(contentOf(second)).toContain("SECRETTWO")
        expect(names.map((list) => list.length)).toEqual([1, 1])
      },
    )

    it("has nothing of the other's if no form lists it", async () => {
      const doc = await alike(shapes["a name only in its group"]!, false, false)
      const fields = doc.catalog.getAcroForm()?.dict.lookup(name("Fields"), PDFArray)
      fields?.remove(0)
      expect(contentOf(await pick(doc, [1]))).not.toMatch(/SECRET|second/)
    })
  })

  context("when only the form has a field written in place, and its page an object", () => {
    it("can still be filled in", async () => {
      const doc = await pdf(2, (built, [page]) => {
        if (page === undefined) return
        const field = built.context.obj({
          Type: "Annot",
          Subtype: "Widget",
          Rect: [10, 50, 90, 70],
          FT: "Tx",
          T: PDFString.of("name"),
          V: PDFString.of("Ann"),
        })
        page.node.addAnnot(built.context.register(field))
        const form = built.catalog.getOrCreateAcroForm()
        form.dict.set(name("Fields"), built.context.obj([field.clone()]))
      })
      const picked = await pick(doc, [1])
      expect(picked.getForm().getTextField("name").getText()).toBe("Ann")
    })
  })

  context("when a field is shown on several pages", () => {
    it("keeps the field on those that are there", async () => {
      const doc = await pdf(2, (built, [first, second]) => {
        if (!first || !second) return
        addField(built, first, "name", "Ann")
        built.getForm().getTextField("name").addToPage(second, { x: 10, y: 50 })
      })
      const [field] = (await pick(doc, [2])).getForm().getFields()
      expect(field?.acroField.getWidgets()).toHaveLength(1)
    })
  })
})

describe("the structure for screen readers", () => {
  /** A paragraph on each page, and a table cell without anything in it. */
  const withStructure = () =>
    pdf(2, ({ catalog, context: objects }, pages) => {
      const [root, body, cell] = Array.from({ length: 3 }, () => objects.nextRef())
      if (!root || !body || !cell) return
      const paragraphs = pages.map((page, index) => {
        page.node.set(name("StructParents"), objects.obj(index))
        const text = PDFString.of(`Text of page ${index + 1}`)
        return objects.register(
          objects.obj({
            Type: "StructElem",
            S: "P",
            P: body,
            Pg: page.ref,
            K: 0,
            ActualText: text,
            C: `Class${index + 1}`,
          }),
        )
      })
      objects.assign(cell, objects.obj({ Type: "StructElem", S: "TD", P: body }))
      objects.assign(
        body,
        objects.obj({ Type: "StructElem", S: "Document", P: root, K: [...paragraphs, cell] }),
      )
      const nums = paragraphs.flatMap((ref, index) => [index, [ref]])
      objects.assign(
        root,
        objects.obj({
          Type: "StructTreeRoot",
          K: body,
          ParentTree: { Nums: nums as never },
          ClassMap: { Class1: { O: "Layout" }, Class2: { O: "Layout" } },
        }),
      )
      catalog.set(name("StructTreeRoot"), root)
      catalog.set(name("MarkInfo"), objects.obj({ Marked: true }))
    })

  it("stays for the pages that are there, and says nothing of the others", async () => {
    const picked = await pick(await withStructure(), [2])
    const content = contentOf(picked)
    expect(content).toContain("(Text of page 2)")
    expect(content).not.toContain("(Text of page 1)")
    expect(content).toContain("/S /TD")
    const root = picked.catalog.lookup(name("StructTreeRoot"), PDFDict)
    const tree = root.lookup(name("ParentTree"), PDFDict).lookup(name("Nums"), PDFArray)
    expect(String(tree.get(0))).toBe("1")
    expect(String(tree.lookup(1, PDFArray).lookup(0))).toContain("(Text of page 2)")
    // The looks of a class may lead to a font.
    expect(String(root.lookup(name("ClassMap"), PDFDict).keys())).toBe("/Class2")
  })
})

describe("words that the structure has about no page in particular", () => {
  it("don't stay either if they are in a file, such as that of a formula", async () => {
    const doc = await pdf(2, ({ catalog, context: objects }, [page]) => {
      const root = objects.nextRef()
      const element = (dict: object) =>
        objects.register(objects.obj({ Type: "StructElem", P: root, ...dict } as never))
      const text = element({ S: "P", Pg: page?.ref, K: 0 })
      const formula = objects.register(objects.stream("Secret", { Type: "EmbeddedFile" }))
      const file = element({ S: "Formula", AF: [{ Type: "Filespec", EF: { F: formula } }] })
      objects.assign(root, objects.obj({ Type: "StructTreeRoot", K: [text, file] }))
      catalog.set(name("StructTreeRoot"), root)
    })
    const content = contentOf(await pick(doc, [1]))
    expect(content).toContain("/S /P")
    expect(content).not.toContain("Secret")
  })

  it("don't stay, while an empty part without words does", async () => {
    const picked = await pickSample("structure-words.pdf", [1])
    const content = contentOf(picked)
    expect(content).not.toContain("SECRET")
    expect(content).toContain("/S /TD")
  })
})

describe("page numbers of the document's own", () => {
  it("stay with their pages", async () => {
    const doc = await pdf(6, ({ catalog, context: objects }) => {
      const nums = [0, { S: "r" }, 3, { S: "D", St: 10 }]
      catalog.set(name("PageLabels"), objects.obj({ Nums: nums as never }))
    })
    const picked = await pick(doc, [2, 3, 5, 6])
    const labels = picked.catalog.lookup(name("PageLabels"), PDFDict).lookup(name("Nums"), PDFArray)
    // ii, iii, 11, 12
    expect(String(labels).replace(/\s+/g, " ")).toBe("[ 0 << /S /r /St 2 >> 2 << /S /D /St 11 >> ]")
  })
})

describe("layers", () => {
  it("stay hidden if they were", async () => {
    const doc = await pdf(2, ({ catalog, context: objects }) => {
      const layer = objects.register(objects.obj({ Type: "OCG", Name: PDFString.of("Notes") }))
      catalog.set(name("OCProperties"), objects.obj({ OCGs: [layer], D: { OFF: [layer] } }))
    })
    const picked = await pick(doc, [1])
    const layers = picked.catalog.lookup(name("OCProperties"), PDFDict)
    expect(layers.lookup(name("D"), PDFDict).lookup(name("OFF"), PDFArray).size()).toBe(1)
  })
})

describe("attached files", () => {
  it("come along only if they are meant to", async () => {
    const doc = await pdf(2, (built) =>
      built.attach(new TextEncoder().encode("<invoice/>"), "invoice.xml"),
    )
    expect(contentOf(await pick(doc, [1], { attachments: true }))).toContain("<invoice/>")
    expect(contentOf(await pick(doc, [1], { attachments: false }))).not.toContain("<invoice/>")
  })
})

describe("a long document", () => {
  context("when each page links to the next", () => {
    // This is about long chains, not speed, and a busy computer needs a while for so many pages.
    it("is no problem", { timeout: 60_000 }, async () => {
      const doc = await pdf(3000, (_, pages) =>
        pages.slice(1).forEach((next, index) => {
          const page = pages[index]
          if (page) addLink(page, { Dest: [next.ref, "Fit"] })
        }),
      )
      const all = Array.from({ length: 2999 }, (_, index) => index + 2)
      expect((await pick(doc, all)).getPageCount()).toBe(2999)
    })
  })
})

describe("what a program keeps besides the pages", () => {
  it("doesn't come along, as it can show the pages that are gone", async () => {
    const content = contentOf(await pickSample("private-data.pdf", [1]))
    expect(content).not.toContain("SECRET")
    expect(content).not.toMatch(/PieceInfo|DPart|URLS|Thumbnails/)
    // The rest of the description stays, byte for byte.
    expect(content).toContain("<dc:title>Report \u00c5\u00bc</dc:title>")
  })

  it("doesn't come along with a pattern either", async () => {
    const doc = await pdf(1, ({ context: objects }, [page]) => {
      const data = objects.register(objects.stream("% SECRET"))
      const box = { BBox: [0, 0, 9, 9], XStep: 9, YStep: 9, Resources: {} }
      const kind = { PatternType: 1, PaintType: 1, TilingType: 1, ...box }
      const pattern = objects.stream("% PATTERN", { ...kind, PieceInfo: { Editor: data } })
      page?.node.set(name("Resources"), objects.obj({ Pattern: { P1: objects.register(pattern) } }))
      page?.node.set(name("Contents"), objects.register(objects.stream("/P1 scn")))
    })
    const content = contentOf(await pick(doc, [1]))
    expect(content).toContain("% PATTERN")
    expect(content).not.toContain("SECRET")
  })

  it("doesn't come along with a picture either", async () => {
    const doc = await pdf(1, ({ context: objects }, [page]) => {
      const data = objects.register(objects.stream("% SECRET"))
      const picture = { Type: "XObject", Subtype: "Image", Width: 1, Height: 1 }
      const image = objects.stream("% PICTURE", { ...picture, PieceInfo: { Editor: data } })
      page?.node.setXObject(name("Picture"), objects.register(image))
      page?.node.set(name("Contents"), objects.register(objects.stream("/Picture Do")))
    })
    const content = contentOf(await pick(doc, [1]))
    expect(content).toContain("% PICTURE")
    expect(content).not.toContain("SECRET")
  })
})

describe("the pages that weren't chosen", () => {
  type Target = (doc: PDFDocument) => PDFRef | undefined
  const targets: Record<string, Target> = {
    "the whole document": (doc) => doc.context.trailerInfo.Root as PDFRef,
    "all of its pages": (doc) => doc.catalog.get(name("Pages")) as PDFRef,
    "one of them": (doc) => doc.getPage(1).ref,
  }

  it.each(Object.entries(targets))(
    "don't come along if something on a page leads to %s, as a signature does",
    async (_, target) => {
      const doc = await pdf(3, (built, [page, second]) => {
        if (!page || !second) return
        addField(built, second, "name", "SECRET")
        const to = target(built)
        const signature = built.context.register(
          built.context.obj({ Type: "Other", Reference: [{ Type: "SigRef", Data: to as PDFRef }] }),
        )
        // In an array too, where it has a place.
        addLink(page, { PA: { Of: signature, All: [to] } })
        const outlines = built.context.obj({ Title: PDFString.of("SECRET") })
        built.catalog.set(name("Outlines"), built.context.register(outlines))
      })
      const picked = await pick(doc, [1])
      const content = contentOf(picked)
      expect(content).toContain("/SigRef")
      expect(content).not.toMatch(new RegExp(`${hex("Page 2")}|${hex("Page 3")}|SECRET`))
      expect(content.match(/\/Type \/Page\b/g)).toHaveLength(1)
      expect(content.match(/\/Type \/Catalog\b/g)).toHaveLength(1)
    },
  )
})
