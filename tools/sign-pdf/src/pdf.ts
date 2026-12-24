import {
  appendBezierCurve,
  closePath,
  concatTransformationMatrix,
  decodePDFRawStream,
  drawObject,
  EncryptedPDFError,
  fill,
  lineTo,
  moveTo,
  ParseSpeeds,
  PDFArray,
  PDFDocument,
  PDFName,
  PDFRawStream,
  popGraphicsState,
  pushGraphicsState,
  setFillingRgbColor,
  type PDFOperator,
  type PDFPage,
  type PDFRef,
} from "@cantoo/pdf-lib"
import { isDynamic } from "@trustytoolkit/pdf/form"
import { isPdf } from "@trustytoolkit/pdf/header"
import { hasUsageRights, isSigned, isUnsigned, signedFieldsOf } from "@trustytoolkit/pdf/signature"

import { boxAround, cornersOf, ink, type Art, type Box } from "./art.ts"
import { savesOf } from "./content.ts"
import { coversOf, uncover } from "./fields.ts"
import { apply, type Matrix } from "./placement.ts"

/** Why a file can't be signed. */
export type Problem = "format" | "password" | "form" | "portfolio" | "damaged"

/**
 * What a person should know before they sign: the file has a digital signature, which won't survive
 * the change, or a place for one, which this isn't, or features of Adobe Reader that the change is
 * likely to switch off.
 */
export type Warning = "signed" | "unsigned" | "rights"

/** A place on a page where something on top hides what is added. In the PDF's coordinates. */
export type Cover = { page: number; box: Box }

export type Check = { problem: Problem } | { pages: number; warnings: Warning[]; covers: Cover[] }

/** Something to draw on a page. `matrix` leads from its own coordinates to those of the page. */
export type Drawing = { page: number; art: Art; matrix: Matrix }

class Unusable extends Error {
  readonly problem: Problem

  constructor(problem: Problem) {
    super(problem)
    this.problem = problem
  }
}

const textOf = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes)

const load = async (bytes: Uint8Array): Promise<PDFDocument> => {
  if (!isPdf(bytes)) throw new Unusable("format")
  try {
    return await PDFDocument.load(bytes, {
      parseSpeed: ParseSpeeds.Fastest,
      updateMetadata: false,
      preserveXFA: true,
      forIncrementalUpdate: true,
    })
  } catch (error) {
    throw new Unusable(error instanceof EncryptedPDFError ? "password" : "damaged")
  }
}

/** Finds out whether a file can be signed. */
export const check = async (bytes: Uint8Array): Promise<Check> => {
  try {
    const doc = await load(bytes)
    if (doc.catalog.has(PDFName.of("Collection"))) throw new Unusable("portfolio")
    if (isDynamic(doc)) throw new Unusable("form")
    if (doc.getPageCount() === 0) throw new Unusable("damaged")
    const signed = signedFieldsOf(doc)
    return {
      pages: doc.getPageCount(),
      covers: doc
        .getPages()
        .flatMap((page, index) => coversOf(page, signed).map((box) => ({ page: index, box }))),
      warnings: [
        ...(isSigned(doc) ? ["signed" as const] : []),
        ...(isUnsigned(doc) ? ["unsigned" as const] : []),
        ...(hasUsageRights(doc) ? ["rights" as const] : []),
      ],
    }
  } catch (error) {
    return { problem: error instanceof Unusable ? error.problem : "damaged" }
  }
}

/** Translates path data for PDF, which has no quadratic curves. */
const operatorsOf = (path: string): PDFOperator[] => {
  let [x, y] = [0, 0]
  return [...path.matchAll(/([MLQCZ])([^MLQCZ]*)/g)].map(([, command, rest = ""]) => {
    const values = (rest.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = values
    const from = [x, y] as const
    if (values.length >= 2) [x = 0, y = 0] = values.slice(-2)
    switch (command) {
      case "M":
        return moveTo(a, b)
      case "L":
        return lineTo(a, b)
      case "C":
        return appendBezierCurve(a, b, c, d, e, f)
      case "Q":
        return appendBezierCurve(
          from[0] + (2 / 3) * (a - from[0]),
          from[1] + (2 / 3) * (b - from[1]),
          c + (2 / 3) * (a - c),
          d + (2 / 3) * (b - d),
          c,
          d,
        )
      default:
        return closePath()
    }
  })
}

/** Adds a drawing to the document once, to be shown in as many places as needed. */
const register = ({ context }: PDFDocument, { paths, box }: Art): PDFRef => {
  const operators = [
    setFillingRgbColor(...ink.rgb),
    // Each is filled by itself, so that strokes don't cut holes where they cross.
    ...paths.flatMap((path) => [...operatorsOf(path), fill()]),
  ]
  // A little more than the drawing, as readers cut off exactly at the edge.
  const edge = 1
  const bounds = [
    box.left - edge,
    box.top - edge,
    box.left + box.width + edge,
    box.top + box.height + edge,
  ]
  return context.register(context.formXObject(operators, { BBox: bounds }))
}

/**
 * Makes a page's content safe to draw after, and says how many times it saves its coordinates without
 * restoring them. So many are to be restored, or what is drawn next would end up elsewhere. A `Q`
 * with nothing to restore would undo the `q` that pdf-lib puts around the content, so it is left out:
 * readers pass over it, and the page looks the same without it.
 */
const settle = (page: PDFPage): number => {
  const { context } = page.doc
  const contents = page.node.Contents()
  const entries =
    contents instanceof PDFArray
      ? contents.asArray()
      : [page.node.get(PDFName.of("Contents"))].filter((entry) => entry !== undefined)
  let length = 0
  const streams = entries.map((entry) => {
    const stream = context.lookup(entry)
    const bytes =
      stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : new Uint8Array()
    const start = length
    // With the line break that keeps one stream's last word apart from the next one's first.
    length += bytes.length + 1
    return { entry, bytes, start }
  })
  const { open, stray } = savesOf(streams.map(({ bytes }) => textOf(bytes)).join("\n"))
  if (stray.length === 0) return open

  const kept = streams.map(({ entry, bytes, start }) => {
    const own = stray.map((at) => at - start).filter((at) => at >= 0 && at < bytes.length)
    if (own.length === 0) return entry
    const changed = bytes.slice()
    own.forEach((at) => (changed[at] = " ".charCodeAt(0)))
    // A new stream, as another page may have the old one too.
    return context.register(context.flateStream(changed))
  })
  page.node.set(PDFName.of("Contents"), context.obj(kept))
  return open
}

/** Whether the file ends as it should, so that a reader finds what is added after its end. */
const isAppendable = (bytes: Uint8Array, start: number): boolean =>
  textOf(bytes.subarray(0, 5)) === "%PDF-" &&
  /^\s*(?:xref|\d+\s+\d+\s+obj)/.test(textOf(bytes.subarray(start, start + 32)))

const save = (doc: PDFDocument, bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>> => {
  const { prevStartXRef: start } = doc.context.pdfFileDetails
  const appendable = isAppendable(bytes, start)
  const options = {
    objectsPerTick: Number.POSITIVE_INFINITY,
    addDefaultPage: false,
    updateFieldAppearances: false,
  }
  if (!appendable) return doc.save({ ...options, rewrite: true })
  // Older readers want one kind of index throughout the file.
  const isTable = textOf(bytes.subarray(start, start + 32))
    .trimStart()
    .startsWith("xref")
  return doc.save({ ...options, useObjectStreams: !isTable })
}

/**
 * Makes drawings a part of their pages. The change is added after the end of the file, which itself
 * stays as it was, down to the last byte. Only a file with a broken end is written anew.
 */
export const sign = async (
  bytes: Uint8Array,
  drawings: readonly Drawing[],
): Promise<Uint8Array<ArrayBuffer>> => {
  const doc = await load(bytes)
  const signed = signedFieldsOf(doc)
  const registered = new Map<Art, PDFRef>()
  const refOf = (art: Art): PDFRef => {
    const ref = registered.get(art) ?? register(doc, art)
    registered.set(art, ref)
    return ref
  }

  for (const [index, page] of doc.getPages().entries()) {
    const own = drawings.filter((drawing) => drawing.page === index)
    if (own.length === 0) continue
    const open = settle(page)
    page.pushOperators(...Array.from({ length: open }, () => popGraphicsState()))
    uncover(
      page,
      own.map(({ art, matrix }) =>
        boxAround(cornersOf(art.box).map((corner) => apply(matrix, corner))),
      ),
      signed,
    )
    own.forEach(({ art, matrix }) =>
      page.pushOperators(
        pushGraphicsState(),
        concatTransformationMatrix(...matrix),
        drawObject(page.node.newXObject("Signature", refOf(art))),
        popGraphicsState(),
      ),
    )
  }
  return save(doc, bytes)
}
