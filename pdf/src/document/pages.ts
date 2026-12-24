import { PDFPageLeaf, PDFPageTree, type PDFContext } from "@cantoo/pdf-lib"

/**
 * The pages in their order. A page that the document lists again becomes a copy of its own there,
 * so that what is done to one place isn't done to the others, or twice.
 */
export const separate = (context: PDFContext, root: PDFPageTree): PDFPageLeaf[] => {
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
