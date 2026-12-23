import { PDFName, PDFNumber, PDFPageLeaf, PDFPageTree, type PDFContext } from "@cantoo/pdf-lib"
import { open } from "@trustytoolkit/split-pdf/pages/document.ts"
import { unsign } from "@trustytoolkit/split-pdf/pages/signature.ts"
import { write } from "@trustytoolkit/split-pdf/pages/write.ts"

import type { Turns } from "./turns.ts"

const rotate = PDFName.of("Rotate")

/**
 * The pages in their order. A page that the document lists again becomes a copy of its own there,
 * so that turning one place doesn't turn the others, or turn a page twice.
 */
const separate = (context: PDFContext, root: PDFPageTree): PDFPageLeaf[] => {
  const pages = new Set<PDFPageLeaf>()
  const walk = (tree: PDFPageTree): void => {
    const kids = tree.Kids()
    kids.asArray().forEach((value, index) => {
      const node = context.lookup(value)
      if (node instanceof PDFPageTree) walk(node)
      if (!(node instanceof PDFPageLeaf)) return
      if (!pages.has(node)) {
        pages.add(node)
        return
      }
      const copy = node.clone(context)
      kids.set(index, context.register(copy))
      pages.add(copy)
    })
  }
  walk(root)
  return [...pages]
}

/** Turns pages, counted from 1, on top of how they are turned already. The rest stays as it is. */
export const turn = async (bytes: Uint8Array, turns: Turns): Promise<Blob> => {
  const doc = await open(bytes)
  unsign(doc)
  separate(doc.context, doc.catalog.Pages()).forEach((node, index) => {
    const added = turns.get(index + 1)
    if (added === undefined) return
    const before = node.getInheritableAttribute(rotate)
    const angle = before === undefined ? 0 : doc.context.lookup(before, PDFNumber).asNumber()
    // Only quarter turns are allowed. Readers ignore any other angle.
    const valid = angle % 90 === 0 ? angle : 0
    node.set(rotate, PDFNumber.of((((valid + added) % 360) + 360) % 360))
  })
  return write(doc.context)
}
