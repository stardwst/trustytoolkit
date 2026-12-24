import { crc32 } from "node:zlib"

import { describe, expect, it } from "@trustytoolkit/utils/test"

import { pngChunk } from "./chunk.ts"

describe("pngChunk", () => {
  it("puts the length first, and a checksum of the name and content last", () => {
    const content = Uint8Array.from({ length: 1000 }, (_, at) => (at * 7) % 256)
    const chunk = pngChunk("IDAT", content)
    const view = new DataView(chunk.buffer)
    expect(chunk).toHaveLength(1012)
    expect(view.getUint32(0)).toBe(1000)
    expect(String.fromCharCode(...chunk.subarray(4, 8))).toBe("IDAT")
    expect(chunk.subarray(8, 1008)).toEqual(content)
    expect(view.getUint32(1008)).toBe(crc32(chunk.subarray(4, 1008)))
  })
})
