import { open } from "@trustytoolkit/pdf/document"
import { createPicker } from "@trustytoolkit/pdf/pick"
import { unsign } from "@trustytoolkit/pdf/signature"
import { write, type Written } from "@trustytoolkit/pdf/write"
import { downloadZip } from "client-zip"

import type { Part } from "./parts.ts"

type Report = (share: number) => void

/** Makes a PDF of each part. `report` gets the share that is done, from 0 to 1. */
export const split = async function* (
  bytes: Uint8Array,
  parts: readonly Part[],
  report: Report = () => {},
): AsyncGenerator<Written & { name: string }> {
  const doc = await open(bytes)
  unsign(doc)
  const pick = createPicker(doc)
  for (const [index, { name, pages }] of parts.entries()) {
    const { file, mayHoldMore } = pick(
      pages.map((page) => page - 1),
      // They belong to the whole document, and may well say what is on the other pages.
      { attachments: false },
    )
    // One at a time, so that they aren't all in memory at once.
    // oxlint-disable-next-line no-await-in-loop
    yield { name, blob: await write(file), mayHoldMore }
    report((index + 1) / parts.length)
  }
}

/** The one PDF, or a zip file with all of them. */
export const pack = async (
  bytes: Uint8Array,
  parts: readonly Part[],
  report?: Report,
): Promise<Written> => {
  const files = split(bytes, parts, report)
  if (parts.length === 1) {
    const { value } = await files.next()
    if (value === undefined) throw new Error("There is nothing to split.")
    return { blob: value.blob, mayHoldMore: value.mayHoldMore }
  }
  const lastModified = new Date()
  let isUnclear = false
  const inputs = async function* () {
    for await (const { name, blob, mayHoldMore } of files) {
      isUnclear ||= mayHoldMore
      yield { name, input: blob, lastModified }
    }
  }
  const blob = await downloadZip(inputs()).blob()
  return { blob, mayHoldMore: isUnclear }
}
