import { decodeAsStored } from "../decode.ts"
import type { Format } from "../inspect.ts"
import { turning } from "../pixels.ts"
import { filterRows } from "./filter.ts"
import { readJpeg } from "./jpeg.ts"
import { mayBeClear } from "./notices.ts"
import { uprightSize, type Bytes, type Picture } from "./picture.ts"

/** An image file with what is known about it. */
export type Source = { file: Blob; bytes: Bytes; format: Format }

/** Some phones give up on a larger canvas, and hand back an empty one. */
const largestCanvas = 16_000_000
const stripHeight = 256
const quality = 0.95

const contextOf = (width: number, height: number) => {
  const context = new OffscreenCanvas(width, height).getContext("2d", {
    alpha: false,
    willReadFrequently: true,
  })
  if (context === null) throw new Error("There is no canvas to draw on.")
  return context
}

/** The page is white, so what is see-through shows white too. */
const paint = (
  context: OffscreenCanvasRenderingContext2D,
  image: ImageBitmap,
  { y = 0, width = image.width, height = image.height, orientation = 1 } = {},
) => {
  context.fillStyle = "white"
  context.fillRect(0, 0, context.canvas.width, context.canvas.height)
  context.setTransform(turning(orientation, { width, height }))
  context.drawImage(image, 0, y, width, height)
}

const asJpeg = async (image: ImageBitmap): Promise<Picture | undefined> => {
  const context = contextOf(image.width, image.height)
  paint(context, image)
  const blob = await context.canvas.convertToBlob({ type: "image/jpeg", quality })
  return readJpeg(new Uint8Array(await blob.arrayBuffer()))
}

/** Every pixel as it is, drawn and deflated a strip at a time to go easy on memory. */
const asRows = async (image: ImageBitmap): Promise<Picture> => {
  const { width, height } = image
  const context = contextOf(width, Math.min(stripHeight, height))
  let y = 0
  let above: Bytes | undefined
  const rows = new ReadableStream<Bytes>({
    pull: (controller) => {
      const strip = Math.min(stripHeight, height - y)
      paint(context, image, { y: -y })
      const { data } = context.getImageData(0, 0, width, strip)
      const filtered = filterRows(data, width, above)
      above = filtered.last
      controller.enqueue(filtered.rows)
      y += strip
      if (y >= height) controller.close()
    },
  })
  return {
    width,
    height,
    orientation: 1,
    bits: 8,
    color: { space: "rgb" },
    inverted: false,
    encoding: "rows",
    data: await new Response(rows.pipeThrough(new CompressionStream("deflate"))).blob(),
  }
}

/** The browser's own picture of an image, and how it is still to be turned. */
const decode = async ({ file, bytes, format }: Source) => {
  const { bitmap, orientation, adjusted } = await decodeAsStored(file, bytes, format)
  return { image: bitmap, orientation, adjusted }
}

/**
 * Has the browser decode an image that a PDF can't hold as it is. The PDF turns it upright, as doing
 * that here would take a canvas that is too large for some phones. `adjusted` says that its colors were
 * fitted to the screen, as there was no way around that.
 */
export const redraw = async (
  source: Source,
  { lossy }: { lossy: boolean },
): Promise<{ picture: Picture; adjusted: boolean }> => {
  const { image, orientation, adjusted } = await decode(source)
  try {
    const small = image.width * image.height <= largestCanvas
    const picture = (lossy && small && (await asJpeg(image))) || (await asRows(image))
    return { picture: { ...picture, orientation }, adjusted }
  } finally {
    image.close()
  }
}

const thumbnailSide = 120

/** Edges may come out a little see-through where a solid picture was made smaller. */
const solid = 250

const isClear = (image: ImageBitmap, width: number, height: number): boolean => {
  const context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true })
  if (context === null) return false
  context.drawImage(image, 0, 0, width, height)
  const { data } = context.getImageData(0, 0, width, height)
  for (let at = 3; at < data.length; at += 4) if ((data[at] ?? solid) < solid) return true
  return false
}

/**
 * A small picture for the list, and whether the image is see-through anywhere. Fails if the browser
 * can't decode the image.
 */
export const shrink = async (source: Source): Promise<{ thumbnail: Blob; clear: boolean }> => {
  const { image, orientation } = await decode(source)
  try {
    const scale = Math.min(1, thumbnailSide / Math.max(image.width, image.height))
    const width = Math.max(1, Math.round(image.width * scale))
    const height = Math.max(1, Math.round(image.height * scale))
    const upright = uprightSize({ width, height, orientation })
    const context = contextOf(upright.width, upright.height)
    context.imageSmoothingQuality = "high"
    paint(context, image, { width, height, orientation })
    return {
      thumbnail: await context.canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 }),
      clear: mayBeClear(source.bytes, source.format) && isClear(image, width, height),
    }
  } finally {
    image.close()
  }
}
