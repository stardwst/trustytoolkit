/** A PDF may have other data before its header, but readers only look this far. */
const headerRange = 1024

export const isPdf = (bytes: Uint8Array): boolean =>
  new TextDecoder("latin1").decode(bytes.subarray(0, headerRange)).includes("%PDF-")
