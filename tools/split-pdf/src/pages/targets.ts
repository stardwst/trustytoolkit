import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFRef,
  PDFString,
  type PDFDocument,
  type PDFObject,
} from "@cantoo/pdf-lib"

import { entriesOf, treeOf } from "./tree.ts"

const name = PDFName.of

/** Finds the page that a link, a bookmark or the like leads to. */
export type Targets = {
  /** The page that an annotation, a bookmark or an action leads to, if it leads to one. */
  of: (holder: PDFDict) => PDFRef | undefined
  /** The document's named places, without those on other pages. */
  named: (keeps: (page: PDFRef) => boolean) => { tree?: PDFDict; dict?: PDFDict }
}

const textOf = (value: PDFObject | undefined): string | undefined =>
  value instanceof PDFName || value instanceof PDFString || value instanceof PDFHexString
    ? value.decodeText()
    : undefined

export const targetsOf = ({ catalog, context }: PDFDocument): Targets => {
  const names = catalog.lookupMaybe(name("Names"), PDFDict)
  const tree = entriesOf(names?.lookupMaybe(name("Dests"), PDFDict), "Names")
  // How PDFs up to version 1.1 did it. Some programs still do.
  const dict = catalog.lookupMaybe(name("Dests"), PDFDict)

  const pageAt = (value: PDFObject | undefined): PDFRef | undefined => {
    const found = context.lookup(value)
    const place = found instanceof PDFDict ? found.lookup(name("D")) : found
    const page = place instanceof PDFArray && place.size() > 0 ? place.get(0) : undefined
    return page instanceof PDFRef ? page : undefined
  }

  const places = new Map<string, PDFRef | undefined>([
    ...tree.map(([key, value]) => [textOf(key) ?? "", pageAt(value)] as const),
    ...(dict?.entries() ?? []).map(([key, value]) => [key.decodeText(), pageAt(value)] as const),
  ])

  const follow = (value: PDFObject | undefined): PDFRef | undefined => {
    const text = textOf(value)
    return text === undefined ? pageAt(value) : places.get(text)
  }

  const of = (holder: PDFDict): PDFRef | undefined => {
    const place = holder.lookup(name("Dest"))
    if (place !== undefined) return follow(place)
    const action = holder.lookup(name("A")) ?? holder
    if (!(action instanceof PDFDict) || action.lookup(name("S")) !== name("GoTo")) return undefined
    return follow(action.lookup(name("D")))
  }

  return {
    of,
    named: (keeps) => {
      const isKept = (value: PDFObject): boolean => {
        const page = pageAt(value)
        return page === undefined || keeps(page)
      }
      const entries = tree.filter(([, value]) => isKept(value))
      const rest = dict?.entries().filter(([, value]) => isKept(value)) ?? []
      return {
        tree: entries.length > 0 ? treeOf(context, "Names", entries) : undefined,
        dict: rest.length > 0 ? PDFDict.fromMapWithContext(new Map(rest), context) : undefined,
      }
    },
  }
}
