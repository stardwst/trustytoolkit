import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFPageLeaf,
  PDFPageTree,
  type PDFDocument,
} from "@cantoo/pdf-lib"

const name = PDFName.of

/** pdf-lib skips what it doesn't recognize as a page, though readers may well show it. */
const hasKnownPages = (doc: PDFDocument): boolean => {
  const seen = new Set<unknown>()
  const open: unknown[] = [doc.catalog.Pages()]
  while (open.length > 0) {
    const node = open.pop()
    if (node instanceof PDFPageLeaf) continue
    if (!(node instanceof PDFPageTree) || seen.has(node)) return false
    seen.add(node)
    const kids = node.Kids()
    kids.asArray().forEach((_, index) => open.push(kids.lookup(index)))
  }
  return doc.getPageCount() > 0
}

/** Whether what a page draws, and draws with, is there. */
const isWhole = (page: PDFPageLeaf): boolean => {
  const contents = page.lookup(name("Contents"))
  if (contents === undefined && page.has(name("Contents"))) return false
  if (contents instanceof PDFArray) {
    const isMissing = (_: unknown, index: number) => contents.lookup(index) === undefined
    if (contents.asArray().some(isMissing)) return false
  }
  return ["XObject", "Font"].every((kind) => {
    const resources = page.Resources()?.lookupMaybe(name(kind), PDFDict)
    return resources?.keys().every((key) => resources.lookup(key) !== undefined) ?? true
  })
}

/** A file that was cut off may still open, but without some of its pages or their contents. */
export const isComplete = (doc: PDFDocument): boolean =>
  hasKnownPages(doc) && doc.getPages().every(({ node }) => isWhole(node))
