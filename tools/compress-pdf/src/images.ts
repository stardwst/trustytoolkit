import * as mupdf from "mupdf"

import { hasFewColors, shrink, type Bitmap, type Size } from "./pixels.ts"

/** How far images are taken down. */
export type Setting = {
  /** Pixels for each inch that a photo or scan covers on its page. */
  resolution: number
  /** From 1 to 100, as JPEG encoders count it. */
  quality: number
}

const pointsPerInch = 72

/** Taking away fewer pixels than this costs sharpness and saves next to nothing. */
const worthwhileScale = 0.8

/** An image is only replaced by one that is clearly smaller, as each new JPEG loses some detail. */
const worthwhileShare = 0.85

/** Icons and rules weigh next to nothing, and blur easily. */
const smallestStream = 4096

/** Drawings and screenshots have few colors. JPEG would put smudges around their sharp edges. */
const drawingColors = 256
const drawingGrays = 16

/** Drawings keep this many times the resolution of a photo, as thin lines need it. */
const drawingDetail = 2

/** Measuring how large images are drawn is this share of the work. */
const measuringShare = 0.2

const isName = (object: mupdf.PDFObject, ...names: string[]): boolean =>
  object.isName() && names.includes(object.asName())

/** What compressed an image last, such as `DCTDecode` for a JPEG. */
const formatOf = (image: mupdf.PDFObject): string => {
  const filter = image.get("Filter")
  const last = filter.isArray() ? filter.get(filter.length - 1) : filter
  return last.isName() ? last.asName() : ""
}

/** Formats for black and white pages and JPEG 2000, which a JPEG hardly ever improves on. */
const compactFormats = new Set(["CCITTFaxDecode", "JBIG2Decode", "JPXDecode"])

const plainSpaces = ["DeviceGray", "DeviceRGB", "DeviceCMYK", "G", "RGB", "CMYK"]
const measuredSpaces = ["CalGray", "CalRGB", "ICCBased"]
const paletteSpaces = ["Indexed", "I"]

/** What the colors of an image's decoded pixels mean. Those of a palette have a space of their own. */
const spaceOf = (image: mupdf.PDFObject): mupdf.PDFObject | undefined => {
  const space = image.get("ColorSpace")
  if (space.isNull()) return undefined
  const base = isName(space.get(0), ...paletteSpaces) ? space.get(1) : space
  const isKnown = isName(base, ...plainSpaces) || isName(base.get(0), ...measuredSpaces)
  return isKnown ? base : undefined
}

const isReadable = (object: mupdf.PDFObject): boolean =>
  object.isStream() &&
  isName(object.get("Subtype"), "Image") &&
  !compactFormats.has(formatOf(object))

/**
 * Whether an image can be replaced by one that looks the same. That isn't so where pixels are
 * see-through because of their exact color, or are already mixed with what is behind them.
 */
const isReplaceable = (image: mupdf.PDFObject): boolean =>
  isReadable(image) &&
  image.get("ImageMask").valueOf() !== true &&
  image.get("BitsPerComponent").valueOf() !== 1 &&
  !image.get("Mask").isArray() &&
  image.get("SMask", "Matte").isNull() &&
  image.get("Matte").isNull() &&
  image.get("Length").asNumber() >= smallestStream &&
  spaceOf(image) !== undefined

const isFourInks = (space: mupdf.PDFObject): boolean =>
  isName(space, "DeviceCMYK", "CMYK") ||
  (space.isArray() &&
    isName(space.get(0), "ICCBased") &&
    space.get(1).isDictionary() &&
    space.get(1).get("N").valueOf() === 4)

/** Whether a document has pictures made for print, which are turned into the colors of a screen. */
export const hasPrintImages = (doc: mupdf.PDFDocument): boolean => {
  for (let number = 1; number < doc.countObjects(); number += 1) {
    const object = doc.newIndirect(number)
    if (!isReplaceable(object)) continue
    const space = spaceOf(object)
    if (space !== undefined && isFourInks(space)) return true
  }
  return false
}

const larger = (one: Size | undefined, other: Size): Size => ({
  width: Math.max(one?.width ?? 0, other.width),
  height: Math.max(one?.height ?? 0, other.height),
})

/**
 * The number that each image has in the document, by its address in MuPDF's memory. That is all that
 * MuPDF says about an image when it draws one, and it stays the same while the image is loaded. An
 * image with a mask counts even if only its mask can be replaced.
 */
const imagesOf = (doc: mupdf.PDFDocument): Map<number, number> => {
  const numbers = new Map<number, number>()
  for (let number = 1; number < doc.countObjects(); number += 1) {
    const object = doc.newIndirect(number)
    if (!isReplaceable(object) && !(isReadable(object) && object.get("SMask").isStream())) continue
    try {
      numbers.set(doc.loadImage(object).pointer, number)
    } catch {
      // It can't be read, so it stays as it is.
    }
  }
  return numbers
}

/**
 * Runs `draw` with every layer showing, whether it is off, or only for paper. MuPDF draws what it
 * doesn't know as a layer.
 */
const withLayersShown = (doc: mupdf.PDFDocument, draw: () => void): void => {
  const layers: { object: mupdf.PDFObject; type: mupdf.PDFObject }[] = []
  for (let number = 1; number < doc.countObjects(); number += 1) {
    const object = doc.newIndirect(number)
    if (!object.isDictionary()) continue
    const type = object.get("Type")
    if (isName(type, "OCG", "OCMD")) layers.push({ object, type })
  }
  layers.forEach(({ object }) => object.put("Type", doc.newName("Shown")))
  try {
    draw()
  } finally {
    layers.forEach(({ object, type }) => object.put("Type", type))
  }
}

/** The streams that hold how an annotation looks, in each of its states. */
const appearancesOf = (annotation: mupdf.PDFObject): mupdf.PDFObject[] => {
  if (!annotation.isDictionary()) return []
  const streams: mupdf.PDFObject[] = []
  const appearance = annotation.get("AP")
  if (appearance.isNull()) return streams
  appearance.forEach((look) => {
    if (look.isStream()) streams.push(look)
    else if (look.isDictionary()) look.forEach((state) => state.isStream() && streams.push(state))
  })
  return streams
}

/** The width and height that a box covers once a matrix is applied to it. */
const spanOf = (box: number[], [a = 1, b = 0, c = 0, d = 1]: number[]): Size => {
  const [left = 0, bottom = 0, right = 0, top = 0] = box
  return {
    width: Math.abs(a * (right - left)) + Math.abs(c * (top - bottom)),
    height: Math.abs(b * (right - left)) + Math.abs(d * (top - bottom)),
  }
}

const numbersIn = (array: mupdf.PDFObject): number[] =>
  array.isArray() ? Array.from({ length: array.length }, (_, at) => array.get(at).asNumber()) : []

/**
 * Every appearance of every annotation, with how much it is stretched to fill the annotation's place.
 * That takes in those that are hidden, only for paper, or only show while the mouse is on them.
 */
const stampsOf = (doc: mupdf.PDFDocument) => {
  const stamps: { look: mupdf.PDFObject; x: number; y: number }[] = []
  const count = doc.countPages()
  for (let index = 0; index < count; index += 1) {
    const annotations = doc.findPage(index).get("Annots")
    if (!annotations.isArray()) continue
    annotations.forEach((annotation) => {
      for (const look of appearancesOf(annotation)) {
        const place = spanOf(numbersIn(annotation.get("Rect")), [])
        const own = spanOf(numbersIn(look.get("BBox")), numbersIn(look.get("Matrix")))
        if (own.width > 0 && own.height > 0) {
          stamps.push({ look, x: place.width / own.width, y: place.height / own.height })
        }
      }
    })
  }
  return stamps
}

/** Draws every appearance on a page that is added for this, and taken away again. */
const drawStamps = (doc: mupdf.PDFDocument, device: mupdf.Device): void => {
  const stamps = stampsOf(doc)
  if (stamps.length === 0) return
  const looks = Object.fromEntries(stamps.map(({ look }, index) => [`A${index}`, look]))
  const code = stamps.map(({ x, y }, index) => `q ${x} 0 0 ${y} 0 0 cm /A${index} Do Q`).join("\n")
  const end = doc.countPages()
  doc.insertPage(end, doc.addPage([0, 0, 612, 792], 0, { XObject: looks }, code))
  const page = doc.loadPage(end)
  page.run(device, mupdf.Matrix.identity)
  page.destroy()
  doc.deletePage(end)
}

/** The largest size, in inches, at which each image is drawn anywhere, seen or not. */
const measure = (
  doc: mupdf.PDFDocument,
  numbers: ReadonlyMap<number, number>,
  report: (share: number) => void,
): Map<number, Size> => {
  const sizes = new Map<number, Size>()
  const note = (image: mupdf.Image, [a, b, c, d]: mupdf.Matrix) => {
    const number = numbers.get(image.pointer)
    if (number === undefined) return
    const drawn = {
      width: Math.hypot(a, b) / pointsPerInch,
      height: Math.hypot(c, d) / pointsPerInch,
    }
    sizes.set(number, larger(sizes.get(number), drawn))
  }

  const device = new mupdf.Device({ fillImage: note })
  withLayersShown(doc, () => {
    const count = doc.countPages()
    for (let index = 0; index < count; index += 1) {
      const page = doc.loadPage(index)
      page.run(device, mupdf.Matrix.identity)
      page.destroy()
      report((index + 1) / count)
    }
    drawStamps(doc, device)
  })
  device.close()
  device.destroy()

  // What makes an image see-through covers the same place, as an image of its own.
  const masks = Array.from(sizes, ([number, drawn]) => ({
    mask: doc.newIndirect(number).get("SMask"),
    drawn,
  }))
  for (const { mask, drawn } of masks) {
    if (!mask.isIndirect()) continue
    sizes.set(mask.asIndirect(), larger(sizes.get(mask.asIndirect()), drawn))
  }
  return sizes
}

const bitmapOf = (pixmap: mupdf.Pixmap): Bitmap => ({
  data: pixmap.getPixels(),
  width: pixmap.getWidth(),
  height: pixmap.getHeight(),
  components: pixmap.getNumberOfComponents(),
  stride: pixmap.getStride(),
})

/**
 * Takes an image down to the resolution it needs where it is drawn. The result is marked as plain
 * gray or RGB, whatever its color space: MuPDF would otherwise convert the colors when it encodes
 * them, though the document goes on to read them in the space they had.
 */
const resize = (pixmap: mupdf.Pixmap, drawn: Size, resolution: number): mupdf.Pixmap => {
  const image = bitmapOf(pixmap)
  const needed = Math.max(
    (drawn.width * resolution) / image.width,
    (drawn.height * resolution) / image.height,
  )
  const scale = needed < worthwhileScale ? needed : 1
  const target = {
    width: Math.max(1, Math.round(image.width * scale)),
    height: Math.max(1, Math.round(image.height * scale)),
  }
  const pixels = scale === 1 ? undefined : shrink(image, target)
  const { DeviceGray, DeviceRGB } = mupdf.ColorSpace
  const space = image.components === 1 ? DeviceGray : DeviceRGB
  // Making the new one may move MuPDF's memory, and with it the pixels of the old one.
  const result = new mupdf.Pixmap(space, [0, 0, target.width, target.height], false)
  result.getPixels().set(pixels ?? pixmap.getPixels())
  pixmap.destroy()
  return result
}

const pngHeader = 8

/** The packed pixels in a PNG, which a PDF can hold as they are. */
const packedPixels = (png: Uint8Array): Uint8Array => {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
  const parts: Uint8Array[] = []
  for (let at = pngHeader; at < png.length;) {
    const length = view.getUint32(at)
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8))
    if (type === "IDAT") parts.push(png.subarray(at + 8, at + 8 + length))
    at += length + 12
  }
  const result = new Uint8Array(parts.reduce((total, part) => total + part.length, 0))
  parts.reduce((at, part) => {
    result.set(part, at)
    return at + part.length
  }, 0)
  return result
}

type Encoded = { data: Uint8Array; filter: string; parameters?: Record<string, number> }

const asJpeg = (pixmap: mupdf.Pixmap, quality: number): Encoded => ({
  data: pixmap.asJPEG(quality),
  filter: "DCTDecode",
})

const asLossless = (pixmap: mupdf.Pixmap): Encoded => ({
  data: packedPixels(pixmap.asPNG()),
  filter: "FlateDecode",
  parameters: {
    Predictor: 15,
    Colors: pixmap.getNumberOfComponents(),
    BitsPerComponent: 8,
    Columns: pixmap.getWidth(),
  },
})

const isDrawing = (pixmap: mupdf.Pixmap): boolean => {
  const image = bitmapOf(pixmap)
  return hasFewColors(image, image.components === 1 ? drawingGrays : drawingColors)
}

/** Puts a smaller version in an image's place, if there is one. */
const replace = (
  doc: mupdf.PDFDocument,
  image: mupdf.PDFObject,
  { drawn, isMask }: { drawn: Size; isMask: boolean },
  { resolution, quality }: Setting,
): void => {
  const decoded = doc.loadImage(image).toPixmap()
  const components = decoded.getNumberOfComponents()
  if (decoded.getAlpha() !== 0 || ![1, 3, 4].includes(components)) return

  // Four inks for print take much more space than the three colors of a screen.
  const isPrint = components === 4
  const pixmap = isPrint ? decoded.convertToColorSpace(mupdf.ColorSpace.DeviceRGB) : decoded
  if (isPrint) decoded.destroy()

  const wasJpeg = formatOf(image) === "DCTDecode"
  const drawing = !wasJpeg && !isMask && isDrawing(pixmap)
  const small = resize(pixmap, drawn, drawing ? resolution * drawingDetail : resolution)
  const encoded = drawing || (isMask && !wasJpeg) ? asLossless(small) : asJpeg(small, quality)
  const size = { width: small.getWidth(), height: small.getHeight() }
  small.destroy()
  if (encoded.data.length > image.get("Length").asNumber() * worthwhileShare) return

  const space = isPrint ? doc.newName("DeviceRGB") : spaceOf(image)
  image.writeRawStream(encoded.data)
  image.delete("Decode")
  image.delete("DecodeParms")
  image.put("Filter", doc.newName(encoded.filter))
  if (encoded.parameters !== undefined) image.put("DecodeParms", encoded.parameters)
  image.put("ColorSpace", space)
  image.put("BitsPerComponent", 8)
  image.put("Width", size.width)
  image.put("Height", size.height)
}

/** Makes a document's images smaller where that is worth it. `report` gets the share that is done. */
export const compressImages = (
  doc: mupdf.PDFDocument,
  setting: Setting,
  report: (share: number) => void = () => {},
): void => {
  const numbers = imagesOf(doc)
  if (numbers.size === 0) return
  const sizes = measure(doc, numbers, (share) => report(share * measuringShare))
  const masks = new Set(
    [...sizes.keys()].map((number) => doc.newIndirect(number).get("SMask").asIndirect()),
  )
  const images = [...sizes].filter(([number]) => isReplaceable(doc.newIndirect(number)))
  images.forEach(([number, drawn], index) => {
    try {
      replace(doc, doc.newIndirect(number), { drawn, isMask: masks.has(number) }, setting)
    } catch {
      // An image in a way that MuPDF can't read or write stays as it is.
    }
    report(measuringShare + ((1 - measuringShare) * (index + 1)) / images.length)
  })
}
