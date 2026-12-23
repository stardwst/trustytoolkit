import { PDFArray, PDFDict, PDFName, type PDFContext, type PDFObject } from "@cantoo/pdf-lib"

const name = PDFName.of

type Kind = "Names" | "Nums"

/** The keys and values of a name tree or a number tree, in their order. */
export const entriesOf = (tree: PDFDict | undefined, kind: Kind): [PDFObject, PDFObject][] => {
  const entries: [PDFObject, PDFObject][] = []
  const seen = new Set<unknown>()
  const open: unknown[] = [tree]
  while (open.length > 0) {
    const node = open.pop()
    if (!(node instanceof PDFDict) || seen.has(node)) continue
    seen.add(node)
    const flat = node.lookup(name(kind))
    if (flat instanceof PDFArray) {
      for (let index = 0; index + 1 < flat.size(); index += 2) {
        const key = flat.lookup(index)
        if (key !== undefined) entries.push([key, flat.get(index + 1)])
      }
    }
    const kids = node.lookup(name("Kids"))
    if (!(kids instanceof PDFArray)) continue
    // The last one in is the first one out.
    for (let index = kids.size() - 1; index >= 0; index -= 1) open.push(kids.lookup(index))
  }
  return entries
}

/** A tree with these entries, which have to be in order. */
export const treeOf = (
  context: PDFContext,
  kind: Kind,
  entries: [PDFObject, PDFObject][],
): PDFDict => context.obj({ [kind]: entries.flat() })
