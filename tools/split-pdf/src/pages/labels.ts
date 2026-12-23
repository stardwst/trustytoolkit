import { PDFDict, PDFName, PDFNumber, type PDFDocument } from "@cantoo/pdf-lib"

import { entriesOf, treeOf } from "./tree.ts"

const name = PDFName.of

type Label = { start: number; style: PDFDict; first: number }

/**
 * The numbers that readers show for pages, such as "iv", where a document has its own. A page keeps
 * its number, so that it still matches the one printed on it.
 */
export const labelsOf = (doc: PDFDocument): ((pages: readonly number[]) => PDFDict | undefined) => {
  const labels = entriesOf(doc.catalog.lookupMaybe(name("PageLabels"), PDFDict), "Nums").flatMap(
    ([key, value]): Label[] => {
      const style = doc.context.lookup(value)
      if (!(key instanceof PDFNumber) || !(style instanceof PDFDict)) return []
      const first = style.lookup(name("St"))
      return [
        { start: key.asNumber(), style, first: first instanceof PDFNumber ? first.asNumber() : 1 },
      ]
    },
  )

  return (pages) => {
    if (labels.length === 0) return undefined
    const entries = pages.flatMap((page, index): [PDFNumber, PDFDict][] => {
      const label = labels.findLast(({ start }) => start <= page)
      const isNext = index > 0 && pages[index - 1] === page - 1 && label?.start !== page
      if (isNext) return []
      const style = PDFDict.fromMapWithContext(new Map(label?.style.entries()), doc.context)
      if (label !== undefined) {
        style.set(name("St"), PDFNumber.of(label.first + page - label.start))
      }
      return [[PDFNumber.of(index), style]]
    })
    return treeOf(doc.context, "Nums", entries)
  }
}
