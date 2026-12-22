import {
  EncryptedPDFError,
  ParseSpeeds,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  type PDFPage,
} from "@cantoo/pdf-lib"

import { flatten, isDynamic, isSigned } from "./form.ts"
import { hasHiddenLayers } from "./layers.ts"
import { keepForm } from "./live-form.ts"
import { isComplete, unlink } from "./pages.ts"

/** Why a file can't be merged. */
export type Problem = "format" | "password" | "form" | "layers" | "portfolio" | "damaged"

/** What a file loses in a merge, though it can be merged. */
export type Loss = "signature" | "attachments"

export type Check = { problem: Problem } | { losses: Loss[] }

class Unusable extends Error {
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

const load = async (bytes: Uint8Array): Promise<PDFDocument> => {
  if (!isPdf(bytes)) throw new Unusable("format")
  try {
    return await PDFDocument.load(bytes, {
      parseSpeed: ParseSpeeds.Fastest,
      updateMetadata: false,
    })
  } catch (error) {
    throw new Unusable(error instanceof EncryptedPDFError ? "password" : "damaged")
  }
}

/** A cover page around other files, which are what the document is about. */
const isPortfolio = (doc: PDFDocument): boolean => doc.catalog.has(PDFName.of("Collection"))

const hasAttachments = (doc: PDFDocument): boolean => {
  const attached = doc.catalog
    .lookupMaybe(PDFName.of("Names"), PDFDict)
    ?.lookupMaybe(PDFName.of("EmbeddedFiles"), PDFDict)
  const lists = [
    attached?.lookupMaybe(PDFName.of("Names"), PDFArray),
    attached?.lookupMaybe(PDFName.of("Kids"), PDFArray),
    doc.catalog.lookupMaybe(PDFName.of("AF"), PDFArray),
  ]
  return lists.some((list) => list !== undefined && list.size() > 0)
}

const canFlatten = (doc: PDFDocument): boolean => {
  try {
    flatten(doc)
    return true
  } catch {
    return false
  }
}

/** Copies a file's pages into another document, unless something in them would be lost or revealed. */
const copy = async (
  bytes: Uint8Array,
  target: PDFDocument,
): Promise<{ pages: PDFPage[]; losses: Loss[] }> => {
  const doc = await load(bytes)
  if (!isComplete(doc)) throw new Unusable("damaged")
  if (isPortfolio(doc)) throw new Unusable("portfolio")
  if (hasHiddenLayers(doc)) throw new Unusable("layers")
  if (isDynamic(doc)) throw new Unusable("form")
  const losses: Loss[] = []
  if (isSigned(doc)) losses.push("signature")
  if (hasAttachments(doc)) losses.push("attachments")

  const flat = canFlatten(doc)
  // Trying has changed the document, so a form that has to stay one is read again.
  const source = flat ? doc : await load(bytes)
  unlink(source)
  const pages = await target.copyPages(source, source.getPageIndices())
  if (!flat) keepForm(source, target, pages)
  return { pages, losses }
}

/** Finds out whether a file can be merged by doing to it what a merge would. */
export const check = async (bytes: Uint8Array): Promise<Check> => {
  try {
    const { losses } = await copy(bytes, await PDFDocument.create())
    return { losses }
  } catch (error) {
    return { problem: error instanceof Unusable ? error.problem : "damaged" }
  }
}

/**
 * Joins PDFs in the given order. Each is read only when its turn comes, so that they aren't all in
 * memory at once. `report` gets the share that is done, from 0 to 1.
 */
export const merge = async (
  sources: (() => Promise<Uint8Array>)[],
  report: (share: number) => void = () => {},
): Promise<Uint8Array<ArrayBuffer>> => {
  const merged = await PDFDocument.create()
  // Writing the result is a step of its own.
  const steps = sources.length + 1

  for (const [index, read] of sources.entries()) {
    // One at a time, on purpose: see above.
    // oxlint-disable-next-line no-await-in-loop
    const { pages } = await copy(await read(), merged)
    pages.forEach((page) => merged.addPage(page))
    report((index + 1) / steps)
  }

  // pdf-lib would draw the forms that were kept, with "?" for the letters it doesn't have.
  const bytes = await merged.save({
    objectsPerTick: Number.POSITIVE_INFINITY,
    updateFieldAppearances: false,
  })
  report(1)
  return new Uint8Array(bytes)
}
