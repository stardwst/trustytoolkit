import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFStream,
  PDFString,
  type PDFPage,
  type PDFRef,
} from "@cantoo/pdf-lib"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { contentOf, forTwo, hex, load, pdf, sign } from "./fixtures.ts"
import { hasUsageRights, isSigned, isUnsigned, unsign } from "./signature.ts"
import { write } from "./write.ts"

const name = PDFName.of

const signed = (): Promise<PDFDocument> => pdf(1, (doc, [page]) => page && sign(doc, page, "Ann"))

/** Signs a page, and has `place` say where the field and what shows it are written. */
const signedInPlace = (
  place: (doc: PDFDocument, field: PDFDict) => { fields: unknown[]; annotations: unknown[] },
): Promise<PDFDocument> =>
  pdf(1, (doc, [page]) => {
    if (page === undefined) return
    sign(doc, page, "Ann")
    const field = page.node.Annots()?.lookup(0) as PDFDict
    const { fields, annotations } = place(doc, field)
    doc.catalog.getAcroForm()?.dict.set(name("Fields"), doc.context.obj(fields as never))
    page.node.set(name("Annots"), doc.context.obj(annotations as never))
  })

const inPlace: Record<string, Parameters<typeof signedInPlace>[0]> = {
  "in the form and on the page": (_, field) => ({
    fields: [field.clone()],
    annotations: [field.clone()],
  }),
  "in the form, with an object that shows it": (doc, field) => {
    const widget = field.clone()
    for (const key of ["FT", "V", "T"]) widget.delete(name(key))
    const ref = doc.context.register(widget)
    const whole = field.clone()
    for (const key of ["Subtype", "AP", "Rect"]) whole.delete(name(key))
    whole.set(name("Kids"), doc.context.obj([ref]))
    return { fields: [whole], annotations: [ref] }
  },
  "in a field that says what it is": (doc, field) => {
    const whole = doc.context.register(
      doc.context.obj({ FT: "Sig", T: field.get(name("T")), V: field.get(name("V")) }),
    )
    const widget = field.clone()
    for (const key of ["FT", "V", "T"]) widget.delete(name(key))
    widget.set(name("Parent"), whole)
    doc.context.lookup(whole, PDFDict).set(name("Kids"), doc.context.obj([widget]))
    return { fields: [whole], annotations: [widget.clone()] }
  },
  "in the field that it is a part of": (doc, field) => ({
    fields: [doc.context.register(doc.context.obj({ Kids: [field.clone()] }))],
    annotations: [field.clone()],
  }),
}

describe("taking a signature out", () => {
  it("leaves its picture on the page, and nothing that readers would check", async () => {
    const doc = await signed()
    doc.catalog.set(name("Perms"), doc.context.obj({}))
    expect(isSigned(doc)).toBe(true)
    unsign(doc)
    expect(isSigned(doc)).toBe(false)
    expect(doc.catalog.has(name("Perms"))).toBe(false)
    const annotation = String(doc.getPage(0).node.Annots()?.lookup(0))
    expect(annotation).toContain("/Subtype /Stamp")
    expect(annotation).toContain("/AP")
    expect(annotation).not.toMatch(/\/V |\/FT/)
  })

  it("leaves a document alone that isn't signed", async () => {
    const doc = await pdf(1, (built, [page]) => page && sign(built, page))
    const before = String(doc.catalog.getAcroForm()?.dict)
    unsign(doc)
    expect(String(doc.catalog.getAcroForm()?.dict)).toBe(before)
  })

  context("when a signature is written in place, and not as an object of its own", () => {
    it.each(Object.keys(inPlace))("finds one that is %s, and takes it out", async (where) => {
      const doc = await signedInPlace(inPlace[where]!)
      expect(isSigned(doc)).toBe(true)
      unsign(doc)
      expect(isSigned(doc)).toBe(false)
      expect(String(doc.catalog.getAcroForm()?.dict.lookup(name("Fields")))).not.toContain("/V")
      const annotation = String(doc.getPage(0).node.Annots()?.lookup(0))
      expect(annotation).toContain("/Subtype /Stamp")
      expect(annotation).toContain("/AP")
      expect(annotation).not.toMatch(/\/V |\/FT|\/Parent/)
    })
  })

  context("when an entry of a field is of the wrong type", () => {
    const wrong = [3, PDFString.of("x"), [3], { A: 3 }, null]
    const entries = ["AP", "F", "FT", "Kids", "Parent", "Rect", "T", "V"]
    const shapes = {
      ...inPlace,
      "an object of its own": (doc, field) => {
        const ref = doc.context.register(field)
        return { fields: [ref], annotations: [ref] }
      },
    } satisfies typeof inPlace

    describe.each(Object.entries(shapes))("and the field is %s", (_, place) => {
      it.each(entries)("doesn't fail over its /%s", async (key) => {
        const docs = wrong.map((value) =>
          signedInPlace((built, field) => {
            field.set(name(key), built.context.obj(value as never))
            return place(built, field)
          }),
        )
        for (const doc of await Promise.all(docs)) expect(() => unsign(doc)).not.toThrow()
      })
    })
  })

  /** What a signed page can be made of. `look` is what shows the field on the page, and no field. */
  type Parts = { page: PDFPage; look: PDFDict; signature: PDFRef; of: (entries: object) => PDFDict }

  const arranged = (arrange: (doc: PDFDocument, parts: Parts) => void): Promise<PDFDocument> =>
    pdf(2, (doc, [page]) => {
      if (page === undefined) return
      sign(doc, page)
      const look = page.node.Annots()?.lookup(0, PDFDict).clone() as PDFDict
      for (const key of ["FT", "T"]) look.delete(name(key))
      page.node.delete(name("Annots"))
      doc.catalog.delete(name("AcroForm"))
      const of = (entries: object) => doc.context.obj(entries as never) as unknown as PDFDict
      const signature = doc.context.register(
        of({
          Type: "Sig",
          Filter: "Adobe.PPKLite",
          Name: PDFString.of("Ann"),
          ByteRange: [0, 1, 2, 3],
          Contents: PDFHexString.of("00"),
        }),
      )
      arrange(doc, { page, look, signature, of })
    })

  const withEntries = (dict: PDFDict, entries: PDFDict): PDFDict => {
    const copy = dict.clone()
    entries.entries().forEach(([key, value]) => copy.set(key, value))
    return copy
  }

  const formWith = (doc: PDFDocument, ...fields: (PDFDict | PDFRef)[]): void =>
    doc.catalog.set(name("AcroForm"), doc.context.obj({ Fields: fields, SigFlags: 3 }))

  const show = (page: PDFPage, ...annotations: (PDFDict | PDFRef)[]): void =>
    page.node.set(name("Annots"), page.doc.context.obj(annotations))

  /** Everything that a reader can get to in a document. */
  const reachable = async (doc: PDFDocument): Promise<string> =>
    contentOf(await load(await write(doc.context)))

  const arrangements: Record<string, Parameters<typeof arranged>[0]> = {
    "on a page, but not in the form": (doc, { page, look, signature, of }) => {
      show(page, doc.context.register(withEntries(look, of({ FT: "Sig", V: signature }))))
      formWith(doc)
    },
    "on a page of a file without a form": (doc, { page, look, signature, of }) => {
      show(page, doc.context.register(withEntries(look, of({ FT: "Sig", V: signature }))))
    },
    "in a part that its field doesn't list": (doc, { page, look, signature, of }) => {
      const field = doc.context.register(of({ FT: "Sig", Kids: [] }))
      show(page, doc.context.register(withEntries(look, of({ Parent: field, V: signature }))))
      formWith(doc, field)
    },
    "only in the page's copy of a field": (doc, { page, look, signature, of }) => {
      look.set(name("T"), PDFString.of("a"))
      show(page, withEntries(look, of({ FT: "Sig", V: signature })))
      formWith(doc, withEntries(look, of({ FT: "Sig" })))
    },
    "in a part that doesn't say which field it is of": (doc, { page, look, signature, of }) => {
      const part = doc.context.register(withEntries(look, of({ V: signature })))
      show(page, part)
      formWith(doc, doc.context.register(of({ FT: "Sig", Kids: [part] })))
    },
    "in groups that are written in place": (doc, { page, look, signature, of }) => {
      const field = withEntries(look, of({ FT: "Sig", V: signature }))
      show(page, field.clone())
      formWith(doc, of({ T: PDFString.of("a"), Kids: [of({ Kids: [field] })] }))
    },
    "in a part that isn't drawn": (doc, { page, look, signature, of }) => {
      look.delete(name("AP"))
      const part = doc.context.register(withEntries(look, of({ FT: "Sig", V: signature })))
      show(page, part)
      formWith(doc, doc.context.register(of({ T: PDFString.of("a"), Kids: [part] })))
    },
    "in a field that something else leads to": (doc, { page, look, signature, of }) => {
      look.delete(name("AP"))
      const field = doc.context.register(withEntries(look, of({ FT: "Sig", V: signature })))
      show(page, field)
      formWith(doc, field)
      doc.catalog.getAcroForm()?.dict.set(name("CO"), doc.context.obj([field]))
      doc.catalog.set(name("StructTreeRoot"), of({ K: { Type: "OBJR", Obj: field } }))
    },
    "in a field that doesn't say what it is": (doc, { page, look, signature, of }) => {
      const field = doc.context.register(withEntries(look, of({ V: signature })))
      show(page, field)
      formWith(doc, field)
    },
    "in a group with a part that has a wrong value": (doc, { page, look, signature, of }) => {
      const part = withEntries(look, of({ V: [1], Kids: [1] }))
      const field = doc.context.register(of({ FT: "Sig", V: signature, Kids: [part] }))
      show(page, part)
      formWith(doc, field)
    },
    "in a field, and that something else leads to": (doc, { page, look, signature, of }) => {
      const drawn = look.lookup(name("AP"), PDFDict).lookup(name("N"), PDFStream)
      drawn.dict.set(name("PieceInfo"), of({ App: { Private: signature } }))
      const field = doc.context.register(withEntries(look, of({ FT: "Sig", V: signature })))
      show(page, field)
      formWith(doc, field)
      doc.catalog.set(name("Other"), doc.context.obj([signature]))
    },
    "in a group whose part says what it is": (doc, { page, look, signature, of }) => {
      const part = doc.context.register(withEntries(look, of({ FT: "Sig" })))
      const text = doc.context.register(of({ FT: "Tx", T: PDFString.of("b") }))
      show(page, part)
      formWith(doc, doc.context.register(of({ V: signature, Kids: [part, text] })))
    },
    "in a field that is a part of itself": (doc, { page, look, signature, of }) => {
      const field = doc.context.register(withEntries(look, of({ FT: "Sig", V: signature })))
      doc.context.lookup(field, PDFDict).set(name("Kids"), doc.context.obj([field]))
      show(page, field)
      formWith(doc, field)
    },
    "on a page that nobody sees": (doc, { look, signature, of }) => {
      const field = doc.context.register(withEntries(look, of({ FT: "Sig", V: signature })))
      const sheet = doc.context.register(of({ Type: "Template", Annots: [field] }))
      const list = { Names: [PDFString.of("a"), sheet] }
      doc.catalog.set(name("Names"), of({ Templates: list }))
    },
    "in no field, but in what its author allows": (doc, { signature, of }) => {
      doc.catalog.set(name("Perms"), of({ DocMDP: signature }))
    },
  }

  context("when a form doesn't lead to a signature as it should", () => {
    it.each(Object.entries(arrangements))("finds it %s, and takes it out", async (_, arrange) => {
      const doc = await arranged(arrange)
      expect(await reachable(doc)).toContain("(Ann)")
      expect(isSigned(doc)).toBe(true)
      expect(isUnsigned(doc)).toBe(false)
      unsign(doc)
      expect(isSigned(doc)).toBe(false)
      const left = await reachable(doc)
      expect(left).not.toContain("(Ann)")
      expect(left).not.toMatch(/\/FT \/Sig|\/Perms|\/Kids \[ \]\n\/T|\/SigFlags/)
    })
  })

  context("when what a signature looks like depends on its state", () => {
    it("keeps that on the page", async () => {
      const doc = await arranged((built, { page, look, signature, of }) => {
        const drawn = look.lookup(name("AP"), PDFDict).get(name("N"))
        look.set(name("AP"), of({ N: { On: drawn } }))
        look.set(name("AS"), name("On"))
        const field = built.context.register(withEntries(look, of({ FT: "Sig", V: signature })))
        show(page, field)
        formWith(built, field)
      })
      unsign(doc)
      const stamp = String(doc.getPage(0).node.Annots()?.lookup(0))
      expect(stamp).toContain("/Subtype /Stamp")
      expect(stamp).toMatch(/\/On \d+ 0 R/)
    })
  })

  context("when a field that is a part of itself is signed", () => {
    it("keeps what it looks like on the page", async () => {
      const doc = await arranged(arrangements["in a field that is a part of itself"]!)
      unsign(doc)
      const stamp = String(doc.getPage(0).node.Annots()?.lookup(0))
      expect(stamp).toContain("/Subtype /Stamp")
      expect(stamp).not.toContain("/Kids")
    })
  })

  context("when only the text for screen readers leads to a signature", () => {
    it("finds it, and takes out who signed", async () => {
      const doc = await arranged((built, { look, signature, of }) => {
        const field = built.context.register(withEntries(look, of({ FT: "Sig", V: signature })))
        built.catalog.set(name("StructTreeRoot"), of({ K: { Type: "OBJR", Obj: field } }))
      })
      expect(isSigned(doc)).toBe(true)
      unsign(doc)
      expect(isSigned(doc)).toBe(false)
      expect(await reachable(doc)).not.toContain("(Ann)")
    })
  })

  context("when a signature that nothing leads to is left from before", () => {
    it("doesn't call the document signed", async () => {
      const doc = await arranged(() => {})
      expect(contentOf(doc)).toContain("(Ann)")
      expect(isSigned(doc)).toBe(false)
    })
  })

  context("when another person still has to sign, in a field of the same name and place", () => {
    it("leaves that field", async () => {
      const doc = await forTwo()
      expect([isSigned(doc), isUnsigned(doc)]).toEqual([true, true])
      unsign(doc)
      expect([isSigned(doc), isUnsigned(doc)]).toEqual([false, true])
      const saved = await load(await write(doc.context))
      expect(
        saved
          .getForm()
          .getFields()
          .map((field) => field.getName()),
      ).toEqual(["form1.Page2.signature"])
      const shown = saved.getPages().map(({ node }) => String(node.Annots()?.lookup(0)))
      expect(shown[0]).toContain("/Subtype /Stamp")
      expect(shown[1]).toContain("/Subtype /Widget")
    })
  })

  context("when a field that isn't signed has to do with one that could be", () => {
    it("leaves a place for a signature in a group that has a text", async () => {
      const doc = await arranged((built, { page, look, of }) => {
        const field = built.context.register(withEntries(look, of({ FT: "Sig" })))
        show(page, field)
        formWith(built, built.context.register(of({ V: PDFString.of("text"), Kids: [field] })))
      })
      expect(isSigned(doc)).toBe(false)
      expect(isUnsigned(doc)).toBe(true)
      unsign(doc)
      expect(isUnsigned(doc)).toBe(true)
    })

    it("leaves a text field in the form that is a part of a signed one", async () => {
      const doc = await arranged((built, { page, look, signature, of }) => {
        const text = built.context.register(
          withEntries(look, of({ FT: "Tx", V: PDFString.of("typed") })),
        )
        const field = of({ FT: "Sig", V: signature, T: PDFString.of("a"), Kids: [text] })
        show(page, text)
        formWith(built, built.context.register(field))
      })
      unsign(doc)
      const left = await reachable(doc)
      expect(left).toContain("(typed)")
      expect(left).not.toContain("(Ann)")
      expect(doc.catalog.getAcroForm()?.dict.lookup(name("Fields"), PDFArray).size()).toBe(1)
    })
  })

  context("when what should lead to a signature leads to something else", () => {
    type Target = (doc: PDFDocument, field: PDFRef) => PDFRef | undefined
    const targets: Record<string, Target> = {
      "a page": (doc) => doc.getPage(1).ref,
      "a page that has what a signature has": (doc) => {
        const { node, ref } = doc.getPage(1)
        node.set(name("ByteRange"), doc.context.obj([0, 1, 2, 3]))
        return ref
      },
      "the document": (doc) => doc.context.trailerInfo.Root as PDFRef,
      "the field itself": (_, field) => field,
      "what a page draws": (doc) => {
        const contents = doc.getPage(1).node.get(name("Contents"))
        return contents instanceof PDFArray ? (contents.get(0) as PDFRef) : (contents as PDFRef)
      },
      "the document's details": (doc) => doc.context.trailerInfo.Info as PDFRef,
    }
    const places: Record<string, (doc: PDFDocument, field: PDFRef, to: PDFRef) => void> = {
      "a field": (doc, field, to) => doc.context.lookup(field, PDFDict).set(name("V"), to),
      permissions: (doc, _, to) =>
        doc.catalog.set(name("Perms"), doc.context.obj({ DocMDP: to, UR3: to })),
    }
    const cases = Object.keys(places).flatMap((place) =>
      Object.keys(targets).map((target) => [target, place] as const),
    )

    it.each(cases)("keeps %s, which %s leads to", async (target, place) => {
      const doc = await pdf(2, async (made, [page]) => {
        if (page === undefined) return
        made.setTitle("Report")
        // What a page draws is an object only from then on.
        await made.flush()
        sign(made, page, "Ann")
        const field = page.node.Annots()?.get(0) as PDFRef
        const to = targets[target]?.(made, field)
        if (to !== undefined) places[place]?.(made, field, to)
      })
      unsign(doc)
      const saved = await load(await write(doc.context))
      expect(saved.getPageCount()).toBe(2)
      expect(saved.getTitle()).toBe("Report")
      expect(contentOf(saved)).toContain(hex("Page 2"))
      expect(saved.catalog.has(name("Perms"))).toBe(false)
      const look = saved.getPage(0).node.Annots()?.lookup(0, PDFDict)
      expect(look?.has(name("AP"))).toBe(true)
    })
  })

  context("when something that isn't a signature has a part of what one has", () => {
    const proof = PDFHexString.of("00")
    const parts = {
      "says that it is one": { Type: "Sig" },
      "says that it is one, and which program checks it": { Type: "Sig", Filter: "Adobe.PPKLite" },
      "says that it is one, and has a text": { Type: "Sig", Contents: proof },
      "says which bytes it is for": { ByteRange: [0, 1, 2, 3] },
      "says which bytes it is for, and has a text": { ByteRange: [0, 1, 2, 3], Contents: proof },
    }

    it.each(Object.entries(parts))("keeps what %s", async (_, part) => {
      const doc = await pdf(1, (made, [page]) => {
        const state = made.context.register(made.context.obj({ LW: 7, ...part } as never))
        page?.node.newExtGState("State", state)
      })
      expect(isSigned(doc)).toBe(false)
      unsign(doc)
      expect(contentOf(await load(await write(doc.context)))).toContain("/LW 7")
    })

    it.each([{ Type: "Sig" }, { ByteRange: [0, 1, 2, 3] }])(
      "keeps a compressed stream with everything that one has, and %j",
      async (part) => {
        const doc = await pdf(2, (made, [page]) => {
          const kept = made.context.flateStream("(KEPT) Tj", { ...part, Contents: proof } as never)
          page?.node.set(name("Contents"), made.context.register(kept))
        })
        expect(isSigned(doc)).toBe(false)
        unsign(doc)
        expect(contentOf(await load(await write(doc.context)))).toContain("(KEPT) Tj")
      },
    )
  })

  context("when what a signature allows leads to the document", () => {
    it("takes the signature out, and keeps the document", async () => {
      const doc = await signed()
      const field = doc.getPage(0).node.Annots()?.lookup(0, PDFDict)
      const signature = field?.get(name("V")) as PDFRef
      const { Root } = doc.context.trailerInfo
      const reference = { Type: "SigRef", TransformMethod: "FieldMDP", Data: Root }
      doc.context
        .lookup(signature, PDFDict)
        .set(name("Reference"), doc.context.obj([reference as never]))
      // A certification is led to twice.
      doc.catalog.set(name("Perms"), doc.context.obj({ DocMDP: signature }))
      unsign(doc)
      const saved = await load(await write(doc.context))
      expect(saved.getPageCount()).toBe(1)
      expect(contentOf(saved)).not.toMatch(/\(Ann\)|SigRef|\/Perms/)
    })
  })

  context("when a signature isn't shown everywhere", () => {
    const flags = { hidden: 2, printed: 4, "not shown on a screen": 32 | 4, "not printed": 0 }

    it.each(Object.entries(flags))("keeps one %s so", async (_, flag) => {
      const doc = await signed()
      const field = doc.getPage(0).node.Annots()?.lookup(0, PDFDict)
      field?.set(name("F"), PDFNumber.of(flag))
      unsign(doc)
      const stamp = doc.getPage(0).node.Annots()?.lookup(0, PDFDict)
      expect(stamp?.get(name("Subtype"))).toBe(name("Stamp"))
      const seen = 2 | 4 | 32
      expect((stamp?.lookup(name("F"), PDFNumber).asNumber() ?? 0) & seen).toBe(flag)
    })
  })

  context("when only Adobe Reader was given rights in a file", () => {
    it("doesn't call it signed, but takes them out", async () => {
      const doc = await arranged((built, { signature, of }) => {
        built.catalog.set(name("Perms"), of({ UR3: signature }))
      })
      expect(isSigned(doc)).toBe(false)
      expect(hasUsageRights(doc)).toBe(true)
      unsign(doc)
      expect(hasUsageRights(doc)).toBe(false)
      expect(await reachable(doc)).not.toContain("(Ann)")
    })
  })
})
