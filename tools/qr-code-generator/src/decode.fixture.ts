import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"

import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader"

import { widthOf, margin } from "./picture.ts"
import type { Level } from "./qr/capacity.ts"
import type { Matrix } from "./qr/matrix.ts"

const file = createRequire(import.meta.url).resolve("zxing-wasm/reader/zxing_reader.wasm")
const wasmBinary = (await readFile(file)).buffer as ArrayBuffer
prepareZXingModule({ overrides: { wasmBinary } })

export type Read = { text: string; level: Level; version: number }

/** Reads a picture with ZXing-C++, which has nothing in common with our own code. */
export const read = async (picture: Blob | ImageData): Promise<Read | undefined> => {
  const [found] = await readBarcodes(picture, { formats: ["QRCode"] })
  if (!found?.isValid) return undefined
  return {
    text: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(found.bytes),
    level: found.ecLevel as Level,
    version: Number(found.version),
  }
}

/** Reads a code from its squares, three pixels each. */
export const decode = (matrix: Matrix): Promise<Read | undefined> => {
  const scale = 3
  const width = widthOf(matrix) * scale
  const data = new Uint8ClampedArray(width ** 2 * 4).fill(255)
  matrix.squares.forEach((dark, index) => {
    if (!dark) return
    const left = ((index % matrix.size) + margin) * scale
    const top = (Math.floor(index / matrix.size) + margin) * scale
    for (let y = top; y < top + scale; y += 1) {
      for (let x = left; x < left + scale; x += 1)
        data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3)
    }
  })
  return read({ data, width, height: width, colorSpace: "srgb" } as ImageData)
}
