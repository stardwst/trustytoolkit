import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNull,
  PDFNumber,
  PDFStream,
  PDFString,
  type PDFDocument,
  type PDFObject,
} from "@cantoo/pdf-lib"

import { appearanceOf, dictionariesIn, formOf } from "./form.ts"
import { copiesOf } from "./in-place.ts"
import { liveOf } from "./renumber.ts"
import { entriesOf } from "./tree.ts"

const name = PDFName.of

/** An annotation's flags: people can't change or move it by accident. */
const fixed = 64 | 128

/** A field, with what it says itself or has from the field that it is a part of. */
type Field = {
  dict: PDFDict
  above: Field | undefined
  type: unknown
  /** What it is signed with. A field of another type has other values, which don't matter here. */
  value: PDFDict | undefined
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

/** The pages, and those that nobody sees, which a script can make pages of. */
const sheetsOf = (doc: PDFDocument): PDFDict[] => {
  const names = doc.catalog.lookup(name("Names"))
  const hidden = ["Pages", "Templates"].flatMap((key) => {
    const tree = names instanceof PDFDict ? names.lookup(name(key)) : undefined
    return tree instanceof PDFDict ? entriesOf(tree, "Names") : []
  })
  return [
    ...doc.getPages().map(({ node }) => node),
    ...hidden
      .map(([, sheet]) => doc.context.lookup(sheet))
      .filter((sheet) => sheet instanceof PDFDict),
  ]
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
      const own = dict.lookup(name("V"))
      const value = own instanceof PDFDict ? own : next.above?.value
      const field = { dict, above: next.above, type, value }
      found.set(dict, field)
      dictionariesIn(listIn(dict, "Kids")).forEach((kid) => open.push({ dict: kid, above: field }))
    }
  }
  walk(dictionariesIn(listIn(formOf(doc), "Fields")))
  for (const sheet of sheetsOf(doc)) {
    for (const annotation of dictionariesIn(listIn(sheet, "Annots"))) {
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
  field.value !== undefined &&
  (isSignature(field) || (!(field.type instanceof PDFName) && field.value.has(name("ByteRange"))))

/** The fields that have been signed. One that is written in place may be so in only one copy. */
const signedIn = (doc: PDFDocument, fields: readonly Field[]): ReadonlySet<Field> => {
  const filled = new Set(fields.filter(isFilled).map(({ dict }) => dict))
  const copies = filled.size === 0 ? [] : [...copiesOf(doc)]
  const signed = new Set([
    ...filled,
    ...copies.filter((pair) => pair.some((dict) => filled.has(dict))).flat(),
  ])
  return new Set(
    fields.filter((field) => isFilled(field) || (isSignature(field) && signed.has(field.dict))),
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

/**
 * Whether an object can't be anything but a signature. It has the proof, and says which program can
 * check it, and it says that it is a signature or which bytes it is for. In a damaged file something
 * else may have one of these, such as a page, which has to stay. A signature is never a stream.
 */
const isProof = (object: unknown): object is PDFDict => {
  if (!(object instanceof PDFDict)) return false
  if (["FT", "Subtype", "Kids"].some((key) => object.has(name(key)))) return false
  const proof = object.lookup(name("Contents"))
  if (!(proof instanceof PDFHexString || proof instanceof PDFString)) return false
  if (!(object.lookup(name("Filter")) instanceof PDFName)) return false
  const type = object.lookup(name("Type"))
  return type instanceof PDFName
    ? type === name("Sig") || type === name("DocTimeStamp")
    : object.lookup(name("ByteRange")) instanceof PDFArray
}

type Visit = (object: PDFDict | PDFArray, isOfStream: boolean) => void

/** Calls `visit` for everything in some objects that is written in place, and for themselves. */
const visitAll = (objects: PDFObject[], visit: Visit): void => {
  const open = [...objects]
  while (open.length > 0) {
    const next = open.pop()
    const isOfStream = next instanceof PDFStream
    const object = isOfStream ? next.dict : next
    if (!(object instanceof PDFDict || object instanceof PDFArray)) continue
    visit(object, isOfStream)
    const values = object instanceof PDFDict ? object.values() : object.asArray()
    values.forEach((value) => open.push(value))
  }
}

/** Whether there is a signature anywhere in a document, but for the one of Adobe Reader's rights. */
const holdsProof = (doc: PDFDocument): boolean => {
  const permissions = permissionsOf(doc)
  const rights = new Set(["UR3", "UR"].map((key) => permissions?.lookup(name(key))))
  const isIn = (objects: PDFObject[]): boolean => {
    let isFound = false
    visitAll(objects, (object, isOfStream) => {
      isFound ||= !isOfStream && isProof(object) && !rights.has(object)
    })
    return isFound
  }
  // Most files have none. One that nothing leads to was taken out before.
  return (
    isIn(doc.context.enumerateIndirectObjects().map(([, object]) => object)) &&
    isIn(liveOf(doc.context).map(([, object]) => object))
  )
}

/** Takes out what leads to a signature, wherever that is. */
const dropProofs = ({ context }: PDFDocument): void => {
  const objects = context.enumerateIndirectObjects().map(([, object]) => object)
  visitAll(objects, (object) => {
    if (object instanceof PDFDict) {
      object.entries().forEach(([key, value]) => {
        if (isProof(context.lookup(value))) object.delete(key)
      })
      return
    }
    // An array's values have their places.
    object.asArray().forEach((value, index) => {
      if (isProof(context.lookup(value))) object.set(index, PDFNull)
    })
  })
}

/** Whether a document has a digital signature, which a change to the document breaks. */
export const isSigned = (doc: PDFDocument): boolean =>
  fieldsOf(doc).some(isFilled) ||
  // What an author allows people to change is signed too, and may be in no field.
  permissionsOf(doc)?.lookup(name("DocMDP")) instanceof PDFDict ||
  // Something else may lead to one, such as the text for screen readers.
  holdsProof(doc)

/** Whether a document has a field that waits for a signature. */
export const isUnsigned = (doc: PDFDocument): boolean => {
  const fields = fieldsOf(doc).filter(isSignature)
  const signed = signedIn(doc, fields)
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

/** It is shown and printed as before, or not. */
const toStamp = (widget: PDFDict): void => {
  const flags = widget.lookup(name("F"))
  widget.set(name("Subtype"), name("Stamp"))
  widget.set(name("F"), PDFNumber.of((flags instanceof PDFNumber ? flags.asNumber() : 0) | fixed))
}

/**
 * Takes signatures out of a document that is about to change. They would no longer be valid, and
 * readers would warn about them. What they look like stays, as a picture on the page.
 *
 * Only what leads to a signature is taken out, and not what it leads to: in a damaged file that may be
 * anything, such as a page. What nothing leads to anymore isn't written.
 */
export const unsign = (doc: PDFDocument): void => {
  const fields = fieldsOf(doc)
  const filled = fields.filter(isFilled)
  // What a signature allowed people to change, what Adobe Reader was allowed to do, and what proves
  // that a signature was valid.
  doc.catalog.delete(name("Perms"))
  doc.catalog.delete(name("DSS"))
  dropProofs(doc)
  if (filled.length === 0) return

  const gone = new Set<PDFDict>()
  /** Takes what is gone out of a list. */
  const shorten = (holder: PDFDict | undefined, key: string): void => {
    const list = listIn(holder, key)
    const left = list?.asArray().filter((_, index) => !gone.has(list.lookup(index) as PDFDict))
    if (left && left.length < (list?.size() ?? 0)) holder?.set(name(key), doc.context.obj(left))
  }

  /** A damaged field may list itself, or a field that it is a part of. */
  const isAbove = (dict: PDFDict, field: Field): boolean => {
    for (let next: Field | undefined = field; next !== undefined; next = next.above) {
      if (next.dict === dict) return true
    }
    return false
  }

  const signed = signedIn(doc, fields)
  const lessened = new Set<Field>()
  // A part may have its value from the field that it is a part of, which stays if it has others.
  for (const { value, above } of filled) {
    for (let next = above; next !== undefined && next.value === value; next = next.above) {
      next.dict.delete(name("V"))
    }
  }
  // The parts of a field before the field.
  for (const field of fields.toReversed()) {
    const { dict, above, type } = field
    shorten(dict, "Kids")
    const isEmpty = dictionariesIn(listIn(dict, "Kids")).every((kid) => isAbove(kid, field))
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
  sheetsOf(doc).forEach((sheet) => shorten(sheet, "Annots"))
}
