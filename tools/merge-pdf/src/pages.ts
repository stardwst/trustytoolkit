import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNull,
  PDFPageLeaf,
  PDFPageTree,
  PDFRef,
  PDFStream,
  type PDFDocument,
} from "@cantoo/pdf-lib"

const name = PDFName.of

const isPage = (object: unknown) => object instanceof PDFPageLeaf || object instanceof PDFPageTree

/** Removes what leads to a page from everything that belongs to another. */
const prune = (doc: PDFDocument, page: PDFPageLeaf, seen: Set<unknown>): void => {
  const open: unknown[] = page
    .entries()
    .filter(([key]) => key !== name("Parent"))
    .map(([, value]) => (value instanceof PDFRef ? doc.context.lookup(value) : value))

  /** Whether the value leads to a page. If it doesn't, what is in it has to be looked at too. */
  const leadsToPage = (value: unknown): boolean => {
    const object = value instanceof PDFRef ? doc.context.lookup(value) : value
    if (isPage(object)) return true
    open.push(object)
    return false
  }

  while (open.length > 0) {
    const object = open.pop()
    const holder = object instanceof PDFStream ? object.dict : object
    if (seen.has(holder)) continue
    if (holder instanceof PDFDict) {
      seen.add(holder)
      holder
        .entries()
        .filter(([, value]) => leadsToPage(value))
        .forEach(([key]) => holder.delete(key))
    } else if (holder instanceof PDFArray) {
      seen.add(holder)
      holder.asArray().forEach((value, index) => {
        if (leadsToPage(value)) holder.set(index, PDFNull)
      })
    }
  }
}

/**
 * Takes out links from page to page, which don't work after a merge. pdf-lib would follow them from
 * one page to the next, and run out of stack in a long document.
 */
export const unlink = (doc: PDFDocument): void => {
  const seen = new Set<unknown>()
  for (const { node } of doc.getPages()) {
    // The threads of articles, and what happens when a page is opened.
    node.delete(name("B"))
    node.delete(name("AA"))
    const annotations = node.Annots()
    annotations?.asArray().forEach((_, index) => {
      const annotation = annotations.lookup(index)
      if (!(annotation instanceof PDFDict)) return
      annotation.delete(name("Dest"))
      const action = annotation.lookup(name("A"))
      if (action instanceof PDFDict && action.lookup(name("S")) === name("GoTo")) {
        annotation.delete(name("A"))
      }
    })
    prune(doc, node, seen)
  }
}
