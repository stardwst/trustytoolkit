import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFRawStream,
  PDFStream,
  type PDFContext,
  type PDFObject,
  type PDFPageLeaf,
} from "@cantoo/pdf-lib"

import { decode } from "./streams.ts"

const name = PDFName.of

/** What things draw with, without what they only share a list with. */
export type Resources = {
  /** A page's list. */
  of: (page: PDFPageLeaf) => PDFObject | undefined
  /** The same drawing, pattern or font with a shorter list, if it has one of its own. */
  shorten: (object: PDFObject) => PDFObject
  /** A form's list, for fields that have none. They name its fonts, so those stay. */
  ofForm: (list: PDFObject, annotations: readonly PDFObject[]) => PDFObject
  /**
   * Whether a page or another thing keeps its whole list, because its code can't be read. Then
   * nothing tells what in the list only other pages need.
   */
  isUnclear: (owner: PDFObject) => boolean
}

const kinds = ["XObject", "Font", "ExtGState", "ColorSpace", "Pattern", "Shading", "Properties"]
// A null byte is a space in a PDF's code.
// oxlint-disable-next-line no-control-regex
const mention = /\/([^\s\0/()<>[\]{}%]+)/g

/** Every name in a page's code, as `asString` gives them. Throws if the code can't be read. */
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
  // The same name may be written in several ways, with codes in place of letters.
  return new Set([...names].map((text) => name(text.replace(/#[\da-f]{2}/gi, upper)).asString()))
}

const upper = (text: string): string => text.toUpperCase()

/** Some lists have defaults, which are used without being mentioned. */
const isMentioned = (key: PDFName, names: ReadonlySet<string>): boolean =>
  names.has(key.asString()) || key.asString().startsWith("/Default")

const valuesIn = (list: PDFObject | undefined, context: PDFContext): PDFObject[] => {
  const resources = context.lookup(list)
  if (!(resources instanceof PDFDict)) return []
  return kinds.flatMap((kind) => {
    const group = resources.lookup(name(kind))
    return group instanceof PDFDict ? group.values() : []
  })
}

/** What annotations look like, where that is drawn with the resources of something else. */
const dependentLooks = (annotations: readonly PDFObject[], context: PDFContext): PDFStream[] => {
  const streamsIn = (value: PDFObject | undefined): PDFStream[] => {
    const found = context.lookup(value)
    if (found instanceof PDFStream) return [found]
    // One for each state, such as those of a checkbox.
    return found instanceof PDFDict ? found.values().flatMap(streamsIn) : []
  }
  return annotations
    .flatMap((value) => {
      const annotation = context.lookup(value)
      return annotation instanceof PDFDict ? streamsIn(annotation.get(name("AP"))) : []
    })
    .filter(({ dict }) => !dict.has(name("Resources")))
}

/** The code of something with a list of its own, if it is one: a drawing, a pattern or a font. */
const codeOf = (object: PDFObject): PDFObject[] | undefined => {
  const dict = object instanceof PDFStream ? object.dict : object
  if (!(dict instanceof PDFDict) || !dict.has(name("Resources"))) return undefined
  if (object instanceof PDFStream) return [object]
  // A Type3 font draws each letter.
  const letters = dict.lookup(name("CharProcs"))
  if (letters instanceof PDFDict) return letters.values()
  // A page to make others from, which isn't one of the document's own.
  const contents = dict.get(name("Contents"))
  return dict.lookup(name("Type")) === name("Template") && contents ? [contents] : undefined
}

/**
 * Some programs give all pages one list of the document's pictures and fonts. A page taken out with
 * that list would bring the pictures of all the others, which people wouldn't expect to be in there.
 * The same list may also be that of a drawing, a note's looks, a pattern, a font or a form.
 */
export const createResources = (context: PDFContext): Resources => {
  const pages = new Map<PDFPageLeaf, PDFObject | undefined>()
  const shortened = new Map<PDFObject, PDFObject>()
  const unclear = new Set<PDFObject>()

  /**
   * The code in something that a page draws with, where it has no list of its own. It then uses the
   * page's, so what it mentions is needed too.
   */
  const guestsIn = (value: PDFObject | undefined, seen: Set<PDFObject>): PDFObject[] => {
    const object = context.lookup(value)
    const dict = object instanceof PDFStream ? object.dict : object
    if (object === undefined || !(dict instanceof PDFDict) || seen.has(object)) return []
    seen.add(object)
    // A graphics state may have a mask that is a drawing, and a font.
    const mask = dict.lookup(name("SMask"))
    if (mask instanceof PDFDict) return guestsIn(mask.get(name("G")), seen)
    const font = dict.lookup(name("Font"))
    if (font instanceof PDFArray && font.size() > 0) return guestsIn(font.get(0), seen)

    if (dict.has(name("Resources"))) {
      const own = shorten(object)
      const { dict: shorter } = own instanceof PDFStream ? own : { dict: own }
      const list = shorter instanceof PDFDict ? shorter.get(name("Resources")) : undefined
      return valuesIn(list, context).flatMap((inner) => guestsIn(inner, seen))
    }
    const letters = dict.lookup(name("CharProcs"))
    if (letters instanceof PDFDict) return letters.values()
    const isDrawing = dict.lookup(name("Subtype")) === name("Form") || dict.has(name("PatternType"))
    return object instanceof PDFStream && isDrawing ? [object] : []
  }

  const shortenList = (
    owner: PDFObject,
    list: PDFObject | undefined,
    code: () => (PDFObject | undefined)[],
    whole: readonly string[] = [],
  ): PDFObject | undefined => {
    const resources = context.lookup(list)
    if (!(resources instanceof PDFDict)) return list
    const names = new Set<string>()
    const usedOf = (kind: string): [PDFName, PDFObject][] => {
      const group = resources.lookup(name(kind))
      if (!(group instanceof PDFDict)) return []
      return group.entries().filter(([key]) => whole.includes(kind) || isMentioned(key, names))
    }

    const seen = new Set<PDFObject>()
    try {
      let next = code()
      while (next.length > 0) {
        next.forEach((contents) =>
          mentionsIn(contents, context).forEach((mentioned) => names.add(mentioned)),
        )
        next = kinds.flatMap(usedOf).flatMap(([, value]) => guestsIn(value, seen))
      }
    } catch {
      if (valuesIn(list, context).length > 0) unclear.add(owner)
      return list
    }

    const copy = PDFDict.fromMapWithContext(new Map(resources.entries()), context)
    let isShorter = false
    kinds.forEach((kind) => {
      const group = resources.lookup(name(kind))
      if (!(group instanceof PDFDict)) return
      const used = usedOf(kind)
      isShorter ||= used.length < group.keys().length
      copy.set(name(kind), PDFDict.fromMapWithContext(new Map(used), context))
    })
    return isShorter ? copy : list
  }

  const shortenOwn = (object: PDFObject): PDFObject => {
    const code = codeOf(object)
    if (code === undefined) return object
    const before = object instanceof PDFStream ? object.dict : object
    if (!(before instanceof PDFDict)) return object
    const list = before.get(name("Resources"))
    const shorter = shortenList(object, list, () => code)
    if (shorter === undefined || shorter === list) return object
    const dict = PDFDict.fromMapWithContext(new Map(before.entries()), context)
    dict.set(name("Resources"), shorter)
    if (!(object instanceof PDFStream)) return dict
    return object instanceof PDFRawStream ? PDFRawStream.of(dict, object.contents) : object
  }

  const shorten = (object: PDFObject): PDFObject => {
    const known = shortened.get(object)
    if (known !== undefined || codeOf(object) === undefined) return known ?? object
    // Two drawings may list each other.
    shortened.set(object, object)
    const result = shortenOwn(object)
    shortened.set(object, result)
    return result
  }

  return {
    of: (page) => {
      if (!pages.has(page)) {
        const list = page.getInheritableAttribute(name("Resources"))
        const looks = () => dependentLooks(page.Annots()?.asArray() ?? [], context)
        pages.set(
          page,
          shortenList(page, list, () => [page.get(name("Contents")), ...looks()]),
        )
      }
      return pages.get(page)
    },
    shorten,
    ofForm: (list, annotations) =>
      shortenList(list, list, () => dependentLooks(annotations, context), ["Font"]) ?? list,
    isUnclear: (owner) => unclear.has(owner),
  }
}
