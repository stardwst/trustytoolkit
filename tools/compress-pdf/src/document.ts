import * as mupdf from "mupdf"

/** Why a file can't be compressed. */
export type Problem = "format" | "password" | "damaged"

/** What a file loses by being compressed, though it can be. */
export type Loss = "signature"

export type Check = { problem: Problem } | { losses: Loss[] }

export class Unusable extends Error {
  readonly problem: Problem

  constructor(problem: Problem) {
    super(problem)
    this.problem = problem
  }
}

/** A PDF may have other data before its header, but readers only look this far. */
const headerRange = 1024

const isPdf = (bytes: Uint8Array): boolean =>
  new TextDecoder("latin1").decode(bytes.subarray(0, headerRange)).includes("%PDF-")

const hasLostEntry = (holder: mupdf.PDFObject): boolean => {
  let lost = false
  holder.forEach((value) => {
    lost ||= value.isIndirect() && value.isNull()
  })
  return lost
}

/** Whether what a page draws, and draws with, is there. */
const isWhole = (page: mupdf.PDFObject): boolean => {
  if (!page.isDictionary()) return false
  const contents = page.get("Contents")
  if (contents.isIndirect() && contents.isNull()) return false
  if (contents.isArray() && hasLostEntry(contents)) return false
  const resources = page.getInheritable("Resources")
  // A blank page. MuPDF can't look anything up in what isn't there.
  if (resources.isNull()) return true
  return ["XObject", "Font"].every((kind) => !hasLostEntry(resources.get(kind)))
}

/**
 * A file that was cut off, or has a mistake in it, may still open, but without some of its pages or
 * their contents. What MuPDF can't read would be missing from the compressed file.
 */
const isComplete = (doc: mupdf.PDFDocument): boolean => {
  const count = doc.countPages()
  const pages = Array.from({ length: count }, (_, index) => doc.findPage(index))
  return count > 0 && pages.every(isWhole)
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
    if (isComplete(doc)) return doc
  } catch {
    // A page is missing.
  }
  throw new Unusable("damaged")
}

/** Rights that Adobe Reader was given in a file. They are signed too, though by no person. */
const readerRights = (doc: mupdf.PDFDocument): mupdf.PDFObject =>
  doc.getTrailer().get("Root", "Perms", "UR3")

const isSigned = (doc: mupdf.PDFDocument): boolean => {
  const rights = readerRights(doc)
  const ignored = rights.isIndirect() ? rights.asIndirect() : 0
  for (let number = 1; number < doc.countObjects(); number += 1) {
    if (number !== ignored && doc.newIndirect(number).get("ByteRange").isArray()) return true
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
    const losses: Loss[] = isSigned(doc) ? ["signature"] : []
    doc.destroy()
    return { losses }
  } catch (error) {
    return { problem: error instanceof Unusable ? error.problem : "damaged" }
  }
}
