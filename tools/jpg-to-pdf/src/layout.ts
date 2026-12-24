import type { Orientation } from "@trustytoolkit/image/metadata"

type Size = { width: number; height: number }

export type Settings = {
  /** `fit` gives each page the shape of its image. */
  paper: "fit" | "a4" | "letter"
  /** On paper only. `auto` turns each page to suit its image. */
  direction: "auto" | "portrait" | "landscape"
  /** On paper only. Most printers can't print up to the edge. */
  margin: boolean
}

export const defaults: Settings = { paper: "fit", direction: "auto", margin: false }

/** In points, 72 to an inch, as PDFs measure. */
const papers = { a4: { width: 595.28, height: 841.89 }, letter: { width: 612, height: 792 } }
const marginSize = 36
/** What the PDF format allows a page's side to be. */
const longest = 14_400

/** At 96 pixels to an inch, the size it has on a screen. */
const screenScale = 72 / 96
/** Larger than one pixel to a point, 72 to an inch, an image looks coarse. */
const coarsest = 1

/** As big as on a screen, but no wider than a sheet of paper, however many pixels a camera has. */
const fitted = ({ width, height }: Size): Size => {
  const short = Math.min(width, height)
  const long = Math.max(width, height)
  const scale = Math.min(screenScale, papers.a4.width / short, longest / long)
  return { width: Math.max(width * scale, 3), height: Math.max(height * scale, 3) }
}

export type Layout = { page: Size; image: Size & { x: number; y: number } }

/** Where an image goes, from its upright size in pixels. */
export const layOut = (image: Size, { paper, direction, margin }: Settings): Layout => {
  if (paper === "fit") {
    const page = fitted(image)
    return { page, image: { ...page, x: 0, y: 0 } }
  }
  const { width: short, height: long } = papers[paper]
  const lies = direction === "auto" ? image.width > image.height : direction === "landscape"
  const page = lies ? { width: long, height: short } : { width: short, height: long }
  const edge = margin ? marginSize : 0
  const scale = Math.min(
    (page.width - 2 * edge) / image.width,
    (page.height - 2 * edge) / image.height,
    coarsest,
  )
  const width = image.width * scale
  const height = image.height * scale
  return {
    page,
    image: { width, height, x: (page.width - width) / 2, y: (page.height - height) / 2 },
  }
}

export type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number]

/** What turns an image upright, within a square of 1 by 1 that starts at the bottom left. */
const turns: Record<Orientation, Matrix> = {
  1: [1, 0, 0, 1, 0, 0],
  2: [-1, 0, 0, 1, 1, 0],
  3: [-1, 0, 0, -1, 1, 1],
  4: [1, 0, 0, -1, 0, 1],
  5: [0, -1, -1, 0, 1, 1],
  6: [0, -1, 1, 0, 0, 1],
  7: [0, 1, 1, 0, 0, 0],
  8: [0, 1, -1, 0, 1, 0],
}

/** Turns an image upright and puts it in its place on the page. */
export const placement = (orientation: Orientation, { image }: Layout): Matrix => {
  const [a, b, c, d, e, f] = turns[orientation]
  const { x, y, width, height } = image
  return [a * width, b * height, c * width, d * height, e * width + x, f * height + y]
}
