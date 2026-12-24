import { isPdf } from "@trustytoolkit/pdf/header"
import * as mupdf from "mupdf"

import { hasPrintImages } from "./images.ts"
import { isWhole } from "./pages.ts"

/** Why a file can't be compressed. */
export type Problem = "format" | "password" | "damaged"

/** What a file loses by being compressed, though it can be. */
export type Loss = "signature" | "print"

export type Check = { problem: Problem } | { losses: Loss[] }

export class Unusable extends Error {
  readonly problem: Problem

  constructor(problem: Problem) {
    super(problem)
    this.problem = problem
  }
}

const isAt = (bytes: Uint8Array, at: number, word: string): boolean =>
  [...word].every((letter, index) => bytes[at + index] === letter.charCodeAt(0))

/** What starts the data of a stream is a line of its own. A file may also end right there. */
const lineEnds: ReadonlySet<number | undefined> = new Set([10, 13, undefined])

/**
 * Whether the file ends in the middle of a stream. MuPDF keeps the part that is there, such as half
 * of a font or of a photo.
 */
const isCutShort = (bytes: Uint8Array): boolean => {
  for (let at = bytes.length - 6; at >= 0; at -= 1) {
    if (!isAt(bytes, at, "stream")) continue
    if (isAt(bytes, at - 3, "end")) return false
    if (lineEnds.has(bytes[at + 6])) return true
  }
  return false
}

/**
 * A file that was cut off, or has a mistake in it, may still open, but without some of its pages or
 * their contents. What MuPDF can't read would be missing from the compressed file.
 */
const isComplete = (doc: mupdf.PDFDocument, bytes: Uint8Array): boolean => {
  // Only a file that MuPDF had to repair can have been cut off.
  if (doc.wasRepaired() && isCutShort(bytes)) return false
  const count = doc.countPages()
  const pages = Array.from({ length: count }, (_, index) => doc.findPage(index))
  // Pages share fonts and images, which are only looked at once.
  const look = { doc, bytes, seen: new Set<number>() }
  return count > 0 && pages.every((page) => isWhole(page, look))
}

const parse = (bytes: Uint8Array): mupdf.PDFDocument => {
  try {
    const doc = mupdf.PDFDocument.openDocument(bytes, "application/pdf")
    if (doc instanceof mupdf.PDFDocument) return doc
  } catch {
    // Said below.
  }
  throw new Unusable("damaged")
}

/** Reads a PDF, or throws an `Unusable` that says why it can't be compressed. */
export const open = (bytes: Uint8Array): mupdf.PDFDocument => {
  if (!isPdf(bytes)) throw new Unusable("format")
  const doc = parse(bytes)
  if (!doc.getTrailer().get("Encrypt").isNull()) throw new Unusable("password")
  try {
    if (isComplete(doc, bytes)) return doc
  } catch {
    // A page is missing.
  }
  throw new Unusable("damaged")
}

/** Rights that Adobe Reader was given in a file. They are signed too, though by no person. */
const readerRights = (doc: mupdf.PDFDocument): mupdf.PDFObject =>
  doc.getTrailer().get("Root", "Perms", "UR3")

/** Whether something is a signature, or a field that has one written in it. */
const holdsSignature = (object: mupdf.PDFObject): boolean =>
  object.isDictionary() &&
  (object.get("ByteRange").isArray() || object.get("V", "ByteRange").isArray())

/** Whether a field that is written in a list, or a part of it, is signed. */
const listsSignature = (list: mupdf.PDFObject): boolean => {
  if (list.isIndirect() || !list.isArray()) return false
  for (let index = 0; index < list.length; index += 1) {
    const field = list.get(index)
    if (field.isIndirect() || !field.isDictionary()) continue
    if (holdsSignature(field) || listsSignature(field.get("Kids"))) return true
  }
  return false
}

/** Looks at every object by itself, and in it for what is written in place. */
const isSigned = (doc: mupdf.PDFDocument): boolean => {
  const root = doc.getTrailer().get("Root")
  if (listsSignature(root.get("AcroForm", "Fields"))) return true
  if (holdsSignature(root.get("Perms", "DocMDP"))) return true
  const rights = readerRights(doc)
  const ignored = rights.isIndirect() ? rights.asIndirect() : 0
  for (let number = 1; number < doc.countObjects(); number += 1) {
    if (number === ignored) continue
    const object = doc.newIndirect(number).resolve()
    if (holdsSignature(object) || listsSignature(object)) return true
    if (!object.isDictionary()) continue
    if (["Fields", "Kids", "Annots"].some((key) => listsSignature(object.get(key)))) return true
  }
  return false
}

/** Adobe Reader refuses to work with a file whose rights no longer match its contents. */
export const dropReaderRights = (doc: mupdf.PDFDocument): void => {
  if (!readerRights(doc).isNull()) doc.getTrailer().get("Root", "Perms").delete("UR3")
}

/** Finds out whether a file can be compressed, and what that would cost it. */
export const check = (bytes: Uint8Array): Check => {
  try {
    const doc = open(bytes)
    const losses: Loss[] = []
    if (isSigned(doc)) losses.push("signature")
    if (hasPrintImages(doc)) losses.push("print")
    doc.destroy()
    return { losses }
  } catch (error) {
    return { problem: error instanceof Unusable ? error.problem : "damaged" }
  }
}
