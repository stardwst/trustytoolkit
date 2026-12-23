const orientation = 0x0112

/**
 * Photo details from a HEIC, as the TIFF structure inside Exif, stating that the photo is upright.
 * A HEIC turns its picture by itself, which decoding has already done. Its Exif still has the
 * camera's position, and in a JPG that would turn the picture once more.
 */
export const uprightDetails = (
  block: Uint8Array<ArrayBuffer>,
): Uint8Array<ArrayBuffer> | undefined => {
  if (block.length < 4) return undefined
  const read = new DataView(block.buffer, block.byteOffset, block.byteLength)
  // The block starts with how far away the structure is.
  const start = 4 + read.getUint32(0)
  if (start + 8 > block.length) return undefined

  const tiff = block.slice(start)
  const view = new DataView(tiff.buffer)
  const order = view.getUint16(0)
  // "II" and "MM" say which end numbers start with.
  if (order !== 0x4949 && order !== 0x4d4d) return undefined
  const little = order === 0x4949

  const directory = view.getUint32(4, little)
  if (directory + 2 > tiff.length) return undefined
  const count = view.getUint16(directory, little)
  if (directory + 2 + count * 12 > tiff.length) return undefined
  for (let index = 0; index < count; index += 1) {
    const entry = directory + 2 + index * 12
    if (view.getUint16(entry, little) === orientation) view.setUint16(entry + 8, 1, little)
  }
  return tiff
}
