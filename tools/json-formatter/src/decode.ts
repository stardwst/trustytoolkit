/** A file's text. Fails where bytes don't belong to its encoding, instead of replacing them. */
export const decode = (bytes: Uint8Array): string => {
  const [first, second] = bytes
  const encoding =
    first === 0xff && second === 0xfe
      ? "utf-16le"
      : first === 0xfe && second === 0xff
        ? "utf-16be"
        : "utf-8"
  return new TextDecoder(encoding, { fatal: true }).decode(bytes)
}
