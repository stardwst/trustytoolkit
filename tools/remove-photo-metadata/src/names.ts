import type { Format } from "@trustytoolkit/image/clean/photo"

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

const year = String.raw`(?:19|20)\d\d`
const month = String.raw`(?:0?[1-9]|1[0-2])`
const day = String.raw`(?:0?[1-9]|[12]\d|3[01])`

/** The ways in which phones, messengers and people write a date, or the time to the second. */
const dates = [
  // `IMG_20240503_140509`, `20240503140509`
  String.raw`${year}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?:\d{6})?`,
  // `Screenshot 2024-05-03`, `2024-5-3`
  String.raw`${year}([-_. ])${month}\1${day}`,
  // `photo 03.05.2024`, `5-3-2024`
  String.raw`(?:${day}([-_.])${month}|${month}([-_.])${day})(?:\2|\3)${year}`,
  // `FB_IMG_1714745109000`: the milliseconds since 1970, which have 13 digits from 2001 to 2286.
  String.raw`1\d{12}`,
].map((form) => new RegExp(String.raw`(?<!\d)${form}(?!\d)`))

/** Whether a name seems to say when the photo was taken or saved. */
export const hasDate = (name: string): boolean => dates.some((form) => form.test(name))
