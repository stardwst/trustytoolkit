import type { Orientation } from "../metadata.ts"

/** An image as a PDF can hold it: its own compressed data, and what is needed to read it. */
export type Picture = {
  /** The size the data has, before `orientation` turns it. */
  width: number
  height: number
  orientation: Orientation
  bits: number
  color:
    | { space: "gray" | "rgb" | "cmyk"; profile?: { data: Bytes; deflated: boolean } }
    | { space: "palette"; palette: Bytes; profile?: { data: Bytes; deflated: boolean } }
  /** Photo programs store CMYK upside down. */
  inverted: boolean
  /** `rows` is deflated, with each row filtered the way a PNG does it. */
  encoding: "jpeg" | "rows"
  data: Blob
  /** Whether it had see-through parts, which lie on white now. */
  clear?: boolean
}

export type Bytes = Uint8Array<ArrayBuffer>

/** The size a person sees, with the image turned upright. */
export const uprightSize = ({
  width,
  height,
  orientation,
}: Pick<Picture, "width" | "height" | "orientation">): { width: number; height: number } =>
  orientation > 4 ? { width: height, height: width } : { width, height }
