import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFRawStream,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFObject,
  type PDFPageLeaf,
} from "@cantoo/pdf-lib"

import { decode } from "./streams.ts"

const name = PDFName.of

/** What a page draws with, without what it only shares a list with. */
export type Resources = {
  of: (page: PDFPageLeaf) => PDFObject | undefined
  /** Pictures and the like that got a shorter list too. */
  changed: ReadonlyMap<PDFRef, PDFRawStream>
}

const kinds = ["XObject", "Font", "ExtGState", "ColorSpace", "Pattern", "Shading", "Properties"]
// A null byte is a space in a PDF's code.
// oxlint-disable-next-line no-control-regex
const mention = /\/([^\s\0/()<>[\]{}%]+)/g

/** Every name in a page's code. Throws if the code can't be read. */
const mentionsIn = (contents: PDFObject | undefined, context: PDFContext): Set<string> => {
  const found = context.lookup(contents)
  const streams =
    found instanceof PDFArray ? found.asArray().map((ref) => context.lookup(ref)) : [found]
  const names = new Set<string>()
  for (const stream of streams) {
    if (stream === undefined) continue
    if (!(stream instanceof PDFRawStream)) throw new Error("The code can't be read.")
    const code = new TextDecoder("latin1").decode(decode(stream))
    for (const [, text = ""] of code.matchAll(mention)) names.add(text)
  }
  return names
}

/** Letters may be written as codes, and defaults are used without being mentioned. */
const isMentioned = (key: PDFName, names: ReadonlySet<string>): boolean => {
  const text = key.asString().slice(1)
  return names.has(text) || !/^[\w.+-]+$/.test(text) || text.startsWith("Default")
}

/** Draws with its page's resources, so it may use any of them. */
const isDependent = (object: unknown): boolean => {
  const dict = object instanceof PDFStream ? object.dict : object
  if (!(dict instanceof PDFDict)) return false
  // A graphics state whose soft mask is a drawing.
  const mask = dict.lookup(name("SMask"))
  if (mask instanceof PDFDict && isDependent(mask.lookup(name("G")))) return true
  if (dict.has(name("Resources"))) return false
  return (
    dict.lookup(name("Subtype")) === name("Form") ||
    dict.lookup(name("Subtype")) === name("Type3") ||
    dict.lookup(name("PatternType")) !== undefined
  )
}

/**
 * Some programs give all pages one list of the document's pictures and fonts. A page taken out with
 * that list would bring the pictures of all the others, which people wouldn't expect to be in there.
 */
export const createResources = (context: PDFContext): Resources => {
  const pages = new Map<PDFPageLeaf, PDFObject | undefined>()
  const changed = new Map<PDFRef, PDFRawStream>()
  const seen = new Set<PDFRef>()

  const shorten = (list: PDFObject | undefined, code: () => Set<string>): PDFObject | undefined => {
    const resources = context.lookup(list)
    if (!(resources instanceof PDFDict)) return list
    let names: Set<string>
    try {
      names = code()
    } catch {
      return list
    }
    if ([...names].some((text) => text.includes("#"))) return list

    const groups = kinds.flatMap((kind) => {
      const group = resources.lookup(name(kind))
      if (!(group instanceof PDFDict)) return []
      const used = group.entries().filter(([key]) => isMentioned(key, names))
      return [{ kind, used, isShorter: used.length < group.keys().length }]
    })
    const values = groups.flatMap(({ used }) => used.map(([, value]) => value))
    if (values.some((value) => isDependent(context.lookup(value)))) return list

    values.forEach(visit)
    if (!groups.some(({ isShorter }) => isShorter)) return list
    const copy = PDFDict.fromMapWithContext(new Map(resources.entries()), context)
    groups.forEach(({ kind, used }) =>
      copy.set(name(kind), PDFDict.fromMapWithContext(new Map(used), context)),
    )
    return copy
  }

  /** A form is a drawing with a list of its own, which may be the same long one. */
  const visit = (value: PDFObject): void => {
    if (!(value instanceof PDFRef) || seen.has(value)) return
    seen.add(value)
    const form = context.lookup(value)
    if (!(form instanceof PDFRawStream)) return
    if (form.dict.lookup(name("Subtype")) !== name("Form")) return
    const list = form.dict.get(name("Resources"))
    const shorter = shorten(list, () => mentionsIn(value, context))
    if (shorter === undefined || shorter === list) return
    const dict = PDFDict.fromMapWithContext(new Map(form.dict.entries()), context)
    dict.set(name("Resources"), shorter)
    changed.set(value, PDFRawStream.of(dict, form.contents))
  }

  return {
    of: (page) => {
      if (!pages.has(page)) {
        const list = page.getInheritableAttribute(name("Resources"))
        pages.set(
          page,
          shorten(list, () => mentionsIn(page.get(name("Contents")), context)),
        )
      }
      return pages.get(page)
    },
    changed,
  }
}
