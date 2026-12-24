import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { uprightDetails } from "./exif.ts"

/** A HEIC's Exif block that only says how the camera was held. */
const block = (little: boolean, orientation: number, gap = 0): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(4 + gap + 26)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, gap)
  const start = 4 + gap
  view.setUint16(start, little ? 0x4949 : 0x4d4d)
  view.setUint16(start + 2, 42, little)
  view.setUint32(start + 4, 8, little)
  view.setUint16(start + 8, 1, little)
  view.setUint16(start + 10, 0x0112, little)
  view.setUint16(start + 12, 3, little)
  view.setUint32(start + 14, 1, little)
  view.setUint16(start + 18, orientation, little)
  return bytes
}

describe("the details of a photo", () => {
  context("when they say that the photo has to be turned", () => {
    it.each([true, false])("says that it is upright, with little end first: %s", (little) => {
      expect(uprightDetails(block(little, 6))).toEqual(block(little, 1).slice(4))
    })
  })

  context("when they don't start right away", () => {
    it("finds them", () => {
      expect(uprightDetails(block(true, 8, 6))).toEqual(block(true, 1).slice(4))
    })
  })

  context("when they are cut off or something else", () => {
    it("leaves them out", () => {
      expect(uprightDetails(new Uint8Array(2))).toBeUndefined()
      expect(uprightDetails(block(true, 6).slice(0, 20))).toBeUndefined()
      expect(uprightDetails(new Uint8Array(40))).toBeUndefined()
    })
  })
})
