import { PDFDocument, PDFInvalidObject, type PDFPage } from "@cantoo/pdf-lib"
import {
  hasAttachments,
  open,
  Unusable,
  type Problem as Unopened,
} from "@trustytoolkit/split-pdf/pages/document.ts"
import { refsIn } from "@trustytoolkit/split-pdf/pages/edit.ts"
import { holdsUnread } from "@trustytoolkit/split-pdf/pages/lenient.ts"
import { isSigned } from "@trustytoolkit/split-pdf/pages/signature.ts"

import { flatten } from "./form.ts"
import { hasHiddenLayers } from "./layers.ts"
import { keepForm } from "./live-form.ts"
import { unlink } from "./pages.ts"

/** Why a file can't be merged. */
export type Problem = Unopened | "layers"

/** What a file loses in a merge, though it can be merged. */
export type Loss = "signature" | "attachments"

export type Check = { problem: Problem } | { losses: Loss[] }

class Hidden extends Error {}

/** What a merge leaves behind. */
const left = ["Dests", "Outlines", "PageLabels", "StructTreeRoot"]

const canFlatten = (doc: PDFDocument): boolean => {
  try {
    flatten(doc)
    return true
  } catch {
    return false
  }
}

/**
 * Whether something that pdf-lib can't read leads to other objects. It is copied as it is, with the
 * numbers that they had in their own file, where another file's objects may be now.
 */
const hasStrays = ({ context }: PDFDocument): boolean =>
  context
    .enumerateIndirectObjects()
    .some(([, object]) => object instanceof PDFInvalidObject && refsIn(object).length > 0)

/** Copies a file's pages into another document, unless something in them would be lost or revealed. */
const copy = async (
  bytes: Uint8Array,
  target: PDFDocument,
): Promise<{ pages: PDFPage[]; losses: Loss[] }> => {
  const doc = await open(bytes, left)
  if (hasHiddenLayers(doc)) throw new Hidden()
  const losses: Loss[] = []
  if (isSigned(doc)) losses.push("signature")
  if (hasAttachments(doc)) losses.push("attachments")

  const flat = canFlatten(doc)
  // Trying has changed the document, so a form that has to stay one is read again.
  const source = flat ? doc : await open(bytes, left)
  unlink(source)
  const pages = await target.copyPages(source, source.getPageIndices())
  if (!flat) keepForm(source, target, pages)
  if (hasStrays(target)) throw new Unusable("damaged")
  return { pages, losses }
}

/** Finds out whether a file can be merged by doing to it what a merge would. */
export const check = async (bytes: Uint8Array): Promise<Check> => {
  try {
    const { losses } = await copy(bytes, await PDFDocument.create())
    return { losses }
  } catch (error) {
    if (error instanceof Hidden) return { problem: "layers" }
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
    // What is kept as a file has it would make a group of compressed objects unreadable.
    useObjectStreams: !merged.context
      .enumerateIndirectObjects()
      .some(([, object]) => holdsUnread(object)),
  })
  report(1)
  return new Uint8Array(bytes)
}
