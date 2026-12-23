/** What the tools need that not every browser has. Lockdown Mode on an iPhone leaves out the last. */
const needed = ["OffscreenCanvas", "CompressionStream", "WebAssembly"]

/**
 * Whether the browser is without something that a tool may need. Asked when a tool has failed, to
 * tell the browser's part in it from a bad connection or too little memory.
 */
export const isLacking = (): boolean => needed.some((name) => !(name in globalThis))
