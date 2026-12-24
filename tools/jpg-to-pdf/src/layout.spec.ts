import type { Orientation } from "@trustytoolkit/image/metadata"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { defaults, layOut, placement, type Settings } from "./layout.ts"

const photo = { width: 4000, height: 3000 }
const paper = (changed: Partial<Settings> = {}): Settings => ({
  ...defaults,
  paper: "a4",
  ...changed,
})

describe("layOut", () => {
  context("when pages take the shape of their images", () => {
    it("fills the page, no wider than a sheet of paper", () => {
      const { page, image } = layOut(photo, defaults)
      expect(page.width / page.height).toBeCloseTo(4 / 3)
      expect(page.height).toBeCloseTo(595.28)
      expect(image).toEqual({ ...page, x: 0, y: 0 })
    })

    it("keeps a small image the size it has on a screen", () => {
      expect(layOut({ width: 96, height: 192 }, defaults).page).toEqual({ width: 72, height: 144 })
    })

    it("stays within what a PDF allows for a very long one", () => {
      expect(layOut({ width: 500, height: 60_000 }, defaults).page.height).toBe(14_400)
    })
  })

  context("when pages are paper", () => {
    it("turns the page to suit each image", () => {
      expect(layOut(photo, paper()).page).toEqual({ width: 841.89, height: 595.28 })
      expect(layOut({ width: 3000, height: 4000 }, paper()).page).toEqual({
        width: 595.28,
        height: 841.89,
      })
    })

    it("keeps the direction a person picked", () => {
      expect(layOut(photo, paper({ direction: "portrait" })).page.width).toBe(595.28)
      expect(layOut(photo, paper({ paper: "letter", direction: "landscape" })).page.width).toBe(792)
    })

    it("centers the whole image inside the margin", () => {
      const { page, image } = layOut(photo, paper({ direction: "portrait", margin: true }))
      expect(image.x).toBeCloseTo(36)
      expect(image.width).toBeCloseTo(page.width - 72)
      expect(image.width / image.height).toBeCloseTo(4 / 3)
      expect(image.y).toBeCloseTo((page.height - image.height) / 2)
    })

    it("doesn't blow a small image up", () => {
      expect(layOut({ width: 100, height: 50 }, paper()).image).toMatchObject({
        width: 100,
        height: 50,
      })
    })
  })
})

describe("placement", () => {
  const layout = {
    page: { width: 100, height: 100 },
    image: { x: 10, y: 20, width: 40, height: 60 },
  }
  /** Where the corner that comes first in the data, its top left, ends up. */
  const first = (orientation: Orientation) => {
    const [, , c, d, e, f] = placement(orientation, layout)
    return [c + e, d + f]
  }
  /** Where the end of the first row ends up. */
  const second = (orientation: Orientation) => {
    const [a, b, c, d, e, f] = placement(orientation, layout)
    return [a + c + e, b + d + f]
  }

  it("puts the first row where EXIF says that it belongs", () => {
    const [left, right, bottom, top] = [10, 50, 20, 80]
    const rows: Record<Orientation, number[][]> = {
      1: [
        [left, top],
        [right, top],
      ],
      2: [
        [right, top],
        [left, top],
      ],
      3: [
        [right, bottom],
        [left, bottom],
      ],
      4: [
        [left, bottom],
        [right, bottom],
      ],
      5: [
        [left, top],
        [left, bottom],
      ],
      6: [
        [right, top],
        [right, bottom],
      ],
      7: [
        [right, bottom],
        [right, top],
      ],
      8: [
        [left, bottom],
        [left, top],
      ],
    }
    for (const orientation of [1, 2, 3, 4, 5, 6, 7, 8] as const) {
      expect([first(orientation), second(orientation)], `${orientation}`).toEqual(rows[orientation])
    }
  })
})
