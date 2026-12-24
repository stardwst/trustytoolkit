import {
  EncryptedPDFError,
  ParseSpeeds,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
} from "@cantoo/pdf-lib"

import { isComplete } from "./complete.ts"
import { isDynamic } from "./form.ts"
import { isPdf } from "./header.ts"
import { mendParser } from "./parser.ts"
import { repairReferences } from "./references.ts"
import { hasUsageRights, isSigned } from "./signature.ts"
import { readAgain, traceable } from "./streams.ts"
import { tidy } from "./tidy.ts"
import { entriesOf } from "./tree.ts"

const name = PDFName.of

/** Why a file can't be used. */
export type Problem = "format" | "password" | "form" | "portfolio" | "damaged"

/** What a tool has to know about a file before it changes its pages. */
export type About = {
  pages: number
  signed: boolean
  /** Whether it unlocks features in Adobe Reader, which a changed file can't. */
  rights: boolean
  attachments: boolean
}

export type Check = { problem: Problem } | About

export class Unusable extends Error {
  readonly problem: Problem

  constructor(problem: Problem) {
    super(problem)
    this.problem = problem
  }
}

const load = async (bytes: Uint8Array): Promise<PDFDocument> => {
  if (!isPdf(bytes)) throw new Unusable("format")
  mendParser()
  const file = traceable(bytes)
  let doc: PDFDocument
  try {
    doc = await PDFDocument.load(file, {
      parseSpeed: ParseSpeeds.Fastest,
      updateMetadata: false,
      preserveXFA: true,
    })
  } catch (error) {
    throw new Unusable(error instanceof EncryptedPDFError ? "password" : "damaged")
  }
  if (!readAgain(doc.context, file)) throw new Unusable("damaged")
  repairReferences(doc.context)
  return doc
}

export const hasAttachments = ({ catalog }: PDFDocument): boolean => {
  const files = catalog
    .lookupMaybe(name("Names"), PDFDict)
    ?.lookupMaybe(name("EmbeddedFiles"), PDFDict)
  const linked = catalog.lookupMaybe(name("AF"), PDFArray)
  return entriesOf(files, "Names").length > 0 || (linked?.size() ?? 0) > 0
}

/**
 * Reads a PDF whose pages can be worked on. Throws `Unusable` for any other file. What the tool
 * doesn't take from the catalog is named in `without`, so that a flaw in it is no reason to refuse.
 */
export const open = async (
  bytes: Uint8Array,
  without: readonly string[] = [],
): Promise<PDFDocument> => {
  const doc = await load(bytes)
  without.forEach((key) => doc.catalog.delete(name(key)))
  if (!tidy(doc) || !isComplete(doc)) throw new Unusable("damaged")
  // A cover page around other files, which are what the document is about.
  if (doc.catalog.has(name("Collection"))) throw new Unusable("portfolio")
  if (isDynamic(doc)) throw new Unusable("form")
  return doc
}

export const check = async (bytes: Uint8Array): Promise<Check> => {
  try {
    const doc = await open(bytes)
    return {
      pages: doc.getPageCount(),
      signed: isSigned(doc),
      rights: hasUsageRights(doc),
      attachments: hasAttachments(doc),
    }
  } catch (error) {
    return { problem: error instanceof Unusable ? error.problem : "damaged" }
  }
}

export const read = async (file: File): Promise<Uint8Array> =>
  new Uint8Array(await file.arrayBuffer())
