import { readdirSync, readFileSync } from "node:fs"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { deflate, long, png, type Part } from "../pdf/fixtures.ts"
import { decodePng, streamPng } from "./decodePng.ts"
import { Refusal } from "./protocol.ts"

const folder = new URL("../../fixtures/pngsuite/", import.meta.url)
const suite = readdirSync(folder).filter((name) => /^[^x].*\.png$/.test(name))

/** Puts the strips together again. */
const collect = ({ width, height }: { width: number; height: number }) => {
  const pixels = new Uint8Array(width * height * 4)
  const tops: number[] = []
  return {
    size: { width, height },
    pixels,
    tops,
    add: (rows: Uint8ClampedArray, top: number) => {
      pixels.set(rows, top * width * 4)
      tops.push(top)
      // What takes the rows may change them.
      rows.fill(7)
    },
  }
}

const expectSame = async (bytes: Uint8Array<ArrayBuffer>) => {
  const { picture, losses } = await decodePng(bytes)
  const { width, height, profile } = picture
  const streamed = await streamPng(bytes, collect)
  expect(streamed.made.size).toEqual({ width, height })
  expect(streamed.made.pixels).toEqual(picture.pixels)
  expect(streamed.profile).toEqual(profile)
  expect(streamed.losses).toEqual(losses)
  return streamed.made
}

/** Every row differs from the others. */
const tall = async (height: number, parts: Part[] = []) =>
  png(
    { width: 3, height },
    parts,
    await deflate(
      Array.from({ length: height * 10 }, (_, at) => (at % 10 === 0 ? 0 : (at * 7) & 255)),
    ),
  )

describe("streamPng", () => {
  it.each(suite)("gives the same pixels as the whole picture for %s", async (name) => {
    await expectSame(new Uint8Array(readFileSync(new URL(name, folder))))
  })

  context("when the sum behind the pixels is wrong or missing", () => {
    it("refuses the PNG, also a large one whose rows all come before that", async () => {
      const [width, height] = [900, 1200]
      const row = width * 3 + 1
      const packed = await deflate(
        Array.from({ length: height * row }, (_, at) => (at % row === 0 ? 0 : (at * at * 7) % 251)),
      )
      const wrong = packed.slice()
      wrong[wrong.length - 1]! ^= 255
      const read = (data: Uint8Array) => streamPng(png({ width, height }, [], data), collect)
      expect((await read(packed)).made.size).toEqual({ width, height })
      for (const data of [wrong, packed.slice(0, -4)]) {
        // oxlint-disable-next-line no-await-in-loop
        await expect(read(data)).rejects.toMatchObject({ problem: "damaged" })
      }
    })
  })

  it("ends with a shorter strip where the height asks for it", async () => {
    expect((await expectSame(await tall(600))).tops).toEqual([0, 256, 512])
    expect((await expectSame(await tall(512))).tops).toEqual([0, 256])
    expect((await expectSame(await tall(1))).tops).toEqual([0])
  })

  it("turns a picture that is on its side", async () => {
    const exif = [
      73, 73, 42, 0, 8, 0, 0, 0, 1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0,
    ]
    const { size } = await expectSame(await tall(300, [["eXIf", exif]]))
    expect(size).toEqual({ width: 300, height: 3 })
  })

  it("keeps the colors that a picture states", async () => {
    await expectSame(await tall(300, [["gAMA", long(100_000)]]))
    await expectSame(await tall(300, [["cICP", [12, 13, 0, 1]]]))
  })

  context("when the size is too big for what takes it", () => {
    it("is refused before anything is unpacked", async () => {
      const broken = png({ width: 3, height: 2 }, [], [1, 2, 3])
      const refuse = (): never => {
        throw new Refusal("size")
      }
      await expect(streamPng(broken, refuse)).rejects.toMatchObject({ problem: "size" })
      await expect(streamPng(broken, collect)).rejects.toMatchObject({ problem: "damaged" })
    })
  })
})
