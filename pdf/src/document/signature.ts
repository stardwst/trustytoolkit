import { PDFArray, PDFDict, PDFName, PDFNumber, type PDFDocument } from "@cantoo/pdf-lib"

import { appearanceOf, dictionariesIn, formOf } from "./form.ts"

const name = PDFName.of

/** An annotation's flags: it is printed, and people can't change or move it by accident. */
const fixed = 4 | 64 | 128

/** A field, with what it says itself or has from the field that it is a part of. */
type Field = {
  dict: PDFDict
  above: Field | undefined
  type: unknown
  value: unknown
  title: unknown
}

// Nothing here expects an entry to be of the right type, as a damaged field must not stop a tool.

const listIn = (dict: PDFDict | undefined, key: string): PDFArray | undefined => {
  const found = dict?.lookup(name(key))
  return found instanceof PDFArray ? found : undefined
}

/** What an annotation is a part of, the outermost first, and the annotation itself. */
const lineOf = (annotation: PDFDict): PDFDict[] => {
  const line = new Set<PDFDict>()
  let next: unknown = annotation
  while (next instanceof PDFDict && !line.has(next)) {
    line.add(next)
    next = next.lookup(name("Parent"))
  }
  return [...line].toReversed()
}

/**
 * Every field, each after the one that it is a part of. Most are found from the form. One that the
 * form doesn't list, or not all of, is found from the page that shows it.
 *
 * A field that is written in place is there twice: in the form, and once more on its page.
 */
const fieldsOf = (doc: PDFDocument): Field[] => {
  const found = new Map<PDFDict, Field>()
  const walk = (dicts: PDFDict[], above?: Field): void => {
    const open = dicts.map((dict) => ({ dict, above }))
    while (open.length > 0) {
      const next = open.pop()
      if (next === undefined || found.has(next.dict)) continue
      const { dict } = next
      const type = dict.lookup(name("FT")) ?? next.above?.type
      const value = dict.lookup(name("V")) ?? next.above?.value
      const title = dict.lookup(name("T")) ?? next.above?.title
      const field = { dict, above: next.above, type, value, title }
      found.set(dict, field)
      dictionariesIn(listIn(dict, "Kids")).forEach((kid) => open.push({ dict: kid, above: field }))
    }
  }
  walk(dictionariesIn(listIn(formOf(doc), "Fields")))
  for (const { node } of doc.getPages()) {
    for (const annotation of dictionariesIn(listIn(node, "Annots"))) {
      if (found.has(annotation)) continue
      let above: Field | undefined
      for (const dict of lineOf(annotation)) {
        walk([dict], above)
        above = found.get(dict)
      }
    }
  }
  return [...found.values()]
}

const isSignature = ({ type }: Field): boolean => type === name("Sig")

/** An empty field waits for a signature. One whose type is damaged is known by what a signature has. */
const isFilled = (field: Field): boolean =>
  field.value instanceof PDFDict &&
  (isSignature(field) || (!(field.type instanceof PDFName) && field.value.has(name("ByteRange"))))

/** What a field has in common with its copy, if it is written in place. */
const placeOf = ({ dict, title }: Field): string | undefined => {
  const box = dict.lookup(name("Rect"))
  return title === undefined || box === undefined ? undefined : `${title} ${box}`
}

/** The fields that have been signed. One that is written in place may be so in only one copy. */
const signedIn = (fields: readonly Field[]): ReadonlySet<Field> => {
  const places = new Set(fields.filter(isFilled).map(placeOf))
  places.delete(undefined)
  return new Set(
    fields.filter((field) => isFilled(field) || (isSignature(field) && places.has(placeOf(field)))),
  )
}

const permissionsOf = ({ catalog }: PDFDocument): PDFDict | undefined => {
  const found = catalog.lookup(name("Perms"))
  return found instanceof PDFDict ? found : undefined
}

/** The fields that have been signed, along with where they are shown. */
export const signedFieldsOf = (doc: PDFDocument): ReadonlySet<PDFDict> =>
  new Set(
    fieldsOf(doc)
      .filter(isFilled)
      .map(({ dict }) => dict),
  )

/** Whether a document has a digital signature, which a change to the document breaks. */
export const isSigned = (doc: PDFDocument): boolean =>
  fieldsOf(doc).some(isFilled) ||
  // What an author allows people to change is signed too, and may be in no field.
  permissionsOf(doc)?.lookup(name("DocMDP")) instanceof PDFDict

/** Whether a document has a field that waits for a signature. */
export const isUnsigned = (doc: PDFDocument): boolean => {
  const fields = fieldsOf(doc).filter(isSignature)
  const signed = signedIn(fields)
  const groups = new Set(fields.map(({ above }) => above))
  return fields.some((field) => !signed.has(field) && !groups.has(field))
}

/**
 * Whether Adobe's software has unlocked features of Adobe Reader for this file, such as saving a
 * filled-in form. Reader switches them off once the file has been changed by another program.
 */
export const hasUsageRights = (doc: PDFDocument): boolean => {
  const rights = permissionsOf(doc)
  return rights !== undefined && (rights.has(name("UR3")) || rights.has(name("UR")))
}

/** Leaves nothing in a field that says it is one. What it looks like stays. */
const strip = (field: PDFDict): void => {
  for (const key of ["FT", "V", "T", "TU", "Ff", "Parent", "Kids", "Lock", "SV", "MK", "A", "AA"]) {
    field.delete(name(key))
  }
}

const toStamp = (widget: PDFDict): void => {
  const flags = widget.lookup(name("F"))
  widget.set(name("Subtype"), name("Stamp"))
  widget.set(name("F"), PDFNumber.of((flags instanceof PDFNumber ? flags.asNumber() : 0) | fixed))
}

/**
 * Takes signatures out of a document that is about to change. They would no longer be valid, and
 * readers would warn about them. What they look like stays, as a picture on the page.
 */
export const unsign = (doc: PDFDocument): void => {
  const fields = fieldsOf(doc)
  const filled = fields.filter(isFilled)
  const permissions = permissionsOf(doc)?.values() ?? []
  // Who signed is in here, and something else may lead there too.
  ;[...filled.map(({ value }) => value), ...permissions.map((ref) => doc.context.lookup(ref))]
    .filter((signature) => signature instanceof PDFDict)
    .forEach((signature) => signature.keys().forEach((key) => signature.delete(key)))
  // What a signature allowed people to change, what Adobe Reader was allowed to do, and what proves
  // that a signature was valid.
  doc.catalog.delete(name("Perms"))
  doc.catalog.delete(name("DSS"))
  if (filled.length === 0) return

  const gone = new Set<PDFDict>()
  /** Takes what is gone out of a list. */
  const shorten = (holder: PDFDict | undefined, key: string): void => {
    const list = listIn(holder, key)
    const left = list?.asArray().filter((_, index) => !gone.has(list.lookup(index) as PDFDict))
    if (left && left.length < (list?.size() ?? 0)) holder?.set(name(key), doc.context.obj(left))
  }

  const signed = signedIn(fields)
  const lessened = new Set<Field>()
  // The parts of a field before the field.
  for (const field of fields.toReversed()) {
    const { dict, above, type } = field
    shorten(dict, "Kids")
    const isEmpty = (listIn(dict, "Kids")?.size() ?? 0) === 0
    const isLeftOver = lessened.has(field) && (type === undefined || isSignature(field))
    if (isEmpty && (signed.has(field) || isLeftOver)) {
      gone.add(dict)
      if (above !== undefined) lessened.add(above)
    } else if (signed.has(field)) {
      // A field of another type is a part of it.
      for (const key of ["FT", "V", "Lock", "SV"]) dict.delete(name(key))
    }
  }
  const form = formOf(doc)
  shorten(form, "Fields")
  // The order in which fields are calculated.
  shorten(form, "CO")
  form?.delete(name("SigFlags"))

  const drawn = [...gone].filter((dict) => appearanceOf(dict) !== undefined)
  // Something else may lead to them, such as the text for screen readers.
  gone.forEach(strip)
  drawn.forEach(toStamp)
  drawn.forEach((dict) => gone.delete(dict))
  doc.getPages().forEach(({ node }) => shorten(node, "Annots"))
}
