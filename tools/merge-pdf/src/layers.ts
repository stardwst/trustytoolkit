import { PDFArray, PDFDict, PDFName, PDFStream, type PDFDocument } from "@cantoo/pdf-lib"

const name = PDFName.of

/** Every dictionary in a document, including those inside others. */
const dictionariesOf = (doc: PDFDocument): PDFDict[] => {
  const found: PDFDict[] = []
  const open: unknown[] = doc.context.enumerateIndirectObjects().map(([, object]) => object)
  while (open.length > 0) {
    const object = open.pop()
    if (object instanceof PDFDict) {
      found.push(object)
      object.values().forEach((value) => open.push(value))
    } else if (object instanceof PDFStream) {
      open.push(object.dict)
    } else if (object instanceof PDFArray) {
      object.asArray().forEach((value) => open.push(value))
    }
  }
  return found
}

const isType = (dict: PDFDict, type: string) => dict.lookup(name("Type")) === name(type)

/** Shown only while some layer is off, or by a formula. */
const isConditional = (dict: PDFDict): boolean => {
  const policy = dict.lookup(name("P"))
  return (
    isType(dict, "OCMD") &&
    (dict.has(name("VE")) || policy === name("AllOff") || policy === name("AnyOff"))
  )
}

const isOffOnScreen = (dict: PDFDict): boolean =>
  isType(dict, "OCG") &&
  dict
    .lookupMaybe(name("Usage"), PDFDict)
    ?.lookupMaybe(name("View"), PDFDict)
    ?.lookup(name("ViewState")) === name("OFF")

/**
 * Whether a document has content that readers may hide. What hides it is written outside the pages,
 * so merging would show it.
 */
export const hasHiddenLayers = (doc: PDFDocument): boolean => {
  const layers = doc.catalog.lookupMaybe(name("OCProperties"), PDFDict)
  if (layers === undefined) return false
  const initial = layers.lookupMaybe(name("D"), PDFDict)
  if ((initial?.lookupMaybe(name("OFF"), PDFArray)?.size() ?? 0) > 0) return true
  if (initial?.lookup(name("BaseState")) === name("OFF")) return true
  const automatic = (initial?.lookupMaybe(name("AS"), PDFArray)?.size() ?? 0) > 0
  return dictionariesOf(doc).some(
    (dict) => isConditional(dict) || (automatic && isOffOnScreen(dict)),
  )
}
