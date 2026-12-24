import { PDFName, PDFNumber, type PDFRef } from "@cantoo/pdf-lib"
import { open } from "@trustytoolkit/pdf/document"
import { labelsOf } from "@trustytoolkit/pdf/labels"
import { separate } from "@trustytoolkit/pdf/pages"
import { unsign } from "@trustytoolkit/pdf/signature"
import { namePages } from "@trustytoolkit/pdf/targets"
import { write } from "@trustytoolkit/pdf/write"

import type { Order } from "./order.ts"

const name = PDFName.of

/** A page may have these from the group of pages it is in, which it leaves. */
const inherited = ["Resources", "MediaBox", "CropBox", "Rotate"]

/** Puts a document's pages in another order. Each has to be in it once. The rest stays as it is. */
export const reorder = async (bytes: Uint8Array, order: Order): Promise<Blob> => {
  const doc = await open(bytes)
  const { catalog, context } = doc
  unsign(doc)
  // What leads to a page by its place has to lead to the page itself before it moves.
  namePages(doc)
  const labels = labelsOf(doc)

  const root = catalog.Pages()
  const pages = separate(context, root)
  const kids = order.flatMap((page): PDFRef[] => {
    const found = pages[page - 1]
    return found === undefined ? [] : [found.ref]
  })
  if (kids.length !== pages.length || new Set(kids).size !== pages.length) {
    throw new Error("The order doesn't have every page once.")
  }

  const rootRef = catalog.get(name("Pages"))
  pages.forEach(({ node }) => {
    inherited.forEach((key) => {
      const value = node.getInheritableAttribute(name(key))
      if (value !== undefined) node.set(name(key), value)
    })
  })
  pages.forEach(({ node }) => {
    if (rootRef !== undefined) node.set(name("Parent"), rootRef)
    // The part of a print job that has the page. Its parts follow the order of the pages.
    node.delete(name("DPart"))
  })
  catalog.delete(name("DPartRoot"))
  root.set(name("Kids"), context.obj(kids))
  root.set(name("Count"), PDFNumber.of(kids.length))

  const numbers = labels(order.map((page) => page - 1))
  if (numbers !== undefined) catalog.set(name("PageLabels"), numbers)
  return write(context)
}
