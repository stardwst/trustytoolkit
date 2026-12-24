import { pngChunks } from "@trustytoolkit/image/inspect"

/** The parts that a picture can't be drawn without. The last two are for one with a list of colors. */
const needed = new Set(["IHDR", "IDAT", "IEND", "PLTE", "tRNS"])

/**
 * A PNG without what a browser noted in it. Firefox adds a code that is the same in every image until
 * the browser is closed, and could tell that they come from one person. Colors look the same without
 * WebKit's notes, as a PNG that says nothing has the usual ones.
 */
export const withoutNotes = (png: Uint8Array): Uint8Array<ArrayBuffer> => {
  const kept = [...pngChunks(png)].filter(({ name }) => needed.has(name))
  const start = 8
  const bare = new Uint8Array(kept.reduce((size, part) => size + part.end - part.start, start))
  bare.set(png.subarray(0, start))
  let place = start
  for (const part of kept) {
    bare.set(png.subarray(part.start, part.end), place)
    place += part.end - part.start
  }
  return bare
}
