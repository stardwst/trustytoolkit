import { inspect, pngChunks, webpChunks, type Format } from "../inspect.ts"

/** What an image has that its page won't: see-through parts, more than one picture, or HDR. */
export type Notice = "clear" | "animated" | "hdr"

/** Whether an image says that it may be see-through. Most that do are solid all the same. */
export const mayBeClear = (bytes: Uint8Array, format: Format): boolean => {
  if (format === "jpeg") return false
  try {
    if (format === "png") {
      // The color type is the tenth byte of the header. 4 and 6 have an opacity for each pixel.
      return (
        bytes[25] === 4 ||
        bytes[25] === 6 ||
        [...pngChunks(bytes)].some(({ name }) => name === "tRNS")
      )
    }
    return [...webpChunks(bytes)].some(({ name }) => name === "ALPH" || name === "VP8L")
  } catch {
    return false
  }
}

export const isAnimated = (bytes: Uint8Array): boolean => {
  const found = inspect(bytes)
  return "problem" in found && found.problem === "animated"
}
