import { PDFName, PDFNumber } from "@cantoo/pdf-lib"
import { open } from "@trustytoolkit/split-pdf/pages/document.ts"
import { unsign } from "@trustytoolkit/split-pdf/pages/signature.ts"
import { write } from "@trustytoolkit/split-pdf/pages/write.ts"

import type { Turns } from "./turns.ts"

const rotate = PDFName.of("Rotate")

/** Turns pages, counted from 1, on top of how they are turned already. The rest stays as it is. */
export const turn = async (bytes: Uint8Array, turns: Turns): Promise<Blob> => {
  const doc = await open(bytes)
  unsign(doc)
  doc.getPages().forEach(({ node }, index) => {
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
