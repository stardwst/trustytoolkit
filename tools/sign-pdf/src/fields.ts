import {
  concatTransformationMatrix,
  decodePDFRawStream,
  drawObject,
  PDFArray,
  PDFBool,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  popGraphicsState,
  pushGraphicsState,
  type PDFDocument,
  type PDFPage,
} from "@cantoo/pdf-lib"

import { boxAround, cornersOf, type Box, type Point } from "./art.ts"
import { apply } from "./placement.ts"

// `doc.getForm()` of pdf-lib is avoided here, as it removes a form's XFA part.

const name = PDFName.of
const hiddenFlag = 2
const noViewFlag = 32

const formOf = (doc: PDFDocument) => doc.catalog.lookupMaybe(name("AcroForm"), PDFDict)

/** An XFA form that a reader draws by itself. Its only page says that the reader is too old. */
export const isDynamic = (doc: PDFDocument): boolean =>
  formOf(doc)?.has(name("XFA")) === true &&
  doc.catalog.lookup(name("NeedsRendering")) === PDFBool.True

/** What a field says itself, or the field that it is a part of. */
const inherited = (field: PDFDict, key: string): unknown => {
  const seen = new Set<PDFDict>()
  let holder: PDFDict | undefined = field
  while (holder !== undefined && !seen.has(holder)) {
    seen.add(holder)
    const value = holder.lookup(name(key))
    if (value !== undefined) return value
    const parent: unknown = holder.lookup(name("Parent"))
    holder = parent instanceof PDFDict ? parent : undefined
  }
  return undefined
}

const dictionariesIn = (array: PDFArray | undefined): PDFDict[] =>
  array?.asArray().flatMap((_, index) => {
    const found = array.lookup(index)
    return found instanceof PDFDict ? [found] : []
  }) ?? []

const fieldsOf = (doc: PDFDocument): PDFDict[] => {
  const seen = new Set<PDFDict>()
  const open = dictionariesIn(formOf(doc)?.lookupMaybe(name("Fields"), PDFArray))
  while (open.length > 0) {
    const field = open.pop()
    if (field === undefined || seen.has(field)) continue
    seen.add(field)
    open.push(...dictionariesIn(field.lookupMaybe(name("Kids"), PDFArray)))
  }
  return [...seen]
}

const isSignature = (field: PDFDict) => inherited(field, "FT") === name("Sig")
const isSigned = (field: PDFDict) => inherited(field, "V") !== undefined

/**
 * `signed` is a digital signature that a change to the document breaks. `unsigned` is a place that
 * waits for one, which a picture of a signature doesn't fill.
 */
export const signaturesIn = (doc: PDFDocument): { signed: boolean; unsigned: boolean } => {
  const fields = fieldsOf(doc).filter(isSignature)
  return { signed: fields.some(isSigned), unsigned: fields.some((field) => !isSigned(field)) }
}

/**
 * Whether Adobe's software has unlocked features of Adobe Reader for this file, such as saving a
 * filled-in form. Reader switches them off once the file has been changed by another program.
 */
export const hasUsageRights = (doc: PDFDocument): boolean => {
  const rights = doc.catalog.lookup(name("Perms"))
  return rights instanceof PDFDict && (rights.has(name("UR3")) || rights.has(name("UR")))
}

const numbersOf = (array: PDFArray | undefined): number[] =>
  array?.asArray().map((_, index) => array.lookup(index, PDFNumber).asNumber()) ?? []

/** Where a field is on its page. Here, as in the PDF, `top` is the lower edge. */
const placeOf = (widget: PDFDict): Box | undefined => {
  const [x1, y1, x2, y2] = numbersOf(widget.lookupMaybe(name("Rect"), PDFArray))
  if (x1 === undefined || y1 === undefined || x2 === undefined || y2 === undefined) return undefined
  return boxAround([
    [x1, y1],
    [x2, y2],
  ])
}

const overlap = (one: Box, other: Box): boolean =>
  one.left < other.left + other.width &&
  other.left < one.left + one.width &&
  one.top < other.top + other.height &&
  other.top < one.top + one.height

/** What a field looks like now. A checkbox has one appearance for each of its states. */
const appearanceOf = (widget: PDFDict): PDFRef | undefined => {
  const normal = widget.lookupMaybe(name("AP"), PDFDict)?.get(name("N"))
  if (normal === undefined) return undefined
  const found = widget.context.lookup(normal)
  if (found instanceof PDFStream) return normal instanceof PDFRef ? normal : undefined
  const state = widget.lookup(name("AS"))
  if (!(found instanceof PDFDict) || !(state instanceof PDFName)) return undefined
  const chosen = found.get(state)
  return chosen instanceof PDFRef ? chosen : undefined
}

const isVisible = (widget: PDFDict): boolean => {
  const flags = widget.lookupMaybe(name("F"), PDFNumber)?.asNumber() ?? 0
  return (flags & (hiddenFlag | noViewFlag)) === 0
}

/** Whether something has an area filled with color, or a picture, that hides what is below it. */
const isOpaque = (appearance: unknown): boolean => {
  if (!(appearance instanceof PDFRawStream)) return false
  const code = new TextDecoder("latin1")
    .decode(decodePDFRawStream(appearance).decode())
    .replace(/\((?:\\[^]|[^\\()])*\)/g, "()")
  return /(?<!\S)(?:f\*?|F|B\*?|b\*?|sh|Do)(?!\S)/.test(code)
}

/** These let what is below show, or aren't drawn until a person asks. */
const seeThrough = ["Highlight", "Underline", "StrikeOut", "Squiggly", "Link", "Popup"].map(name)

/** Whether a reader paints something solid for an annotation. */
const paints = (annotation: PDFDict): boolean => {
  if (annotation.lookup(name("AP")) !== undefined) {
    return isOpaque(annotation.context.lookup(appearanceOf(annotation)))
  }
  // Without an appearance of its own, a reader makes one up.
  const kind = annotation.lookup(name("Subtype"))
  if (kind === name("Text")) return true
  if (kind === name("FreeText")) return annotation.has(name("C"))
  return (kind === name("Square") || kind === name("Circle")) && annotation.has(name("IC"))
}

/**
 * Where a page has something on top of it that hides what is drawn there, and that signing leaves as
 * it is: a comment, a stamp, or the box of a digital signature. Fields are seen to by `uncover`.
 */
export const coversOf = (page: PDFPage): Box[] => {
  // What can't be made sense of is no reason to turn the file away.
  const orNone = <Found>(find: () => Found[]): Found[] => {
    try {
      return find()
    } catch {
      return []
    }
  }
  return orNone(() => dictionariesIn(page.node.Annots())).flatMap((annotation) =>
    orNone(() => {
      const kind = annotation.lookup(name("Subtype"))
      if (!isVisible(annotation) || seeThrough.some((other) => other === kind)) return []
      if (kind === name("Widget") && !(isSignature(annotation) && isSigned(annotation))) return []
      const place = placeOf(annotation)
      if (place === undefined || place.width === 0 || place.height === 0) return []
      return paints(annotation) ? [place] : []
    }),
  )
}

/** Draws a field's appearance on its page, fitted into its place as a PDF reader would. */
const draw = (page: PDFPage, widget: PDFDict, ref: PDFRef, place: Box): void => {
  const { dict } = page.doc.context.lookup(ref, PDFStream)
  const [x1, y1, x2, y2] = numbersOf(dict.lookupMaybe(name("BBox"), PDFArray))
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = numbersOf(
    dict.lookupMaybe(name("Matrix"), PDFArray),
  )
  if (x1 === undefined || y1 === undefined || x2 === undefined || y2 === undefined) return
  const corners = cornersOf(
    boxAround([
      [x1, y1],
      [x2, y2],
    ]),
  )
  const bounds = boxAround(corners.map((corner): Point => apply([a, b, c, d, e, f], corner)))
  if (bounds.width === 0 || bounds.height === 0) return

  // Readers don't need these in a field, but do in what is drawn on a page.
  dict.set(name("Type"), name("XObject"))
  dict.set(name("Subtype"), name("Form"))
  const resources = formOf(page.doc)?.lookupMaybe(name("DR"), PDFDict)
  if (resources !== undefined && !dict.has(name("Resources"))) {
    dict.set(name("Resources"), resources)
  }

  const width = place.width / bounds.width
  const height = place.height / bounds.height
  page.pushOperators(
    pushGraphicsState(),
    concatTransformationMatrix(
      width,
      0,
      0,
      height,
      place.left - bounds.left * width,
      place.top - bounds.top * height,
    ),
    drawObject(page.node.newXObject("Field", ref)),
    popGraphicsState(),
  )
}

/** Takes a field out of the form, along with those that it was the only part of. */
const detach = (doc: PDFDocument, widget: PDFDict): void => {
  const parent = widget.lookup(name("Parent"))
  const holder = parent instanceof PDFDict ? parent : formOf(doc)
  const list = holder?.lookupMaybe(name(parent instanceof PDFDict ? "Kids" : "Fields"), PDFArray)
  const index = list?.asArray().findIndex((_, at) => list.lookup(at) === widget) ?? -1
  if (list === undefined || index === -1) return
  list.remove(index)
  if (list.size() === 0 && parent instanceof PDFDict) detach(doc, parent)
}

/** Whether the reader draws what was filled in, which it does with the field's background. */
const isLeftToReader = (doc: PDFDocument, widget: PDFDict): boolean => {
  const kind = inherited(widget, "FT")
  const outdated = formOf(doc)?.lookup(name("NeedAppearances")) === PDFBool.True
  const drawn = widget.lookupMaybe(name("AP"), PDFDict)?.has(name("N")) === true
  return (kind === name("Tx") || kind === name("Ch")) && (outdated || !drawn)
}

/**
 * Makes sure that no field covers what is about to be drawn on a page. Readers show fields on top of
 * the page, so one with a background would hide it. Such a field becomes a part of the page, as it
 * looks now, and one that the reader draws loses its background. All others stay as they are.
 */
export const uncover = (page: PDFPage, areas: readonly Box[]): void => {
  const annotations = page.node.Annots()
  const covering = dictionariesIn(annotations).filter((annotation) => {
    if (annotation.lookup(name("Subtype")) !== name("Widget") || !isVisible(annotation))
      return false
    // It is what shows a digital signature, so it isn't touched.
    if (isSignature(annotation) && isSigned(annotation)) return false
    const place = placeOf(annotation)
    return place !== undefined && areas.some((area) => overlap(area, place))
  })

  for (const widget of covering) {
    if (isLeftToReader(page.doc, widget)) {
      widget.lookupMaybe(name("MK"), PDFDict)?.delete(name("BG"))
      if (isOpaque(page.doc.context.lookup(appearanceOf(widget)))) widget.delete(name("AP"))
      continue
    }
    const ref = appearanceOf(widget)
    const place = placeOf(widget)
    if (ref === undefined || place === undefined) continue
    if (!isOpaque(page.doc.context.lookup(ref))) continue
    draw(page, widget, ref, place)
    const index =
      annotations?.asArray().findIndex((_, at) => annotations.lookup(at) === widget) ?? -1
    if (index !== -1) annotations?.remove(index)
    detach(page.doc, widget)
  }
}
