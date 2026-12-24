/** What people bring to the image tools, whichever a tool takes. */
export type Known = "jpeg" | "png" | "webp" | "heic" | "avif" | "gif" | "svg" | "pdf" | "text"

/** A sentence with links to other tools. */
export type Pointer = {
  /** `{file} is a PNG. <link>Compress PNG</link> makes it smaller.` The links are optional. */
  text: string
  /**
   * Where the link leads: a tool's address, without a slash. With several links, one for each. The
   * tools have to be there in this language.
   */
  tool?: string | readonly string[]
}

/** What a page says about a file of another kind. */
export type Neighbors = Partial<Record<Known, Pointer>> & {
  /** Read out after a link: `opens in a new tab`. */
  newTab: string
  /** Follows if the name is wrong too: `Its name should end in .{right}, not .{wrong}.` */
  misnamed: string
}

const text = (bytes: Uint8Array, start: number, end: number): string =>
  String.fromCharCode(...bytes.subarray(start, end))

const heicBrands = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis"])
const avifBrands = new Set(["avif", "avis"])

/** HEIC and AVIF are the same kind of file, which starts with a list of what can read it. */
const inFamily = (bytes: Uint8Array): Known | undefined => {
  const [size = 0] = [((bytes[2] ?? 0) << 8) | (bytes[3] ?? 0)]
  const brands = [text(bytes, 8, 12)]
  for (let at = 16; at + 4 <= Math.min(size, bytes.length); at += 4) {
    brands.push(text(bytes, at, at + 4))
  }
  const named = brands.map((brand) => {
    if (heicBrands.has(brand)) return "heic"
    return avifBrands.has(brand) ? "avif" : undefined
  })
  // Some HEIC photos only say that they are a picture of this family.
  const isFamily = brands[0] === "mif1" || brands[0] === "msf1"
  return named.find((known) => known !== undefined) ?? (isFamily ? "heic" : undefined)
}

/** How much of a file is looked at. */
const start = 1024

const inText = (bytes: Uint8Array): Known | undefined => {
  if (bytes.length === 0) return undefined
  try {
    // The last letter may be cut in two.
    const content = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, start), {
      stream: true,
    })
    // Other files have control characters that no text has.
    // oxlint-disable-next-line no-control-regex
    if (/[\0-\x08\x0e-\x1a\x1c-\x1f]/.test(content)) return undefined
    return /<svg[\s>]/i.test(content) && !/<html[\s>]/i.test(content) ? "svg" : "text"
  } catch {
    return undefined
  }
}

/** Goes by what is in the file, as its name may be wrong. Its first 1,024 bytes are enough. */
export const knownIn = (bytes: Uint8Array): Known | undefined => {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg"
  if (text(bytes, 0, 8) === "\x89PNG\r\n\x1a\n") return "png"
  if (text(bytes, 0, 4) === "RIFF" && text(bytes, 8, 12) === "WEBP") return "webp"
  if (text(bytes, 4, 8) === "ftyp") return inFamily(bytes)
  if (text(bytes, 0, 4) === "GIF8") return "gif"
  if (text(bytes, 0, 4) === "%PDF") return "pdf"
  return inText(bytes)
}

const kindOf = async (file: Blob): Promise<Known | undefined> =>
  knownIn(new Uint8Array(await file.slice(0, start).arrayBuffer()))

/**
 * Looks at the start of each file on the page itself, so that one that the tool doesn't take is turned
 * down at once, also without a connection. All together, so that work on them goes in the order of the
 * list, and not in the order in which they happened to be read.
 */
export const kindsOf = (files: readonly Blob[]): Promise<(Known | "unread" | undefined)[]> =>
  Promise.all(files.map((file) => kindOf(file).catch(() => "unread" as const)))

const endings: Record<Exclude<Known, "text">, readonly [string, ...string[]]> = {
  jpeg: ["jpg", "jpeg", "jfif", "jpe"],
  png: ["png", "apng"],
  webp: ["webp"],
  heic: ["heic", "heif", "hif", "heics", "heifs"],
  avif: ["avif", "avifs"],
  gif: ["gif"],
  svg: ["svg"],
  pdf: ["pdf"],
}

/** The ending that a file's name has, and the one that it should have. `undefined` if it is right. */
export const wrongEnding = (
  name: string,
  known: Known,
): { right: string; wrong: string } | undefined => {
  const wrong = /.\.([^.\s]{1,10})$/.exec(name)?.[1]
  // Text can end in anything.
  if (known === "text" || wrong === undefined) return undefined
  const [right, ...others] = endings[known]
  return [right, ...others].includes(wrong.toLowerCase()) ? undefined : { right, wrong }
}

const pictures = [
  "image/jpeg",
  "image/png",
  "image/webp",
  ".jpg",
  ".jpeg",
  ".jfif",
  ".png",
  ".webp",
]
const photos = ["image/heic", "image/heif", ".heic", ".heif", ".hif"]

/**
 * What the picker of files shows. That goes by names, which may be wrong, so it has more than what a
 * tool takes. HEIC is left out of the others: an iPhone turns its photos into JPGs for a page that
 * doesn't ask for HEIC.
 */
export const offered = (takes: readonly Known[]): string =>
  (takes.includes("heic") ? [...photos, ...pictures] : pictures).join()
