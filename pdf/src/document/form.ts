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

/** What a field says itself, or the field that it is a part of. */
export const inherited = (field: PDFDict, key: string): unknown => {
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

/** What a field looks like now. A checkbox has one appearance for each of its states. */
export const appearanceOf = (widget: PDFDict): PDFRef | undefined => {
  const looks = widget.lookup(name("AP"))
  const normal = looks instanceof PDFDict ? looks.get(name("N")) : undefined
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
