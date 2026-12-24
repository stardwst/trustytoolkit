/** The kinds of picture that people bring to the image tools, whichever a tool takes. */
export type Known = "jpeg" | "png" | "webp" | "heic"

/** What a page says about a file of another kind, and the tool that the link in it leads to. */
export type Neighbor = {
  /** `{file} is a PNG. <link>Compress PNG</link> makes it smaller.` The link is optional. */
  text: string
  /** The tool's address, without a slash. It has to be there in this language. */
  tool?: string
}

export type Neighbors = Partial<Record<Known, Neighbor>> & {
  /** Read out after a link: `opens in a new tab`. */
  newTab: string
}

const text = (bytes: Uint8Array, start: number, end: number): string =>
  String.fromCharCode(...bytes.subarray(start, end))

const heicBrands = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"])

/** Goes by what is in the file, as its name may be wrong. */
export const knownIn = (bytes: Uint8Array): Known | undefined => {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg"
  if (text(bytes, 0, 8) === "\x89PNG\r\n\x1a\n") return "png"
  if (text(bytes, 0, 4) === "RIFF" && text(bytes, 8, 12) === "WEBP") return "webp"
  if (text(bytes, 4, 8) === "ftyp" && heicBrands.has(text(bytes, 8, 12))) return "heic"
  return undefined
}

const endings: Record<string, Known> = {
  jpg: "jpeg",
  jpeg: "jpeg",
  jfif: "jpeg",
  png: "png",
  webp: "webp",
  heic: "heic",
  heif: "heic",
  hif: "heic",
}

/** Goes by the name, for a file that a page turns away without opening it. */
export const knownBy = (name: string): Known | undefined =>
  endings[/\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? ""]
