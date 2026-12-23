import {
  PDFArray,
  PDFDict,
  PDFInvalidObject,
  PDFName,
  PDFRawStream,
  PDFStream,
  type PDFContext,
  type PDFObject,
  type PDFPageLeaf,
} from "@cantoo/pdf-lib"

import { refsIn } from "./edit.ts"
import { lettersOf, nameOf } from "./names.ts"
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
   * Whether a page or another thing keeps its whole list, because its code, or something that it
   * draws with, can't be read. Then nothing tells what in the list only other pages need.
   */
  isUnclear: (owner: PDFObject) => boolean
}

const kinds = ["XObject", "Font", "ExtGState", "ColorSpace", "Pattern", "Shading", "Properties"]
// These bytes are the only spaces in a PDF's code. `\s` has one more, which may be in a name.
// oxlint-disable-next-line no-control-regex
const mention = /\/([^\0\t\n\f\r /()<>[\]{}%]+)/g

/** Every name in some code, as `asString` gives them. Throws if the code can't be read. */
const mentionsIn = (
  code: readonly (PDFObject | undefined)[],
  context: PDFContext,
): ReadonlySet<string> => {
  const streams = code.flatMap((contents) => {
    const found = context.lookup(contents)
    return found instanceof PDFArray ? found.asArray().map((ref) => context.lookup(ref)) : [found]
  })
  const names = new Set<string>()
  for (const stream of streams) {
    if (stream === undefined) continue
    if (!(stream instanceof PDFRawStream)) throw new Error("The code can't be read.")
    for (const [, text = ""] of lettersOf(decode(stream)).matchAll(mention)) names.add(text)
  }
  // The same name may be written in several ways, with codes in place of letters.
  return new Set([...names].map((text) => nameOf(text).asString()))
}

/** Whether something isn't what it should be and leads to other objects, so it can't be ruled out. */
const isStray = (object: PDFObject): boolean =>
  !(object instanceof PDFDict) && refsIn(object).length > 0

/** What a list has of one kind. Throws if that can't be told. */
const entriesIn = (list: PDFDict, kind: string): [PDFName, PDFObject][] => {
  const group = list.lookup(name(kind))
  if (group === undefined) return []
  if (isStray(group)) throw new Error("The list can't be read.")
  return group instanceof PDFDict ? group.entries() : []
}

/** What annotations look like. */
const looksOf = (annotations: readonly PDFObject[], context: PDFContext): PDFStream[] => {
  const streamsIn = (value: PDFObject | undefined): PDFStream[] => {
    const found = context.lookup(value)
    if (found instanceof PDFStream) return [found]
    // One for each state, such as those of a checkbox.
    return found instanceof PDFDict ? found.values().flatMap(streamsIn) : []
  }
  return annotations.flatMap((value) => {
    const annotation = context.lookup(value)
    return annotation instanceof PDFDict ? streamsIn(annotation.get(name("AP"))) : []
  })
}

/** The code of something that draws: a drawing, a pattern or a font. */
const codeOf = (object: PDFObject): PDFObject[] | undefined => {
  const dict = object instanceof PDFStream ? object.dict : object
  if (!(dict instanceof PDFDict)) return undefined
  // A Type3 font draws each letter.
  const letters = dict.lookup(name("CharProcs"))
  if (letters instanceof PDFDict) return letters.values()
  if (object instanceof PDFStream) {
    const isDrawing =
      dict.has(name("Resources")) ||
      dict.has(name("PatternType")) ||
      dict.lookup(name("Subtype")) === name("Form")
    return isDrawing ? [object] : undefined
  }
  // A page to make others from, which isn't one of the document's own.
  const contents = dict.get(name("Contents"))
  return dict.lookup(name("Type")) === name("Template") && contents ? [contents] : undefined
}

/** What draws in an entry of a list: the entry itself, or what a graphics state leads to. */
const drawersIn = (value: PDFObject | undefined, context: PDFContext): PDFObject[] => {
  if (value === undefined) return []
  const object = context.lookup(value)
  if (object instanceof PDFInvalidObject) throw new Error("The entry can't be read.")
  if (object === undefined) return []
  if (codeOf(object) !== undefined) return [object]
  if (!(object instanceof PDFDict)) return []
  // A graphics state may have a mask that is a drawing, and a font. A pattern may have such a state.
  const mask = object.lookup(name("SMask"))
  const font = object.lookup(name("Font"))
  return [
    mask instanceof PDFDict ? mask.get(name("G")) : undefined,
    font instanceof PDFArray && font.size() > 0 ? font.get(0) : undefined,
    object.has(name("PatternType")) ? object.get(name("ExtGState")) : undefined,
  ].flatMap((next) => drawersIn(next, context))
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

  /** The names that something uses though its own list doesn't have them. */
  const missing = new Map<PDFObject, ReadonlySet<string>>()

  /**
   * The names that something leaves to the list of what draws it. That is all of them if it has no
   * list of its own. If it has one that lacks a name, readers look there too.
   */
  const borrowedBy = (drawer: PDFObject): Iterable<string> => {
    const dict = drawer instanceof PDFStream ? drawer.dict : drawer
    if (dict instanceof PDFDict && dict.has(name("Resources"))) {
      shorten(drawer)
      return missing.get(drawer) ?? []
    }
    return mentionsIn(codeOf(drawer) ?? [], context)
  }

  /** A list with only what is used by `code`, by the drawers that `code` leads to, and by `guests`. */
  const shortenList = (
    owner: PDFObject,
    list: PDFObject | undefined,
    code: readonly (PDFObject | undefined)[],
    guests: readonly PDFObject[] = [],
    whole: readonly string[] = [],
  ): PDFObject | undefined => {
    const resources = context.lookup(list)
    if (!(resources instanceof PDFDict)) {
      if (resources !== undefined && isStray(resources)) unclear.add(owner)
      return list
    }

    const names = new Set<string>()
    const add = (more: Iterable<string>) => {
      for (const text of more) names.add(text)
    }
    const isUsed = (kind: string, key: PDFName): boolean =>
      whole.includes(kind) ||
      names.has(key.asString()) ||
      // These are used without being mentioned.
      (kind === "ColorSpace" && key.asString().startsWith("/Default"))
    const usedOf = (kind: string) => entriesIn(resources, kind).filter(([key]) => isUsed(kind, key))

    try {
      const seen = new Set<PDFObject>()
      add(mentionsIn(code, context))
      let drawers = guests
      let count = -1
      // What is drawn with may mention more of the list, which may again.
      while (drawers.length > 0 || names.size > count) {
        count = names.size
        drawers.forEach((drawer) => add(borrowedBy(drawer)))
        drawers = kinds
          .flatMap(usedOf)
          .flatMap(([, value]) => drawersIn(value, context))
          .filter((drawer) => !seen.has(drawer) && seen.add(drawer))
      }
    } catch {
      unclear.add(owner)
      return list
    }

    const own = new Set(
      kinds.flatMap((kind) => entriesIn(resources, kind).map(([key]) => key.asString())),
    )
    missing.set(owner, new Set([...names].filter((text) => !own.has(text))))
    const copy = PDFDict.fromMapWithContext(new Map(resources.entries()), context)
    let isShorter = false
    kinds.forEach((kind) => {
      if (!(resources.lookup(name(kind)) instanceof PDFDict)) return
      const used = usedOf(kind)
      isShorter ||= used.length < entriesIn(resources, kind).length
      copy.set(name(kind), PDFDict.fromMapWithContext(new Map(used), context))
    })
    return isShorter ? copy : list
  }

  const shortenOwn = (object: PDFObject): PDFObject => {
    const before = object instanceof PDFStream ? object.dict : object
    const code = codeOf(object)
    if (code === undefined || !(before instanceof PDFDict)) return object
    const list = before.get(name("Resources"))
    const shorter = shortenList(object, list, code)
    if (shorter === undefined || shorter === list) return object
    const dict = PDFDict.fromMapWithContext(new Map(before.entries()), context)
    dict.set(name("Resources"), shorter)
    if (!(object instanceof PDFStream)) return dict
    return object instanceof PDFRawStream ? PDFRawStream.of(dict, object.contents) : object
  }

  const shorten = (object: PDFObject): PDFObject => {
    const known = shortened.get(object)
    if (known !== undefined) return known
    const dict = object instanceof PDFStream ? object.dict : object
    if (!(dict instanceof PDFDict) || !dict.has(name("Resources"))) return object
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
        const looks = looksOf(page.Annots()?.asArray() ?? [], context)
        pages.set(page, shortenList(page, list, [page.get(name("Contents"))], looks))
      }
      return pages.get(page)
    },
    shorten,
    ofForm: (list, annotations) =>
      shortenList(list, list, [], looksOf(annotations, context), ["Font"]) ?? list,
    isUnclear: (owner) => unclear.has(owner),
  }
}
