import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFRef,
  PDFString,
  type PDFDocument,
} from "@cantoo/pdf-lib"

import { formOf } from "./form.ts"

const name = PDFName.of

const listIn = (dict: PDFDict | undefined, key: string): PDFArray | undefined => {
  const found = dict?.lookup(name(key))
  return found instanceof PDFArray ? found : undefined
}

const ownName = (dict: PDFDict): string | undefined => {
  const found = dict.lookup(name("T"))
  return found instanceof PDFString || found instanceof PDFHexString
    ? found.decodeText()
    : undefined
}

const join = (above: string, own: string | undefined): string =>
  [above, own].filter(Boolean).join(".")

/** A field's name, along with those of the fields that it says it is a part of. */
const fullName = (field: PDFDict): string => {
  const seen = new Set<PDFDict>()
  let whole = ""
  let next: unknown = field
  while (next instanceof PDFDict && !seen.has(next)) {
    seen.add(next)
    whole = join(ownName(next) ?? "", whole)
    next = next.lookup(name("Parent"))
  }
  return whole
}

/**
 * A list of fields, and the field that they are parts of, by its reference if it has one. `title` is
 * the full name of that field.
 */
type Level = { list: PDFArray; holder?: PDFRef | PDFDict; title: string }

const levelsOf = (doc: PDFDocument): Level[] => {
  const top = listIn(formOf(doc), "Fields")
  const levels: Level[] = top === undefined ? [] : [{ list: top, title: "" }]
  const seen = new Set<PDFArray>()
  // What is added on the way is looked at as well.
  for (const { list, title } of levels) {
    if (seen.has(list)) continue
    seen.add(list)
    for (const holder of list.asArray()) {
      if (!(holder instanceof PDFRef || holder instanceof PDFDict)) continue
      const field = doc.context.lookup(holder)
      if (!(field instanceof PDFDict)) continue
      const kids = listIn(field, "Kids")
      if (kids === undefined || seen.has(kids)) continue
      levels.push({ list: kids, holder, title: join(title, ownName(field)) })
    }
  }
  return levels
}

/** What a page shows. `text` is all that it says. */
type Widget = { dict: PDFDict; isInPlace: boolean; text: string }

const isInPlace = (entry: unknown): entry is PDFDict => entry instanceof PDFDict

/** All that a field or a copy of it says, but for what it is a part of, which one may leave out. */
const textOf = (dict: PDFDict): string =>
  dict
    .entries()
    .filter(([key]) => key !== name("Parent"))
    .map(([key, value]) => `${key} ${value}`)
    .toSorted()
    .join("\n")

const keyOf = (own: string | undefined): string => (own === undefined ? "nameless" : `own ${own}`)

/** What pages show, to be found by the box, the page and the name. */
const shownIn = (doc: PDFDocument, listed: ReadonlySet<unknown>) => {
  const widgets = new Map<string, Widget[]>()
  const pages = new Set<PDFRef>()
  const seen = new Set<PDFDict>()
  const add = (key: string, widget: Widget): void => {
    const others = widgets.get(key)
    if (others === undefined) widgets.set(key, [widget])
    else others.push(widget)
  }
  for (const { node, ref } of doc.getPages()) {
    pages.add(ref)
    const annotations = listIn(node, "Annots")
    annotations?.asArray().forEach((entry, index) => {
      const dict = annotations.lookup(index)
      if (!(dict instanceof PDFDict) || listed.has(dict) || seen.has(dict)) return
      if (dict.lookup(name("Subtype")) !== name("Widget")) return
      seen.add(dict)
      const own = ownName(dict)
      const title =
        dict.lookup(name("Parent")) instanceof PDFDict ? `full ${fullName(dict)}` : keyOf(own)
      const box = dict.lookup(name("Rect"))
      const widget = { dict, isInPlace: isInPlace(entry), text: textOf(dict) }
      add(`${box} ${ref} ${title}`, widget)
      add(`${box} any ${title}`, widget)
    })
  }

  return (field: PDFDict, title: string, isFieldInPlace: boolean): PDFDict | undefined => {
    const box = field.lookup(name("Rect"))
    if (box === undefined) return undefined
    const said = field.get(name("P"))
    const page = said instanceof PDFRef && pages.has(said) ? said : undefined
    const at = (key: string): Widget[] => widgets.get(`${box} ${page ?? "any"} ${key}`) ?? []
    const text = textOf(field)
    const own = ownName(field)
    // The box alone proves nothing, as many pages may have a field in the same place.
    const nameless = at(keyOf(undefined)).filter(
      (widget) => page !== undefined || widget.text === text,
    )
    const fits = [...at(`full ${title}`), ...(own === undefined ? [] : at(keyOf(own))), ...nameless]
      // Two objects are two fields.
      .filter((widget) => isFieldInPlace || widget.isInPlace)
    const [only, ...others] = fits
    if (others.length === 0) return only?.dict
    const [same, ...more] = fits.filter((widget) => widget.text === text)
    return more.length === 0 ? same?.dict : undefined
  }
}

/**
 * The fields of a form that a page shows as a copy, each with that copy. A field that is written in
 * place, and not as an object of its own, is there twice: in the form, and once more on its page.
 * Nothing says that they are the same field, so they have to agree on the page, the box and the name.
 * Where several do, none is taken, as it could be the field of another page.
 */
export const copiesOf = (doc: PDFDocument): ReadonlyMap<PDFDict, PDFDict> => {
  const levels = levelsOf(doc)
  const listed = new Set(
    levels.flatMap(({ list }) => list.asArray().map((_, at) => list.lookup(at))),
  )
  const find = shownIn(doc, listed)
  const copies = new Map<PDFDict, PDFDict>()
  const fieldOf = new Map<PDFDict, PDFDict | undefined>()
  for (const { list, title } of levels) {
    list.asArray().forEach((entry, index) => {
      const field = list.lookup(index)
      if (!(field instanceof PDFDict) || copies.has(field)) return
      const copy = find(field, join(title, ownName(field)), isInPlace(entry))
      if (copy === undefined) return
      const isTaken = fieldOf.has(copy)
      const other = fieldOf.get(copy)
      if (other !== undefined) copies.delete(other)
      fieldOf.set(copy, isTaken ? undefined : field)
      if (!isTaken) copies.set(field, copy)
    })
  }
  return copies
}

/**
 * Makes an object of each field that is written in place, so that a form and a page can both lead to
 * it.
 */
export const separateFields = (doc: PDFDocument): void => {
  const levels = levelsOf(doc)
  if (!levels.some(({ list }) => list.asArray().some(isInPlace))) return

  const copies = copiesOf(doc)
  const shown = new Map<PDFDict, PDFRef>()
  for (const { node } of doc.getPages()) {
    const annotations = listIn(node, "Annots")
    annotations?.asArray().forEach((entry, index) => {
      const dict = annotations.lookup(index)
      if (!(dict instanceof PDFDict) || dict.lookup(name("Subtype")) !== name("Widget")) return
      const ref = entry instanceof PDFRef ? entry : doc.context.register(dict)
      annotations.set(index, ref)
      shown.set(dict, ref)
    })
  }

  /** The object that a page shows, with what only the form says about it. */
  const copyOf = (field: PDFDict): PDFRef | undefined => {
    const copy = copies.get(field)
    if (copy === undefined) return undefined
    field.entries().forEach(([key, value]) => {
      if (!copy.has(key)) copy.set(key, value)
    })
    return shown.get(copy)
  }

  const refs = new Map<PDFDict, PDFRef>()
  for (const { list, holder } of levels) {
    list.asArray().forEach((entry, index) => {
      if (!isInPlace(entry)) return
      const ref = copyOf(entry) ?? doc.context.register(entry)
      refs.set(entry, ref)
      list.set(index, ref)
      const parent = holder instanceof PDFDict ? refs.get(holder) : holder
      if (parent !== undefined) doc.context.lookup(ref, PDFDict).set(name("Parent"), parent)
    })
  }
}
