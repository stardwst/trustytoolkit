import {
  concatTransformationMatrix,
  drawObject,
  PDFArray,
  PDFBool,
  PDFDict,
  PDFDropdown,
  PDFName,
  PDFNumber,
  PDFOptionList,
  PDFRef,
  PDFSignature,
  PDFStream,
  PDFTextField,
  popGraphicsState,
  pushGraphicsState,
  type PDFDocument,
  type PDFField,
  type PDFPage,
} from "@cantoo/pdf-lib"

type Box = { left: number; bottom: number; right: number; top: number }

const name = PDFName.of
const hiddenFlag = 2
const noViewFlag = 32

const formOf = (doc: PDFDocument) => doc.catalog.lookupMaybe(name("AcroForm"), PDFDict)

const isTrue = (value: unknown) => value === PDFBool.True

/** Whether merging would break a digital signature. An empty signature field has nothing to break. */
export const isSigned = (doc: PDFDocument): boolean =>
  formOf(doc) !== undefined &&
  doc
    .getForm()
    .getFields()
    .some(
      (field) =>
        field instanceof PDFSignature && field.acroField.dict.lookup(name("V")) !== undefined,
    )

/** An XFA form that a reader draws by itself. Its only page says that the reader is too old. */
export const isDynamic = (doc: PDFDocument): boolean =>
  formOf(doc)?.has(name("XFA")) === true && isTrue(doc.catalog.lookup(name("NeedsRendering")))

const numbersOf = (array: PDFArray | undefined): number[] =>
  array?.asArray().map((_, index) => array.lookup(index, PDFNumber).asNumber()) ?? []

const boxAround = (points: [number, number][]): Box => {
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  return {
    left: Math.min(...xs),
    bottom: Math.min(...ys),
    right: Math.max(...xs),
    top: Math.max(...ys),
  }
}

/** Where an appearance ends up by itself, before it is fitted into its field. */
const boundsOf = (appearance: PDFDict): Box | undefined => {
  const [x1, y1, x2, y2] = numbersOf(appearance.lookupMaybe(name("BBox"), PDFArray))
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = numbersOf(
    appearance.lookupMaybe(name("Matrix"), PDFArray),
  )
  if (x1 === undefined || y1 === undefined || x2 === undefined || y2 === undefined) return undefined
  const corners: [number, number][] = [
    [x1, y1],
    [x1, y2],
    [x2, y1],
    [x2, y2],
  ]
  return boxAround(corners.map(([x, y]) => [a * x + c * y + e, b * x + d * y + f]))
}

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

/** Draws a field's appearance on its page, fitted into its place as a PDF reader would. */
const draw = (page: PDFPage, widget: PDFDict, resources: PDFDict | undefined): void => {
  const ref = appearanceOf(widget)
  const appearance = ref && widget.context.lookup(ref)
  if (ref === undefined || !(appearance instanceof PDFStream) || !isVisible(widget)) return

  const bounds = boundsOf(appearance.dict)
  const [x1, y1, x2, y2] = numbersOf(widget.lookupMaybe(name("Rect"), PDFArray))
  if (x1 === undefined || y1 === undefined || x2 === undefined || y2 === undefined) return
  const place = boxAround([
    [x1, y1],
    [x2, y2],
  ])
  if (bounds === undefined || bounds.right === bounds.left || bounds.top === bounds.bottom) return

  // Readers don't need these in a field, but do in what is drawn on a page.
  appearance.dict.set(name("Type"), name("XObject"))
  appearance.dict.set(name("Subtype"), name("Form"))
  if (resources !== undefined && !appearance.dict.has(name("Resources"))) {
    appearance.dict.set(name("Resources"), resources)
  }

  const width = (place.right - place.left) / (bounds.right - bounds.left)
  const height = (place.top - place.bottom) / (bounds.top - bounds.bottom)
  page.pushOperators(
    pushGraphicsState(),
    concatTransformationMatrix(
      width,
      0,
      0,
      height,
      place.left - bounds.left * width,
      place.bottom - bounds.bottom * height,
    ),
    drawObject(page.node.newXObject("Field", ref)),
    popGraphicsState(),
  )
}

type Written = PDFTextField | PDFDropdown | PDFOptionList

const isWritten = (field: PDFField): field is Written =>
  field instanceof PDFTextField || field instanceof PDFDropdown || field instanceof PDFOptionList

const textOf = (field: Written): string =>
  field instanceof PDFTextField ? (field.getText() ?? "") : field.getSelected().join("")

/**
 * Gives an appearance to the fields that leave it to the reader. Throws if it would lose a letter:
 * the font for this has only Western European ones, and pdf-lib writes "?" for any other.
 */
const complete = (doc: PDFDocument, dict: PDFDict): void => {
  const form = doc.getForm()
  const fields = form.getFields().filter(isWritten)
  if (isTrue(dict.lookup(name("NeedAppearances")))) {
    fields.forEach((field) => form.markFieldAsDirty(field.ref))
  }
  const letters = new Set(form.getDefaultFont().getCharacterSet())
  const drawn = fields.filter((field) => field.needsAppearancesUpdate()).map(textOf)
  const isLost = (letter: string) => !letters.has(letter.codePointAt(0) ?? 0)
  if (Array.from(drawn.join("").replace(/\s/g, "")).some(isLost))
    throw new Error("A field has letters that can't be drawn.")
  form.updateFieldAppearances()
}

/**
 * Turns a form's fields into plain parts of their pages, because a form doesn't survive a merge.
 * pdf-lib has a `flatten` too, but it deletes a field that it can't draw, along with its value.
 */
export const flatten = (doc: PDFDocument): void => {
  const form = formOf(doc)
  if (form !== undefined) complete(doc, form)
  const resources = form?.lookupMaybe(name("DR"), PDFDict)

  for (const page of doc.getPages()) {
    const annotations = page.node.Annots()
    if (annotations === undefined) continue
    const isWidget = (index: number) => {
      const annotation = annotations.lookup(index)
      return annotation instanceof PDFDict && annotation.lookup(name("Subtype")) === name("Widget")
    }
    const indexes = annotations.asArray().map((_, index) => index)
    const widgets = indexes.filter(isWidget)
    if (widgets.length === 0) continue

    widgets.forEach((index) => draw(page, annotations.lookup(index, PDFDict), resources))
    const others = indexes.filter((index) => !widgets.includes(index))
    page.node.set(name("Annots"), doc.context.obj(others.map((index) => annotations.get(index))))
  }
}
