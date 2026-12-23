import type * as mupdf from "mupdf"

import { dropReaderRights, open, Unusable } from "./document.ts"
import { compressImages, type Setting } from "./images.ts"
import { keeps, outline } from "./pages.ts"

export type Strength = "balanced" | "strong"

/** A page read on a screen or printed at home needs no more than the first of these. */
const settings: Record<Strength, Setting> = {
  balanced: { resolution: 150, quality: 75 },
  strong: { resolution: 110, quality: 50 },
}

/** Saving less than this isn't worth replacing a file for. */
const worthwhileShare = 0.98

const imageShare = 0.9

const deflate = async (bytes: Uint8Array): Promise<Uint8Array> => {
  const packed = new Blob([new Uint8Array(bytes)])
    .stream()
    .pipeThrough(new CompressionStream("deflate"))
  return new Uint8Array(await new Response(packed).arrayBuffer())
}

/**
 * Packs the notes that design programs leave about each picture, which can add up to megabytes.
 * MuPDF leaves them as they are. Those about the whole document stay readable for other programs.
 */
const packNotes = async (doc: mupdf.PDFDocument): Promise<void> => {
  const main = doc.getTrailer().get("Root", "Metadata")
  const kept = main.isIndirect() ? main.asIndirect() : 0
  for (let number = 1; number < doc.countObjects(); number += 1) {
    const object = doc.newIndirect(number)
    if (number === kept || !object.isStream() || !object.get("Filter").isNull()) continue
    if (String(object.get("Type")) !== "/Metadata") continue
    // One at a time, so that only one takes up memory.
    // oxlint-disable-next-line no-await-in-loop
    object.writeRawStream(await deflate(object.readRawStream().asUint8Array()))
    object.put("Filter", doc.newName("FlateDecode"))
  }
}

/**
 * Reads a result again, and throws unless each page still has what it had. A file with content lost
 * must never be offered.
 */
const verify = (result: Uint8Array, before: readonly string[]): void => {
  const doc = open(result)
  const isKept = keeps(doc, before)
  if (!isKept)
    outline(doc).forEach(
      (p, i) =>
        p !== before[i] &&
        process.env.SHOW !== "done" &&
        ((process.env.SHOW = "done"), process.stdout.write(`page ${i}\n${before[i]}\n${p}\n`)),
    )
  doc.destroy()
  if (!isKept) throw new Unusable("damaged")
}

/**
 * Makes a PDF smaller without touching its text, links or form. Returns nothing if the result
 * wouldn't be clearly smaller. `report` gets the share that is done, from 0 to 1.
 */
export const compress = async (
  bytes: Uint8Array,
  strength: Strength,
  report: (share: number) => void = () => {},
): Promise<Uint8Array<ArrayBuffer> | undefined> => {
  const doc = open(bytes)
  const before = outline(doc)
  dropReaderRights(doc)
  compressImages(doc, settings[strength], (share) => report(share * imageShare))
  await packNotes(doc)
  const saved = doc.saveToBuffer("garbage=deduplicate,compress,objstms=yes")
  // A copy, as MuPDF's own memory is about to be used for something else.
  const result = new Uint8Array(saved.asUint8Array())
  saved.destroy()
  doc.destroy()
  const isSmaller = result.length < bytes.length * worthwhileShare
  if (isSmaller) verify(result, before)
  report(1)
  return isSmaller ? result : undefined
}
