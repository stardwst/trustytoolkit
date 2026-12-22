import {
  concatTransformationMatrix,
  decodePDFRawStream,
  drawObject,
  PDFArray,
  PDFBool,
  PDFButton,
  PDFDict,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFOptionList,
  PDFRawStream,
  PDFRef,
  PDFSignature,
  PDFStream,
  PDFString,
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

type Choice = PDFDropdown | PDFOptionList

const isChoice = (field: PDFField): field is Choice =>
  field instanceof PDFDropdown || field instanceof PDFOptionList

/** Whether a field needs an appearance. `outdated` says that the form's own can't be relied on. */
const isUndrawn = (field: PDFField, outdated: boolean): boolean => {
  if (field instanceof PDFTextField || isChoice(field)) {
    return outdated || field.needsAppearancesUpdate()
  }
  // pdf-lib would also redraw a checkbox that has no appearance for "off", and change its mark.
  const hasNone = field.acroField
    .getWidgets()
    .some(({ dict }) => dict.lookupMaybe(name("AP"), PDFDict)?.has(name("N")) !== true)
  return hasNone && field.needsAppearancesUpdate()
}

/** pdf-lib draws a choice as it is stored, such as "DE". People see what it stands for. */
const showChoice = (field: Choice): void => {
  const options = field.acroField.getOptions()
  const shown = field.acroField.getValues().map((stored) => {
    const text = stored.decodeText()
    return options.find(({ value }) => value.decodeText() === text)?.display ?? stored
  })
  if (shown.length === 0) return
  field.acroField.dict.set(name("V"), field.doc.context.obj(shown))
}

const textOf = (field: PDFField): string => {
  if (field instanceof PDFTextField) return field.getText() ?? ""
  if (field instanceof PDFDropdown) return field.getSelected().join("")
  if (field instanceof PDFOptionList) return field.getOptions().join("")
  if (!(field instanceof PDFButton)) return ""
  return field.acroField
    .getWidgets()
    .map((widget) => widget.getAppearanceCharacteristics()?.getCaptions().normal)
    .join("")
}

/**
 * Gives an appearance to the fields that leave it to the reader. Throws if it would lose a letter:
 * the font for this has only Western European ones, and pdf-lib writes "?" for any other.
 */
const complete = (doc: PDFDocument, dict: PDFDict): void => {
  const form = doc.getForm()
  const outdated = isTrue(dict.lookup(name("NeedAppearances")))
  const fields = form.getFields().filter((field) => isUndrawn(field, outdated))
  fields.filter(isChoice).forEach(showChoice)

  if (fields.some((field) => field instanceof PDFTextField && field.isPassword() && textOf(field)))
    throw new Error("A password would become readable.")

  const font = form.getDefaultFont()
  const letters = new Set(font.getCharacterSet())
  const isLost = (letter: string) => !letters.has(letter.codePointAt(0) ?? 0)
  if (Array.from(fields.map(textOf).join("").replace(/\s/g, "")).some(isLost)) {
    throw new Error("A field has letters that can't be drawn.")
  }
  fields.forEach((field) => field.defaultUpdateAppearances(font))
}

/** A field's value may be written in the field that it is a part of. */
const valueOf = (widget: PDFDict): unknown => {
  const seen = new Set<PDFDict>()
  let field: PDFDict | undefined = widget
  while (field !== undefined && !seen.has(field)) {
    seen.add(field)
    const value = field.lookup(name("V"))
    if (value !== undefined) return value
    field = field.lookupMaybe(name("Parent"), PDFDict)
  }
  return undefined
}

/** Whether a field shows something that nothing in the file says how to draw. */
const isLeftOut = (widget: PDFDict): boolean => {
  if (!isVisible(widget) || widget.lookupMaybe(name("AP"), PDFDict)?.has(name("N"))) return false
  const value = valueOf(widget)
  if (value instanceof PDFString || value instanceof PDFHexString) return value.decodeText() !== ""
  if (value instanceof PDFName) return value !== name("Off")
  return value instanceof PDFStream || (value instanceof PDFArray && value.size() > 0)
}

/**
 * Whether a page's own contents leave its coordinates changed, so that what is drawn after them ends
 * up elsewhere. pdf-lib makes up for one `q`, which saves them, without its `Q`.
 */
const isUnbalanced = (page: PDFPage): boolean => {
  const contents = page.node.Contents()
  const streams =
    contents instanceof PDFArray
      ? contents.asArray().map((_, index) => contents.lookup(index))
      : [contents]
  const code = streams
    .filter((stream) => stream instanceof PDFRawStream)
    .map((stream) => new TextDecoder("latin1").decode(decodePDFRawStream(stream).decode()))
    .join("\n")
    .replace(/\((?:\\[^]|[^\\()])*\)/g, "()")
  const count = (operator: RegExp) => code.match(operator)?.length ?? 0
  return count(/(?<!\S)q(?!\S)/g) - count(/(?<!\S)Q(?!\S)/g) > 1
}

/**
 * Turns a form's fields into plain parts of their pages, so that they look the same in every reader.
 * Throws if a page would then look different. The form then has to stay a form: see `keepForm`.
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
    if (widgets.some((index) => isLeftOut(annotations.lookup(index, PDFDict)))) {
      throw new Error("A field has a value that can't be drawn.")
    }
    if (isUnbalanced(page)) throw new Error("The fields would end up in the wrong place.")

    widgets.forEach((index) => draw(page, annotations.lookup(index, PDFDict), resources))
    const others = indexes.filter((index) => !widgets.includes(index))
    page.node.set(name("Annots"), doc.context.obj(others.map((index) => annotations.get(index))))
  }
}
