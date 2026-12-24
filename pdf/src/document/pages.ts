import { PDFPageLeaf, PDFPageTree, PDFRef, type PDFContext } from "@cantoo/pdf-lib"

export type Sheet = { node: PDFPageLeaf; ref: PDFRef }

/**
 * The pages in their order. A page that the document lists again becomes a copy of its own there,
 * so that what is done to one place isn't done to the others, or twice.
 */
export const separate = (context: PDFContext, root: PDFPageTree): Sheet[] => {
  const pages = new Map<PDFPageLeaf, PDFRef>()
  const walk = (tree: PDFPageTree): void => {
    const kids = tree.Kids()
    kids.asArray().forEach((value, index) => {
      const node = context.lookup(value)
      if (node instanceof PDFPageTree) walk(node)
      if (!(node instanceof PDFPageLeaf)) return
      if (value instanceof PDFRef && !pages.has(node)) {
        pages.set(node, value)
        return
      }
      const copy = node.clone(context)
      const ref = context.register(copy)
      kids.set(index, ref)
      pages.set(copy, ref)
    })
  }
  walk(root)
  return [...pages].map(([node, ref]) => ({ node, ref }))
}
