import type * as mupdf from "mupdf"

type Test = (value: mupdf.PDFObject) => boolean

/** The file that is looked at, and the numbers of its objects that were looked at already. */
type Look = { doc: mupdf.PDFDocument; bytes: Uint8Array; seen: Set<number> }

/** Whether a value is of any kind but `null`. Each of these looks at what a reference leads to. */
const isSomething = (value: mupdf.PDFObject): boolean =>
  value.isDictionary() ||
  value.isArray() ||
  value.isName() ||
  value.isNumber() ||
  value.isString() ||
  value.isBoolean()

/**
 * A reference that leads to nothing, as its object is missing or MuPDF can't parse it. Saving writes
 * `null` for it. `isNull` says `false` for any reference. `resolve` must not be used to find out, as
 * saving a document afterwards leaves out the data of its streams.
 */
const isLost = (value: mupdf.PDFObject): boolean => value.isIndirect() && !isSomething(value)

const chunk = 1 << 24

/** Longer than what starts an object, such as `12 0 obj`. */
const overlap = 64

/** Whether an object starts anywhere in the file. One that is packed with others isn't found. */
const isWritten = (bytes: Uint8Array, number: number): boolean => {
  const start = new RegExp(`(?<![0-9])${number}\\s+[0-9]+\\s+obj`)
  const decoder = new TextDecoder("latin1")
  // In parts, as a large file is too long for one string.
  for (let at = 0; at < bytes.length; at += chunk) {
    if (start.test(decoder.decode(bytes.subarray(at, at + chunk + overlap)))) return true
  }
  return false
}

/**
 * Whether a reference leads to nothing although the file had something there. Some programs leave
 * references to objects that they never wrote, which loses nothing. A file that MuPDF had to repair
 * may have been cut off, so there every such reference counts.
 */
const isBroken = (value: mupdf.PDFObject, { doc, bytes }: Look): boolean =>
  isLost(value) && (doc.wasRepaired() || isWritten(bytes, value.asIndirect()))

const every = (holder: mupdf.PDFObject, test: (value: mupdf.PDFObject, key: string) => boolean) => {
  let passes = true
  holder.forEach((value, key) => {
    passes &&= test(value, String(key))
  })
  return passes
}

const isStream: Test = (value) => value.isStream()
/** A stream counts as one too. */
const isDictionary: Test = (value) => value.isDictionary()

/** What has to be found under a name, wherever it is among the things that a page draws with. */
const expected = new Map<string, Test>([
  ["FontDescriptor", isDictionary],
  ["FontFile", isStream],
  ["FontFile2", isStream],
  ["FontFile3", isStream],
  ["ToUnicode", (value) => value.isStream() || value.isName()],
  // A `null` that is written out was never there to lose.
  [
    "DescendantFonts",
    (value) => value.isArray() && every(value, (font) => isDictionary(font) || !font.isIndirect()),
  ],
  ["CharProcs", (value) => value.isDictionary() && every(value, isStream)],
])

/**
 * Ways back up the document, notes that programs keep, which nothing is drawn with, and lengths,
 * which saving works out anew.
 */
const ignored = new Set([
  "Parent",
  "Metadata",
  "PieceInfo",
  "Length",
  "Length1",
  "Length2",
  "Length3",
])

/** Whether a value, and everything that it leads to, is there. */
const isThere = (value: mupdf.PDFObject, look: Look): boolean => {
  if (value.isIndirect()) {
    const number = value.asIndirect()
    if (look.seen.has(number)) return true
    if (isBroken(value, look)) return false
    look.seen.add(number)
  }
  if (value.isArray()) return every(value, (entry) => isThere(entry, look))
  if (!value.isDictionary()) return true
  return every(value, (entry, key) => {
    if (ignored.has(key) || entry.isNull()) return true
    if (key === "Resources") return hasResources(entry, look)
    return (expected.get(key)?.(entry) ?? true) && isThere(entry, look)
  })
}

/** Fonts, images, and other drawings that are used again are dictionaries or streams. */
const hasResources = (resources: mupdf.PDFObject, look: Look): boolean =>
  !isLost(resources) &&
  every(resources.get("Font"), isDictionary) &&
  every(resources.get("XObject"), isDictionary) &&
  isThere(resources, look)

const listOf = (value: mupdf.PDFObject): mupdf.PDFObject[] => {
  if (!value.isArray()) return value.isNull() ? [] : [value]
  const entries: mupdf.PDFObject[] = []
  value.forEach((entry) => entries.push(entry))
  return entries
}

/** An annotation, and how it looks: a drawing, or one for each of its states. */
const hasAnnotation = (annotation: mupdf.PDFObject, look: Look): boolean => {
  if (isBroken(annotation, look)) return false
  // MuPDF can't look anything up in what isn't there.
  if (!annotation.isDictionary()) return true
  const appearance = annotation.get("AP")
  return appearance.isNull() || isThere(appearance, look)
}

/** Whether what a page draws, and draws with, is there. */
export const isWhole = (page: mupdf.PDFObject, look: Look): boolean => {
  if (!page.isDictionary()) return false
  const contents = page.get("Contents")
  if (isLost(contents) || !listOf(contents).every(isStream)) return false
  const resources = page.getInheritable("Resources")
  // A blank page may have none.
  if (!resources.isNull() && !hasResources(resources, look)) return false
  const annotations = page.get("Annots")
  if (isBroken(annotations, look)) return false
  return listOf(annotations).every((annotation) => hasAnnotation(annotation, look))
}

const kindOf = (value: mupdf.PDFObject): string => {
  if (value.isStream()) return "stream"
  if (value.isDictionary()) return "dictionary"
  if (value.isArray()) return "array"
  return value.isName() ? "name" : "nothing"
}

/** What a page can't be shown without, and what it can have besides. */
const needed = ["XObject", "Font"]
const others = ["ExtGState", "ColorSpace", "Pattern", "Shading"]

/** The names that a page draws with, and what kind of thing each of them stands for. */
const namesOf = (resources: mupdf.PDFObject, category: string): string[] => {
  const names: string[] = []
  resources.get(category).forEach((value, name) => {
    const kind = kindOf(value)
    // A reference that leads to nothing is only worth noting where something is needed.
    if (!value.isNull() && (kind !== "nothing" || needed.includes(category))) {
      names.push(`${category} ${name} ${kind}`)
    }
  })
  return names.toSorted()
}

/** What a page has, as far as can be told without reading what its streams hold. */
const outlineOf = (page: mupdf.PDFObject): string => {
  const resources = page.getInheritable("Resources")
  return JSON.stringify([
    listOf(page.get("Contents")).map(kindOf),
    resources.isNull()
      ? []
      : [...needed, ...others].flatMap((category) => namesOf(resources, category)),
    listOf(page.get("Annots")).filter(isDictionary).length,
  ])
}

/** What each page of a document has, to compare the document with what was made from it. */
export const outline = (doc: mupdf.PDFDocument): string[] =>
  Array.from({ length: doc.countPages() }, (_, index) => outlineOf(doc.findPage(index)))

/** Whether a document still has the pages that an outline was made of, and what they had. */
export const keeps = (doc: mupdf.PDFDocument, before: readonly string[]): boolean => {
  const after = outline(doc)
  return after.length === before.length && after.every((page, index) => page === before[index])
}
