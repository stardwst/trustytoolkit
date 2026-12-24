import { createHash } from "node:crypto"
import { readdir, readFile } from "node:fs/promises"

import { describe, expect, it } from "@trustytoolkit/utils/test"

import expected from "../../fixtures/pngsuite/pixels.json" with { type: "json" }
import { pngChunks } from "../inspect.ts"
import { decodePng } from "./decodePng.ts"

const folder = new URL("../../fixtures/pngsuite/", import.meta.url)
const read = async (name: string) => new Uint8Array(await readFile(new URL(name, folder)))

/** Without the brightness curve that most of them state, as the other decoder gives the numbers as stored. */
const asStored = (bytes: Uint8Array): Uint8Array<ArrayBuffer> => {
  const curves = [...pngChunks(bytes)].filter(({ name }) => name === "gAMA")
  return new Uint8Array(
    bytes.filter((_, at) => !curves.some(({ start, end }) => at >= start && at < end)),
  )
}

describe("the images of PngSuite", () => {
  it("come out as in another decoder, pixel for pixel", async () => {
    const found = await Promise.all(
      Object.keys(expected).map(async (name) => {
        const { picture } = await decodePng(asStored(await read(name)))
        return [name, createHash("sha256").update(picture.pixels).digest("hex")]
      }),
    )
    expect(Object.fromEntries(found)).toEqual(expected)
  })

  it("are refused if they are broken", async () => {
    const broken = (await readdir(folder)).filter((name) => /^x.*\.png$/.test(name))
    expect(broken).toHaveLength(14)
    const problems = await Promise.all(
      broken.map(async (name) =>
        decodePng(await read(name)).then(
          () => `${name} was read`,
          (error: { problem?: string }) => error.problem,
        ),
      ),
    )
    // Those with a broken start could be anything.
    expect(problems.every((problem) => problem === "damaged" || problem === "format")).toBe(true)
  })
})
