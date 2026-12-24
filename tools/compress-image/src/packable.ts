import { pngChunks } from "@trustytoolkit/image/inspect"

/**
 * Whether a PNG can be packed more tightly and still looks the same in every browser. Packing goes by
 * the format alone: it drops a list of colors that no pixel needs or a see-through color that no
 * pixel can have, and names each color profile anew, though some browsers mind a long name. Browsers don't agree on these, so one of them may show another picture afterwards.
 */
export const isPackable = (bytes: Uint8Array): boolean => {
  const chunks = [...pngChunks(bytes)]
  const [depth = 0, type = 0] = chunks[0]?.data.subarray(8, 10) ?? []
  const colors = chunks.find(({ name }) => name === "PLTE")?.data.length ?? 0
  const [seeThrough, ...others] = chunks.filter(({ name }) => name === "tRNS")
  const isListed = type === 3
  const profile = chunks.find(({ name }) => name === "iCCP")?.data
  if (profile && profile.indexOf(0) > 79) return false
  if (others.length > 0 || (!isListed && colors > 0)) return false
  if (seeThrough === undefined) return true
  const { data } = seeThrough
  if (isListed) return data.length <= colors / 3
  // With 16 bits, packing can make 8 of them, and then compares fewer than there were.
  const isUsual = data.every((byte, index) => byte < (index % 2 === 0 ? 1 : 2 ** depth))
  return depth < 16 && isUsual && data.length === (type === 0 ? 2 : 6)
}
