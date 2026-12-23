/** How the camera was held, as EXIF counts it. 1 is upright. */
export type Orientation = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

/** An image as a PDF can hold it: its own compressed data, and what is needed to read it. */
export type Picture = {
  /** The size the data has, before `orientation` turns it. */
  width: number
  height: number
  orientation: Orientation
  bits: number
  color:
    | { space: "gray" | "rgb" | "cmyk"; profile?: { data: Bytes; deflated: boolean } }
    | { space: "palette"; palette: Bytes }
  /** Photo programs store CMYK upside down. */
  inverted: boolean
  /** `rows` is deflated, with each row filtered the way a PNG does it. */
  encoding: "jpeg" | "rows"
  data: Blob
}

export type Bytes = Uint8Array<ArrayBuffer>

export type Format = "jpeg" | "png" | "webp" | "heic"

const text = (bytes: Uint8Array, start: number, end: number): string =>
  String.fromCharCode(...bytes.subarray(start, end))

const heicBrands = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"])

/** Goes by what is in the file, as its name may be wrong. */
export const formatOf = (bytes: Uint8Array): Format | undefined => {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg"
  if (text(bytes, 0, 8) === "\x89PNG\r\n\x1a\n") return "png"
  if (text(bytes, 0, 4) === "RIFF" && text(bytes, 8, 12) === "WEBP") return "webp"
  if (text(bytes, 4, 8) === "ftyp" && heicBrands.has(text(bytes, 8, 12))) return "heic"
  return undefined
}

/** The size a person sees, with the image turned upright. */
export const uprightSize = ({
  width,
  height,
  orientation,
}: Pick<Picture, "width" | "height" | "orientation">): { width: number; height: number } =>
  orientation > 4 ? { width: height, height: width } : { width, height }
