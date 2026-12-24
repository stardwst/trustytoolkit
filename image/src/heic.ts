const brands = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"])

/** Whether a file is called what iPhones call their photos. */
export const isNamedHeic = ({ name }: File): boolean => /\.(heic|heif|hif)$/i.test(name)

/** Whether a file is a HEIC photo by its content, as its name may be wrong. */
export const isHeic = async (file: File): Promise<boolean> => {
  const start = await file.slice(4, 12).text()
  return start.startsWith("ftyp") && brands.has(start.slice(4))
}
