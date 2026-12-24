import { PDFArray, PDFDict, PDFName, PDFRef, type PDFDocument } from "@cantoo/pdf-lib"

import { formOf } from "./form.ts"

const name = PDFName.of

const listIn = (dict: PDFDict | undefined, key: string): PDFArray | undefined => {
  const found = dict?.lookup(name(key))
  return found instanceof PDFArray ? found : undefined
}

const textOf = (dict: PDFDict, key: string): string => String(dict.lookup(name(key)))

/** A list of fields, and the field that they are parts of, by its reference if it has one. */
type Level = { list: PDFArray; holder?: PDFRef | PDFDict }

const levelsOf = (doc: PDFDocument): Level[] => {
  const top = listIn(formOf(doc), "Fields")
  const levels: Level[] = top === undefined ? [] : [{ list: top }]
  const seen = new Set<PDFArray>()
  // What is added on the way is looked at as well.
  for (const { list } of levels) {
    if (seen.has(list)) continue
    seen.add(list)
    for (const holder of list.asArray()) {
      if (!(holder instanceof PDFRef || holder instanceof PDFDict)) continue
      const field = doc.context.lookup(holder)
      const kids = field instanceof PDFDict ? listIn(field, "Kids") : undefined
      if (kids !== undefined && !seen.has(kids)) levels.push({ list: kids, holder })
    }
  }
  return levels
}

const isInPlace = (entry: unknown): entry is PDFDict => entry instanceof PDFDict

/**
 * Makes an object of each field that is written in place, so that a form and a page can both lead to
 * it. Before that each has a copy, and nothing says that they are the same field.
 */
export const separateFields = (doc: PDFDocument): void => {
  const levels = levelsOf(doc)
  if (!levels.some(({ list }) => list.asArray().some(isInPlace))) return

  /** What pages show, by its place on a page. */
  const shown = new Map<string, { ref: PDFRef; dict: PDFDict }[]>()
  for (const { node } of doc.getPages()) {
    const annotations = listIn(node, "Annots")
    annotations?.asArray().forEach((dict, index) => {
      if (!isInPlace(dict) || dict.lookup(name("Subtype")) !== name("Widget")) return
      const ref = doc.context.register(dict)
      annotations.set(index, ref)
      const place = textOf(dict, "Rect")
      shown.set(place, [...(shown.get(place) ?? []), { ref, dict }])
    })
  }

  /** The copy on a page: in the same place, and with the same name if it says one. */
  const copyOf = (field: PDFDict): PDFRef | undefined => {
    const copies = shown.get(textOf(field, "Rect")) ?? []
    const index = copies.findIndex(
      ({ dict }) => !dict.has(name("T")) || textOf(dict, "T") === textOf(field, "T"),
    )
    const [copy] = index === -1 ? [] : copies.splice(index, 1)
    if (copy === undefined) return undefined
    field.entries().forEach(([key, value]) => {
      if (!copy.dict.has(key)) copy.dict.set(key, value)
    })
    return copy.ref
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
