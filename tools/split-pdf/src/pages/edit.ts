import {
  PDFArray,
  PDFContext,
  PDFDict,
  PDFInvalidObject,
  PDFName,
  PDFNull,
  PDFRawStream,
  PDFRef,
  PDFStream,
  type PDFObject,
} from "@cantoo/pdf-lib"

import { withoutThumbnails } from "./metadata.ts"

const name = PDFName.of

/**
 * A new document made of a source's objects, some of them changed. The source stays as it is, so
 * that many documents can be made of one. Nothing is copied that didn't change.
 */
export type Edit = {
  /** Whether a page is in the new document. */
  keeps: (page: PDFRef) => boolean
  /** Whether an annotation, such as a link, is taken out. */
  isCut: (annotation: PDFRef) => boolean
  /** A copy of a dictionary to work on. */
  copy: (dict: PDFDict) => PDFDict
  /** Puts something else in an object's place. */
  change: (ref: PDFRef, object: PDFObject) => void
  /** Adds an object that the source doesn't have. */
  add: (object: PDFObject) => PDFRef
}

export type Draft = Edit & {
  /**
   * The new document. It has only what `root` leads to, so nothing of the other pages is left in it.
   * What leads to an object that `isGone` is taken out.
   */
  finish: (root: PDFRef, isGone: (ref: PDFRef) => boolean) => PDFContext
}

/**
 * Whether a program may keep data of its own here, to edit the file again. Such data can be the
 * whole document, with the pages that are gone.
 */
const holdsPrivateData = (dict: PDFDict): boolean => {
  const type = dict.lookup(name("Type"))
  return (
    type === name("Page") ||
    type === name("Template") ||
    type === name("Catalog") ||
    dict.lookup(name("Subtype")) === name("Form") ||
    dict.lookup(name("Subtype")) === name("Image") ||
    dict.has(name("PatternType"))
  )
}

const reference = /(\d+)\s+(\d+)\s+R\b/g

/** What an object leads to that is written so wrongly that pdf-lib keeps it as it is. */
export const refsIn = (object: PDFObject): PDFRef[] => {
  const bytes = new Uint8Array(object.sizeInBytes())
  object.copyBytesInto(bytes, 0)
  const text = new TextDecoder("latin1").decode(bytes)
  return [...text.matchAll(reference)].map(([, number, generation]) =>
    PDFRef.of(Number(number), Number(generation)),
  )
}

export const createDraft = (
  source: PDFContext,
  kept: ReadonlySet<PDFRef>,
  cut: ReadonlySet<PDFRef>,
  /** Takes out of an object what it only shares a list with. */
  shorten: (object: PDFObject) => PDFObject,
): Draft => {
  const changed = new Map<PDFRef, PDFObject>()
  let last = source.largestObjectNumber

  const finish: Draft["finish"] = (root, isGone) => {
    const target = PDFContext.create()
    const seen = new Set<PDFRef>()
    const open: PDFRef[] = []

    const isUsable = (value: PDFObject): boolean => {
      if (!(value instanceof PDFRef)) return true
      if (isGone(value)) return false
      open.push(value)
      return true
    }

    /** The same object, or a copy without what is gone. */
    const clean = (whole: PDFObject): PDFObject => {
      const object = shorten(whole)
      if (object instanceof PDFDict) {
        const before = object.entries()
        const isPrivate = (key: PDFName) => key === name("PieceInfo") && holdsPrivateData(object)
        // A field's parent is another field. A wrong number may make it a picture of another page.
        const isWrong = (key: PDFName, value: PDFObject) =>
          key === name("Parent") && source.lookup(value) instanceof PDFStream
        const after = before
          .filter(([key, value]) => !isPrivate(key) && !isWrong(key, value) && isUsable(value))
          .map(([key, value]) => [key, clean(value)] as const)
        const isSame =
          after.length === before.length &&
          after.every(([, value], index) => value === before[index]?.[1])
        return isSame ? object : PDFDict.fromMapWithContext(new Map(after), source)
      }
      if (object instanceof PDFArray) {
        const before = object.asArray()
        // An array's values have their places, so an empty one stays.
        const after = before.map((value) => (isUsable(value) ? clean(value) : PDFNull))
        return after.every((value, index) => value === before[index]) ? object : source.obj(after)
      }
      if (object instanceof PDFStream) {
        const stream = object instanceof PDFRawStream ? withoutThumbnails(object) : object
        const dict = clean(stream.dict)
        return dict !== stream.dict && dict instanceof PDFDict && stream instanceof PDFRawStream
          ? PDFRawStream.of(dict, stream.contents)
          : stream
      }
      if (object instanceof PDFInvalidObject) refsIn(object).forEach(isUsable)
      return object
    }

    const { Info: info, ID: id } = source.trailerInfo
    open.push(root)
    if (info instanceof PDFRef) open.push(info)
    while (open.length > 0) {
      const ref = open.pop()
      if (ref === undefined || seen.has(ref)) continue
      seen.add(ref)
      const object = changed.get(ref) ?? source.lookup(ref)
      if (object !== undefined) target.assign(ref, clean(object))
    }
    target.header = source.header
    target.trailerInfo = { Root: root, Info: info, ID: source.lookup(id) }
    return target
  }

  return {
    keeps: (page) => kept.has(page),
    isCut: (annotation) => cut.has(annotation),
    copy: (dict) => PDFDict.fromMapWithContext(new Map(dict.entries()), source),
    change: (ref, object) => void changed.set(ref, object),
    add: (object) => {
      last += 1
      const ref = PDFRef.of(last)
      changed.set(ref, object)
      return ref
    },
    finish,
  }
}
