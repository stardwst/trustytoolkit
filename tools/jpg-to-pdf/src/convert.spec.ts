import { join, latin } from "@trustytoolkit/image/clean/bytes"
import * as make from "@trustytoolkit/image/clean/fixtures"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { readWhole } from "./convert.ts"
import type { Picture } from "./picture.ts"

const { isIn, secret, segment } = make

const read = async (
  bytes: Uint8Array<ArrayBuffer>,
  format: "jpeg" | "png",
): Promise<Picture | "damaged" | undefined> => readWhole({ file: new Blob([bytes]), bytes, format })

/** The picture of a file that has nothing wrong. */
const pictureIn = async (...from: Parameters<typeof read>): Promise<Picture> => {
  const picture = await read(...from)
  if (typeof picture !== "object") throw new Error("The image isn't taken as it is.")
  return picture
}

describe("an image that goes into a PDF as it is", () => {
  it("leaves out what is hidden in the file, also in the parts that the picture needs", async () => {
    const photo = make.withSegments(
      segment(0xe0, "JFIF\0", Uint8Array.of(1, 1, 0, 0, 1, 0, 1, 0, 0), secret),
      segment(0xe1, "Exif\0\0", make.exif({ orientation: 6 })),
      segment(0xe2, "ICC_PROFILE\0\x01\x01", make.profile()),
    )
    const bytes = join(photo.subarray(0, -2), latin(secret), photo.subarray(-2))
    const picture = await pictureIn(bytes, "jpeg")
    expect(picture).toMatchObject({ orientation: 6, encoding: "jpeg" })
    const data = new Uint8Array(await picture.data.arrayBuffer())
    expect(isIn(data, secret)).toBe(false)
    const { color } = picture
    const profile = "profile" in color ? color.profile?.data : undefined
    expect(profile).toBeDefined()
    expect(isIn(profile ?? bytes, secret)).toBe(false)
  })

  it("is turned as the list shows it, also by a note that browsers don't follow", async () => {
    const note = make.pngChunk("eXIf", make.exif({ orientation: 6 }))
    note.set([1, 2, 3, 4], note.length - 4)
    const bytes = make.png([note])
    const picture = await pictureIn(bytes, "png")
    expect(picture.orientation).toBe(6)
  })

  context("when something follows the pixels", () => {
    it("leaves that out, and keeps the rest as it is", async () => {
      const bytes = join(
        make.pngStart,
        make.pngHeader,
        make.pngChunk("IDAT", make.pixels, secret),
        make.pngChunk("IEND"),
      )
      const { data } = await pictureIn(bytes, "png")
      expect(isIn(new Uint8Array(await data.arrayBuffer()), secret)).toBe(false)
    })
  })

  context("when the file holds more than can be accounted for", () => {
    it("has to be drawn anew, as it is damaged", async () => {
      const bytes = make.png([make.pngChunk("PLTE", secret.slice(0, 4))])
      expect(await read(bytes, "png")).toBe("damaged")
      expect(await read(make.png(), "png")).toBeTypeOf("object")
    })
  })
})
