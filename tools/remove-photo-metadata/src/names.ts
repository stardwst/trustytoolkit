import type { Format } from "./photo.ts"

const extensions: Record<Format, readonly string[]> = {
  jpeg: ["jpg", "jpeg", "jfif", "mpo"],
  png: ["png", "apng"],
  webp: ["webp"],
  heic: ["heic", "heif", "hif"],
}

/** `photo.jpg` becomes `photo-clean.jpg`. An ending that isn't the format's is replaced. */
export const rename = (name: string, format: Format): string => {
  const [, stem = name, ending = ""] = /^(.+)\.([^.]*)$/.exec(name) ?? []
  const known = extensions[format]
  const extension = known.includes(ending.toLowerCase()) ? ending : known[0]
  return `${stem}-clean.${extension}`
}

/** Phones and messengers call photos by the date: `IMG_20240503_140509`, `Screenshot 2024-05-03`. */
export const hasDate = (name: string): boolean =>
  /(?<!\d)(?:19|20)\d\d([-_.]?)(?:0[1-9]|1[0-2])\1(?:0[1-9]|[12]\d|3[01])(?!\d)/.test(name)
