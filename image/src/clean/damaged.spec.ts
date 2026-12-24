import { describe, expect, it } from "@trustytoolkit/utils/test"

import { join, latin, text } from "./bytes.ts"
import { isIn, plainJpeg, progressive, rare, restarts, secret, twelve } from "./fixtures.ts"
import { cleanPhoto } from "./photo.ts"

/** Where the compressed pixels of a JPG with one round of them start. */
const pixelsOf = (bytes: Uint8Array): number => {
  const start = bytes.lastIndexOf(0xda) + 1
  return start + (bytes[start + 1] ?? 0)
}

/** Without the bytes that only fill up the space before another one of them, as decoders read it. */
const filled = (bytes: Uint8Array): string => text(bytes).replaceAll(/\u00ff+/g, "\u00ff")

describe("a JPG with one damaged byte among its pixels", () => {
  it.each([
    ["with marks for a fresh start", restarts],
    ["without them", plainJpeg],
    ["in several rounds", progressive],
  ])(
    "%s keeps all that a browser would show, or is refused",
    async (_, photo) => {
      const whole = (await cleanPhoto(photo)).bytes
      const start = pixelsOf(whole)
      let refused = 0
      for (let at = start; at < whole.length - 2; at += 1) {
        const damaged = join(whole)
        damaged[at] = 0xff
        // A browser finds the end of the picture here, so the rest isn't part of it.
        if (damaged[at + 1] === 0xd9) continue
        // oxlint-disable-next-line no-await-in-loop
        const result = await cleanPhoto(damaged).catch((error: Error) => error)
        if (result instanceof Error) {
          expect(result.message).toContain("damaged")
          refused += 1
        } else if (result.removed.length === 0) {
          expect(filled(result.bytes) === filled(damaged), `byte ${at}`).toBe(true)
        } else {
          // The codes come to an end sooner now, as they do for a browser. The page says so.
          expect(result.removed).toEqual([{ kind: "other" }])
        }
      }
      expect(refused).toBeGreaterThan((whole.length - start) / 2)
    },
    20_000,
  )

  it("is refused if a mark for a fresh start is missing or counts wrong", async () => {
    const start = pixelsOf(restarts)
    const mark = restarts.findIndex(
      (byte, at) => at > start && byte === 0xff && (restarts[at + 1] ?? 0) >= 0xd0,
    )
    const without = join(restarts.subarray(0, mark), restarts.subarray(mark + 2))
    const wrong = join(restarts)
    wrong[mark + 1] = 0xd5
    await expect(cleanPhoto(without)).rejects.toThrow("damaged")
    await expect(cleanPhoto(wrong)).rejects.toThrow("damaged")
  })
})

describe("a rare kind of JPG", () => {
  it.each(Object.entries(rare))("with %s stays as it is", async (_, photo) => {
    const { bytes, removed } = await cleanPhoto(photo)
    expect(removed).toEqual([])
    expect(bytes).toEqual(photo)
  })

  it.each(Object.entries(rare))("with %s loses what follows its last pixel", async (_, photo) => {
    const longer = join(photo.subarray(0, -2), latin(secret), photo.subarray(-2))
    const { bytes, removed } = await cleanPhoto(longer)
    expect(removed).toEqual([{ kind: "other" }])
    expect(isIn(bytes, secret)).toBe(false)
    expect(bytes).toEqual(photo)
  })

  it("is refused if browsers don't show it either", async () => {
    await expect(cleanPhoto(twelve)).rejects.toThrow("damaged")
  })
})
