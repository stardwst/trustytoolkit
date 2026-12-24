import { constants, deflateRawSync, deflateSync, inflateSync } from "node:zlib"

import { describe, expect, it } from "@trustytoolkit/utils/test"

import { join, latin, packedOnly } from "./bytes.ts"
import { measure } from "./measure.ts"

/** Bytes that repeat now and then, far and near, and don't in between. */
const mixed = (size: number): Uint8Array => {
  let seed = 7
  const next = () => (seed = (seed * 48_271) % 2_147_483_647)
  const bytes = new Uint8Array(size)
  for (let at = 0; at < size;) {
    const length = 1 + (next() % 300)
    const from = at - (next() % 32_768)
    if (from >= 0 && next() % 3 > 0) bytes.copyWithin(at, from, Math.min(from + length, at))
    else for (let end = Math.min(size, at + length); at < end; at += 1) bytes[at] = next() % 97
    at += length
  }
  return bytes
}

const kinds: [string, Uint8Array, object][] = [
  ["nothing", new Uint8Array(), {}],
  ["a single byte", latin("a"), {}],
  ["one byte many times", new Uint8Array(1_000_000), {}],
  ["a mix", mixed(300_000), {}],
  ["a mix that is packed quickly", mixed(300_000), { level: 1 }],
  ["a mix that isn't packed", mixed(300_000), { level: 0 }],
  ["a mix with the usual codes", mixed(300_000), { strategy: constants.Z_FIXED }],
  ["a mix without repeats", mixed(300_000), { strategy: constants.Z_HUFFMAN_ONLY }],
]

const most = 1_000_000

describe("measure", () => {
  it.each(kinds)("finds the end of %s", (_, bytes, options) => {
    const packed = deflateRawSync(bytes, options)
    const found = { size: bytes.length, end: packed.length }
    expect(measure(packed, most)).toEqual(found)
    expect(measure(join(packed, latin("something else")), most)).toEqual(found)
    expect(measure(join(packed, new Uint8Array(9)), most)).toEqual(found)
    expect(measure(packed.subarray(0, -1), most)).toBeUndefined()
  })

  it("stops when far too much comes out", () => {
    expect(measure(deflateRawSync(new Uint8Array(3_000_000)), most)).toBeUndefined()
  })
})

describe("packedOnly", () => {
  const bytes = mixed(100_000)
  const packed = new Uint8Array(deflateSync(bytes))
  const { length } = bytes

  it("leaves packed bytes as they are", async () => {
    expect(await packedOnly(packed, length)).toBe(packed)
  })

  it("takes out what follows them, and gives them a sum", async () => {
    expect(await packedOnly(join(packed, latin("hidden")), length)).toEqual(packed)
    expect(await packedOnly(packed.subarray(0, -4), length)).toEqual(packed)
  })

  it("takes out what is packed with them", async () => {
    const more = new Uint8Array(deflateSync(join(bytes, latin("hidden"))))
    const only = await packedOnly(more, length)
    expect(new Uint8Array(inflateSync(only ?? more))).toEqual(bytes)
  })

  it("refuses fewer bytes, damaged ones, and a wrong sum", async () => {
    expect(await packedOnly(packed, length + 1)).toBeUndefined()
    expect(await packedOnly(packed.subarray(0, -1), length)).toBeUndefined()
    expect(await packedOnly(join(packed.subarray(0, -4), latin("Zq7H")), length)).toBeUndefined()
    expect(await packedOnly(packed.subarray(0, 5000), length)).toBeUndefined()
    expect(await packedOnly(join(latin("ab"), packed), length)).toBeUndefined()
  })
})
