import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"

import { prepareZXingModule, readBarcodes, type ReaderOptions } from "zxing-wasm/reader"

import type { Type } from "./encode.ts"

const file = createRequire(import.meta.url).resolve("zxing-wasm/reader/zxing_reader.wasm")
const wasmBinary = (await readFile(file)).buffer as ArrayBuffer
prepareZXingModule({ overrides: { wasmBinary } })

const formats = {
  code128: ["Code128"],
  ean13: ["EAN13"],
  upca: ["UPCA"],
  ean8: ["EAN8"],
  code39: ["Code39"],
  itf14: ["ITF14"],
} satisfies Record<Type, ReaderOptions["formats"]>

/** Reads a picture with ZXing-C++, which has nothing in common with our own code. */
export const read = async (picture: Blob, type: Type): Promise<string | undefined> => {
  const [found] = await readBarcodes(picture, { formats: formats[type] })
  if (!found?.isValid) return undefined
  // A UPC-A is an EAN-13 that begins with 0, and it is read as one.
  return type === "upca" ? found.text.replace(/^0/, "") : found.text
}
