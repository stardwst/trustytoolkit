import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFObjectCopier,
  PDFRef,
  PDFString,
  type PDFDocument,
  type PDFPage,
} from "@cantoo/pdf-lib"

const name = PDFName.of

/** A page's fields, each of which has a reference, as a form lists them by it. */
const widgetsOf = ({ doc, node }: PDFPage): PDFRef[] => {
  const annotations = node.Annots()
  if (annotations === undefined) return []
  return annotations.asArray().flatMap((entry, index) => {
    const annotation = annotations.lookup(index)
    if (!(annotation instanceof PDFDict)) return []
    if (annotation.lookup(name("Subtype")) !== name("Widget")) return []
    if (entry instanceof PDFRef) return [entry]
    const ref = doc.context.register(annotation)
    annotations.set(index, ref)
    return [ref]
  })
}

/** The outermost field that a field is a part of, along with everything on the way there. */
const pathToRoot = (doc: PDFDocument, widget: PDFRef): PDFRef[] => {
  const path = [widget]
  let parent = doc.context.lookup(widget, PDFDict).get(name("Parent"))
  while (parent instanceof PDFRef && !path.includes(parent)) {
    const field = doc.context.lookup(parent)
    if (!(field instanceof PDFDict)) break
    path.push(parent)
    parent = field.get(name("Parent"))
  }
  return path
}

/** Makes a field use fonts by their new names. It names them in a piece of PDF code. */
const renameFonts = (field: PDFDict, names: ReadonlyMap<string, string>): void => {
  const code = field.lookup(name("DA"))
  if (!(code instanceof PDFString || code instanceof PDFHexString)) return
  const renamed = code
    .decodeText()
    .replace(/\/([^\s/()<>[\]{}%]+)/g, (whole, font: string) =>
      names.has(font) ? `/${names.get(font)}` : whole,
    )
  field.set(name("DA"), PDFString.of(renamed))
}

const childOf = (dict: PDFDict, key: string): PDFDict => {
  const found = dict.lookupMaybe(name(key), PDFDict)
  if (found !== undefined) return found
  const created = dict.context.obj({})
  dict.set(name(key), created)
  return created
}

/** Adds a form's fonts to those of the merged one. Returns new names for those already taken. */
const addFonts = (fonts: PDFDict, added: PDFDict, suffix: number): Map<string, string> => {
  const renamed = new Map<string, string>()
  for (const [key, font] of added.entries()) {
    const old = key.decodeText()
    const unique = fonts.has(key) ? `${old}_${suffix}` : old
    if (unique !== old) renamed.set(old, unique)
    fonts.set(name(unique), font)
  }
  return renamed
}

/**
 * Carries a form over as a form, for a reader to draw as it did before. That works in any language,
 * while drawing the fields here takes a font with all of their letters.
 *
 * `pages` are those of `source`, already copied into `target`. Their fields become parts of one
 * field for each file, so that fields with the same name in two files stay apart.
 */
export const keepForm = (source: PDFDocument, target: PDFDocument, pages: PDFPage[]): void => {
  const { context } = target
  const original = source.catalog.lookupMaybe(name("AcroForm"), PDFDict)
  const form = childOf(target.catalog, "AcroForm")
  const files = form.lookupMaybe(name("Fields"), PDFArray) ?? context.obj([])
  form.set(name("Fields"), files)
  const number = files.size() + 1

  const paths = pages.flatMap(widgetsOf).map((widget) => pathToRoot(target, widget))
  const fields = [...new Set(paths.flat())].map((ref) => context.lookup(ref, PDFDict))
  const roots = [...new Set(paths.flatMap((path) => path.slice(-1)))]

  const file = context.obj({ T: PDFString.of(`File ${number}`), Kids: roots })
  const parent = context.register(file)
  roots.forEach((ref, index) => {
    const root = context.lookup(ref, PDFDict)
    root.set(name("Parent"), parent)
    if (!root.has(name("T"))) root.set(name("T"), PDFString.of(`Field ${index + 1}`))
  })
  // A signature is no longer valid, and readers would warn about it. What it looks like stays.
  fields
    .filter((field) => field.lookup(name("FT")) === name("Sig"))
    .forEach((field) => field.delete(name("V")))

  if (original !== undefined) {
    const copier = PDFObjectCopier.for(source.context, context)
    for (const key of ["DA", "Q"]) {
      const value = original.lookup(name(key))
      if (value !== undefined) file.set(name(key), copier.copy(value))
    }
    const resources = original.lookupMaybe(name("DR"), PDFDict)
    const added = resources?.lookupMaybe(name("Font"), PDFDict)
    if (added !== undefined) {
      const fonts = childOf(childOf(form, "DR"), "Font")
      const names = addFonts(fonts, copier.copy(added), number)
      ;[file, ...fields].forEach((field) => renameFonts(field, names))
    }
    if (original.lookup(name("NeedAppearances")) === PDFBool.True) {
      form.set(name("NeedAppearances"), PDFBool.True)
    }
  }
  files.push(parent)
}
