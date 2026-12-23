import { open } from "@trustytoolkit/split-pdf/pages/document.ts"
import { createPicker } from "@trustytoolkit/split-pdf/pages/pick.ts"
import { unsign } from "@trustytoolkit/split-pdf/pages/signature.ts"
import { write, type Written } from "@trustytoolkit/split-pdf/pages/write.ts"

/** Makes a PDF without the given pages, counted from 1. Nothing that was on them stays in it. */
export const remove = async (bytes: Uint8Array, pages: ReadonlySet<number>): Promise<Written> => {
  const doc = await open(bytes)
  unsign(doc)
  const rest = doc.getPageIndices().filter((index) => !pages.has(index + 1))
  if (rest.length === 0) throw new Error("A PDF needs at least one page.")
  const { file, mayHoldMore } = createPicker(doc)(rest, { attachments: true })
  return { blob: await write(file), mayHoldMore }
}
