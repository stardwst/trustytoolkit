import {
  PDFArray,
  PDFCatalog,
  PDFDict,
  PDFInvalidObject,
  PDFName,
  PDFPageLeaf,
  PDFPageTree,
  PDFRef,
  type PDFContext,
  type PDFDocument,
  type PDFObject,
} from "@cantoo/pdf-lib"

import { createDraft, refsIn } from "./edit.ts"
import { fieldsOf } from "./fields.ts"
import { separateFields } from "./in-place.ts"
import { labelsOf } from "./labels.ts"
import { outlineOf } from "./outline.ts"
import { createResources } from "./resources.ts"
import { structureOf } from "./structure.ts"
import { targetsOf } from "./targets.ts"

const name = PDFName.of

/** A page may have these from the group of pages it is in, which it leaves. */
const inherited = ["MediaBox", "CropBox", "Rotate"]

export type Options = {
  /** Whether files attached to the document, not to one of its pages, go along. */
  attachments: boolean
}

export type Picked = {
  file: PDFContext
  /**
   * Whether something of the pages that were left out may still be in it. That is so if a page's code
   * can't be read, as it then keeps all pictures and fonts that the document lists for it.
   */
  mayHoldMore: boolean
}

export type Picker = (pages: readonly number[], options: Options) => Picked

/** What leads to all pages, or is one. */
const isPageObject = (object: unknown) =>
  object instanceof PDFPageLeaf || object instanceof PDFPageTree || object instanceof PDFCatalog

const setOrDelete = (dict: PDFDict, key: string, value: PDFObject | undefined): void => {
  if (value === undefined) dict.delete(name(key))
  else dict.set(name(key), value)
}

/**
 * Makes documents that have only some of a document's pages, counted from 0 and in order.
 *
 * pdf-lib can copy pages into a new document, which leaves bookmarks, layers and links behind, or
 * remove them from one, which leaves what was on them in the file. Here a page keeps everything
 * that belongs to it, and nothing of any other page comes along.
 */
export const createPicker = (doc: PDFDocument): Picker => {
  const { catalog, context } = doc
  separateFields(doc)
  const sheets = doc.getPages().map(({ node, ref }) => ({ node, ref }))
  const targets = targetsOf(doc)
  const outline = outlineOf(doc, targets)
  const structure = structureOf(doc)
  const fields = fieldsOf(doc)
  const labels = labelsOf(doc)
  const resources = createResources(context)

  // One group of pages for all of them, in the place of the groups there were.
  const isKeptLink = (value: PDFObject, keeps: (page: PDFRef) => boolean): boolean => {
    const annotation = context.lookup(value)
    if (!(annotation instanceof PDFDict)) return false
    if (annotation.lookup(name("Subtype")) !== name("Link")) return true
    const page = targets.of(annotation)
    return page === undefined || keeps(page)
  }

  const owners = new Map<PDFRef, PDFRef>()
  sheets.forEach(({ node, ref }) =>
    node
      .Annots()
      ?.asArray()
      .forEach((value) => {
        if (value instanceof PDFRef) owners.set(value, ref)
      }),
  )

  return (pages, { attachments }) => {
    const picked = pages.flatMap((page) => sheets[page] ?? [])
    const kept = new Set(picked.map(({ ref }) => ref))
    const keeps = (page: PDFRef) => kept.has(page)
    const cut = new Set<PDFRef>()
    const shown = new Set<PDFRef>()
    const annotations = new Map<PDFRef, PDFObject[]>()
    picked.forEach(({ node, ref }) => {
      const all = node.Annots()?.asArray() ?? []
      const left = all.filter((value) => {
        const isKept = isKeptLink(value, keeps)
        if (value instanceof PDFRef) (isKept ? shown : cut).add(value)
        return isKept
      })
      annotations.set(ref, left)
    })

    let isUnclear = picked.some(({ node }) => {
      resources.of(node)
      return resources.isUnclear(node)
    })
    const draft = createDraft(context, kept, cut, (object) => {
      const shorter = resources.shorten(object)
      // What can't be read may lead to something that only other pages have.
      isUnclear ||=
        resources.isUnclear(object) ||
        (object instanceof PDFInvalidObject && refsIn(object).length > 0)
      return shorter
    })
    const form = fields.edit(draft, shown)
    const tags = structure.edit(draft, kept)

    const group = context.obj({ Type: "Pages", Count: picked.length })
    const groupRef = draft.add(group)
    group.set(name("Kids"), context.obj(picked.map(({ ref }) => ref)))
    picked.forEach(({ node, ref }) => {
      const page = draft.copy(node)
      inherited.forEach((key) => {
        setOrDelete(page, key, node.getInheritableAttribute(name(key)))
      })
      setOrDelete(page, "Resources", resources.of(node))
      const left = annotations.get(ref) ?? []
      setOrDelete(page, "Annots", left.length > 0 ? context.obj(left) : undefined)
      page.set(name("Parent"), groupRef)
      // An article that goes on from page to page, and the part of a print job that has the page.
      page.delete(name("B"))
      page.delete(name("DPart"))
      draft.change(ref, page)
    })

    const root = draft.copy(catalog)
    root.set(name("Pages"), groupRef)
    setOrDelete(root, "Outlines", outline(draft))
    setOrDelete(root, "PageLabels", labels(pages))
    const defaults = form.form?.get(name("DR"))
    if (defaults !== undefined) {
      form.form?.set(name("DR"), resources.ofForm(defaults, [...annotations.values()].flat()))
      isUnclear ||= resources.isUnclear(defaults)
    }
    setOrDelete(root, "AcroForm", form.form)
    setOrDelete(root, "StructTreeRoot", tags.root)
    if (tags.root === undefined) root.delete(name("MarkInfo"))
    // Articles and print jobs again, and what was kept of web pages the document was made from.
    ;["Threads", "DPartRoot", "SpiderInfo"].forEach((key) => root.delete(name(key)))

    const places = targets.named(keeps)
    setOrDelete(root, "Dests", places.dict)
    const names = catalog.lookupMaybe(name("Names"), PDFDict)
    if (names !== undefined) {
      const copy = draft.copy(names)
      setOrDelete(copy, "Dests", places.tree)
      // What leads to the parts of those web pages.
      copy.delete(name("IDS"))
      copy.delete(name("URLS"))
      if (!attachments) copy.delete(name("EmbeddedFiles"))
      root.set(name("Names"), copy)
    }
    if (!attachments) root.delete(name("AF"))

    // Where the document opens. Either a place or an action.
    const start = catalog.lookup(name("OpenAction"))
    const startPage =
      start instanceof PDFDict
        ? targets.of(start)
        : start instanceof PDFArray && start.size() > 0
          ? start.get(0)
          : undefined
    if (startPage instanceof PDFRef && !keeps(startPage)) root.delete(name("OpenAction"))

    // Asked for whatever leads there. Something on a page that stays, such as what a signature is
    // for, may lead to the source's catalog, and so to every page.
    const isGone = (ref: PDFRef): boolean => {
      if (ref === groupRef || shown.has(ref)) return false
      if (cut.has(ref) || form.isGone(ref) || tags.isGone(ref)) return true
      const owner = owners.get(ref)
      if (owner !== undefined && !kept.has(owner)) return true
      return (
        ref === context.trailerInfo.Root || (!kept.has(ref) && isPageObject(context.lookup(ref)))
      )
    }
    const file = draft.finish(draft.add(root), isGone)
    return { file, mayHoldMore: isUnclear && picked.length < sheets.length }
  }
}
