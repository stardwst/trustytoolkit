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
  PDFStream,
  PDFString,
  PDFTextField,
  popGraphicsState,
  pushGraphicsState,
  type PDFDocument,
  type PDFField,
  type PDFPage,
} from "@cantoo/pdf-lib"
import { appearanceOf, formOf, isVisible, strip, toStamp } from "@trustytoolkit/pdf/form"

type Box = { left: number; bottom: number; right: number; top: number }

const name = PDFName.of

const isTrue = (value: unknown) => value === PDFBool.True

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

/** Where an annotation is on its page. */
const placeOf = (annotation: PDFDict): Box | undefined => {
  const [x1, y1, x2, y2] = numbersOf(annotation.lookupMaybe(name("Rect"), PDFArray))
  if (x1 === undefined || y1 === undefined || x2 === undefined || y2 === undefined) return undefined
  return boxAround([
    [x1, y1],
    [x2, y2],
  ])
}

const isOver = (one: Box, other: Box): boolean =>
  one.left < other.right &&
  other.left < one.right &&
  one.bottom < other.top &&
  other.bottom < one.top

const subtypeOf = (annotation: PDFDict): unknown => annotation.lookup(name("Subtype"))

/** Whether people see an annotation on the page. A link's text is a part of the page itself. */
const isSeen = (annotation: PDFDict): boolean =>
  isVisible(annotation) && ![name("Link"), name("Popup")].includes(subtypeOf(annotation) as PDFName)

/**
 * Draws a field's appearance on its page, fitted into its place as a PDF reader would. Readers show
 * annotations above everything that is drawn on a page. So a field over one of `below` stays an
 * annotation too, but only as a picture. Gives its place then.
 */
const draw = (
  page: PDFPage,
  widget: PDFDict,
  resources: PDFDict | undefined,
  below: Box[],
): Box | undefined => {
  const ref = appearanceOf(widget)
  const appearance = ref && widget.context.lookup(ref)
  if (ref === undefined || !(appearance instanceof PDFStream) || !isVisible(widget))
    return undefined

  const bounds = boundsOf(appearance.dict)
  const place = placeOf(widget)
  if (place === undefined || bounds === undefined) return undefined
  if (bounds.right === bounds.left || bounds.top === bounds.bottom) return undefined

  // Readers don't need these in a field, but do in what is drawn on a page.
  appearance.dict.set(name("Type"), name("XObject"))
  appearance.dict.set(name("Subtype"), name("Form"))
  if (resources !== undefined && !appearance.dict.has(name("Resources"))) {
    appearance.dict.set(name("Resources"), resources)
  }

  if (below.some((other) => isOver(place, other))) {
    strip(widget)
    toStamp(widget)
    widget.set(name("AP"), widget.context.obj({ N: ref }))
    return place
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
  return undefined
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
      return annotation instanceof PDFDict && subtypeOf(annotation) === name("Widget")
    }
    const indexes = annotations.asArray().map((_, index) => index)
    const widgets = indexes.filter(isWidget)
    if (widgets.length === 0) continue
    if (widgets.some((index) => isLeftOut(annotations.lookup(index, PDFDict)))) {
      throw new Error("A field has a value that can't be drawn.")
    }
    if (isUnbalanced(page)) throw new Error("The fields would end up in the wrong place.")

    /** Where something stays above the page, in the order in which readers show it. */
    const above: Box[] = []
    const others = indexes.filter((index) => {
      const annotation = annotations.lookup(index)
      if (!(annotation instanceof PDFDict)) return true
      const place = isWidget(index)
        ? draw(page, annotation, resources, above)
        : isSeen(annotation) && placeOf(annotation)
      if (place) above.push(place)
      return !isWidget(index) || place !== undefined
    })
    page.node.set(name("Annots"), doc.context.obj(others.map((index) => annotations.get(index))))
  }
}
