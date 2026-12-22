import {
  EncryptedPDFError,
  ParseSpeeds,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
} from "@cantoo/pdf-lib"

import { flatten, isDynamic, isSigned } from "./form.ts"

/** Why a file can't be merged. */
export type Problem = "format" | "password" | "form" | "layers" | "damaged"

export type Check = { problem: Problem } | { signed: boolean }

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

/** A file that was cut off still opens, but what its pages point to is gone. */
const isComplete = (doc: PDFDocument): boolean => {
  const pages = doc.getPages()
  return (
    pages.length > 0 &&
    pages.every(({ node }) => {
      const contents = node.lookup(PDFName.of("Contents"))
      if (contents instanceof PDFArray) {
        return contents.asArray().every((part) => doc.context.lookup(part) !== undefined)
      }
      return contents !== undefined || !node.has(PDFName.of("Contents"))
    })
  )
}

/** Which layers are hidden is written outside the pages, so merging would show them. */
const hasHiddenLayers = (doc: PDFDocument): boolean => {
  const initial = doc.catalog
    .lookupMaybe(PDFName.of("OCProperties"), PDFDict)
    ?.lookupMaybe(PDFName.of("D"), PDFDict)
  return (
    (initial?.lookupMaybe(PDFName.of("OFF"), PDFArray)?.size() ?? 0) > 0 ||
    initial?.lookup(PDFName.of("BaseState")) === PDFName.of("OFF")
  )
}

const open = async (bytes: Uint8Array): Promise<{ doc: PDFDocument; signed: boolean }> => {
  const doc = await load(bytes)
  if (!isComplete(doc)) throw new Unusable("damaged")
  if (hasHiddenLayers(doc)) throw new Unusable("layers")
  if (isDynamic(doc)) throw new Unusable("form")
  const signed = isSigned(doc)
  try {
    flatten(doc)
  } catch {
    throw new Unusable("form")
  }
  return { doc, signed }
}

/** Finds out whether a file can be merged by doing everything to it that a merge would. */
export const check = async (bytes: Uint8Array): Promise<Check> => {
  try {
    const { signed } = await open(bytes)
    return { signed }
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
    const { doc } = await open(await read())
    // oxlint-disable-next-line no-await-in-loop
    const pages = await merged.copyPages(doc, doc.getPageIndices())
    pages.forEach((page) => merged.addPage(page))
    report((index + 1) / steps)
  }

  const bytes = await merged.save({ objectsPerTick: Number.POSITIVE_INFINITY })
  report(1)
  return new Uint8Array(bytes)
}
