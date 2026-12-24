/** What a tool may need that not every browser has. */
export type Part = "OffscreenCanvas" | "CompressionStream" | "DecompressionStream" | "WebAssembly"

/** The start of every WebAssembly program, which makes one that does nothing. */
const program = Uint8Array.of(0, 0x61, 0x73, 0x6d, 1, 0, 0, 0)

const has = (part: Part): boolean => {
  if (!(part in globalThis)) return false
  if (part !== "WebAssembly") return true
  // A browser can have it and still not let a page use it.
  try {
    return Boolean(new WebAssembly.Module(program))
  } catch {
    return false
  }
}

/**
 * Whether the browser is without one of these. Asked when a tool has failed, about what that tool
 * needs, to tell the browser's part in it from a bad connection or too little memory.
 */
export const isLacking = (...parts: Part[]): boolean => !parts.every(has)
