import type { Page } from "@playwright/test"

import {
  oddCompany,
  oddExifs,
  oddHidden,
  oddParts,
  oddPngs,
  oddPrints,
  oddProfiles,
  oddTurns,
  oddWebps,
  type Odd,
} from "../../image/src/clean/odd.ts"
import { cleanPhoto } from "../../image/src/clean/photo.ts"
import { add, unsound } from "./images.ts"
import { anyScreen, describe, expect, it, openTool } from "./test.ts"

/** The size and every pixel of a picture as this browser shows it, or nothing if it doesn't. */
const seen = (page: Page, type: string, bytes: Uint8Array): Promise<string> =>
  page.evaluate(
    async ([mimeType, data]) => {
      const image = new Image()
      image.src = `data:${mimeType};base64,${data}`
      try {
        await image.decode()
      } catch {
        return ""
      }
      const canvas = document.createElement("canvas")
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const brush = canvas.getContext("2d")!
      brush.drawImage(image, 0, 0)
      const { data: pixels } = brush.getImageData(0, 0, canvas.width, canvas.height)
      return `${canvas.width} × ${canvas.height}: ${pixels.join(" ")}`
    },
    [type, Buffer.from(bytes).toString("base64")] as const,
  )

/**
 * Browsers don't agree on what to make of values that are wrong, rare or in the wrong place. A photo
 * has to look as before in each of them once it is clean, whichever way this one takes them.
 */
const tables: [format: string, type: string, rows: Odd[]][] = [
  ["PNG", "image/png", oddPngs],
  ["PNG with a color profile and more", "image/png", oddCompany],
  ["JPG with an odd color profile", "image/jpeg", oddProfiles],
  ["JPG with a color profile in odd parts", "image/jpeg", oddParts],
  ["PNG with odd EXIF", "image/png", oddTurns],
  ["JPG with odd EXIF", "image/jpeg", oddExifs],
  ["WebP", "image/webp", oddWebps],
  ["PNG with something hidden", "image/png", oddHidden],
  ["JPG with an odd resolution", "image/jpeg", oddPrints.filter(([, one]) => one[0] === 0xff)],
  ["PNG with an odd resolution", "image/png", oddPrints.filter(([, one]) => one[0] !== 0xff)],
]

describe("A photo without its hidden details", () => {
  for (const [format, type, rows] of tables) {
    it(`looks the same in this browser as before: ${format}`, anyScreen, async ({ page }) => {
      await page.goto("/robots.txt")
      const looks = await Promise.all(
        rows.map(async ([what, before]) => {
          const { bytes } = await cleanPhoto(before)
          const [then, now] = await Promise.all([before, bytes].map((one) => seen(page, type, one)))
          // One that this browser couldn't open may open now.
          return { what, isSame: then === "" || then === now }
        }),
      )
      const changed = looks.filter(({ isSame }) => !isSame).map(({ what }) => what)
      expect(changed).toEqual([])
    })
  }
})

describe("A PNG with a wrong sum behind its pixels, or none", () => {
  for (const slug of [
    "compress-image",
    "compress-png",
    "crop-image",
    "gif-maker",
    "image-color-picker",
    "jpg-to-pdf",
    "png-to-jpg",
    "png-to-pdf",
    "remove-photo-metadata",
    "resize-image",
  ]) {
    it(`is refused in every browser: ${slug}`, anyScreen, async ({ page }) => {
      for (const file of unsound()) {
        /* oxlint-disable no-await-in-loop */
        await openTool(page, `/${slug}`)
        await add(page, file)
        await expect(page.getByText(`${file.name} is damaged`)).toBeVisible()
        /* oxlint-enable no-await-in-loop */
      }
    })
  }
})
