import { PDFDocument, PDFInvalidObject, type PDFPage } from "@cantoo/pdf-lib"
import {
  hasAttachments,
  open,
  Unusable,
  type Problem as Unopened,
} from "@trustytoolkit/pdf/document"
import { refsIn } from "@trustytoolkit/pdf/edit"
import { isSigned, unsign } from "@trustytoolkit/pdf/signature"
import { write } from "@trustytoolkit/pdf/write"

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

  // Before the fields become a part of their pages, as a signature may be shown and not printed.
  unsign(doc)
  const flat = canFlatten(doc)
  // Trying has changed the document, so a form that has to stay one is read again.
  const source = flat ? doc : await open(bytes, left)
  if (!flat) unsign(source)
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
): Promise<Blob> => {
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

  // The fonts and pictures that pdf-lib only adds once a document is saved.
  await merged.flush()
  const blob = await write(merged.context)
  report(1)
  return blob
}
