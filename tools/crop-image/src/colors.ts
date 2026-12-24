import { pngChunks, type Format } from "@trustytoolkit/image/inspect"
import { isWide, profileIn } from "@trustytoolkit/image/profile"

/**
 * Whether an image has more colors than a new file will: finer steps than 256 for each of red, green
 * and blue, or colors that not all screens can show.
 */
export const isRich = async (bytes: Uint8Array, format: Format): Promise<boolean> => {
  try {
    if (format === "png") {
      // This byte of the header counts the bits.
      if (bytes[24] === 16) return true
      // Another way to say which colors a PNG has. Number 1 stands for the usual ones.
      const code = [...pngChunks(bytes)].find(({ name }) => name === "cICP")
      if (code) return code.data[0] !== 1
    }
    const profile = await profileIn(bytes, format)
    return profile !== undefined && isWide(profile)
  } catch {
    // It can be shown, so what is wrong with its profile doesn't matter here.
    return false
  }
}
