import { downloadZip } from "client-zip"

import { open } from "./pages/document.ts"
import { createPicker } from "./pages/pick.ts"
import { unsign } from "./pages/signature.ts"
import { write } from "./pages/write.ts"
import type { Part } from "./parts.ts"

type Report = (share: number) => void

/** Makes a PDF of each part. `report` gets the share that is done, from 0 to 1. */
export const split = async function* (
  bytes: Uint8Array,
  parts: readonly Part[],
  report: Report = () => {},
): AsyncGenerator<{ name: string; pdf: Blob }> {
  const doc = await open(bytes)
  unsign(doc)
  const pick = createPicker(doc)
  for (const [index, { name, pages }] of parts.entries()) {
    const picked = pick(
      pages.map((page) => page - 1),
      // They belong to the whole document, and may well say what is on the other pages.
      { attachments: false },
    )
    // One at a time, so that they aren't all in memory at once.
    // oxlint-disable-next-line no-await-in-loop
    yield { name, pdf: await write(picked) }
    report((index + 1) / parts.length)
  }
}

/** The one PDF, or a zip file with all of them. */
export const pack = async (
  bytes: Uint8Array,
  parts: readonly Part[],
  report?: Report,
): Promise<Blob> => {
  const files = split(bytes, parts, report)
  if (parts.length === 1) {
    const { value } = await files.next()
    if (value === undefined) throw new Error("There is nothing to split.")
    return value.pdf
  }
  const lastModified = new Date()
  const inputs = async function* () {
    for await (const file of files) yield { name: file.name, input: file.pdf, lastModified }
  }
  return downloadZip(inputs()).blob()
}
