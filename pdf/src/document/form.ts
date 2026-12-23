import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRef,
  PDFStream,
  type PDFDocument,
} from "@cantoo/pdf-lib"

// `doc.getForm()` of pdf-lib is avoided here, as it removes a form's XFA part.

const name = PDFName.of
const hiddenFlag = 2
const noViewFlag = 32

export const formOf = ({ catalog }: PDFDocument): PDFDict | undefined =>
  catalog.lookupMaybe(name("AcroForm"), PDFDict)

/** An XFA form that a reader draws by itself. Its only page says that the reader is too old. */
export const isDynamic = (doc: PDFDocument): boolean =>
  formOf(doc)?.has(name("XFA")) === true &&
  doc.catalog.lookup(name("NeedsRendering")) === PDFBool.True

/** The fields or annotations in an array, whether they are written in place or somewhere else. */
export const dictionariesIn = (array: PDFArray | undefined): PDFDict[] =>
  array?.asArray().flatMap((_, index) => {
    const found = array.lookup(index)
    return found instanceof PDFDict ? [found] : []
  }) ?? []

/** What a field looks like now. A checkbox has one appearance for each of its states. */
export const appearanceOf = (widget: PDFDict): PDFRef | undefined => {
  const normal = widget.lookupMaybe(name("AP"), PDFDict)?.get(name("N"))
  if (normal === undefined) return undefined
  const found = widget.context.lookup(normal)
  if (found instanceof PDFStream) return normal instanceof PDFRef ? normal : undefined
  const state = widget.lookup(name("AS"))
  if (!(found instanceof PDFDict) || !(state instanceof PDFName)) return undefined
  const chosen = found.get(state)
  return chosen instanceof PDFRef ? chosen : undefined
}

export const isVisible = (widget: PDFDict): boolean => {
  const flags = widget.lookupMaybe(name("F"), PDFNumber)?.asNumber() ?? 0
  return (flags & (hiddenFlag | noViewFlag)) === 0
}
