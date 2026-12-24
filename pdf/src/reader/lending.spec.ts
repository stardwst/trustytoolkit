import { describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { borrow, lend, type Borrowed } from "./lending.ts"
import { Missing, Unknown } from "./library.ts"

const setUp = (read: Borrowed["read"]) => {
  const { port1, port2 } = new MessageChannel()
  const start = vi.fn<() => void>()
  lend(start, read, port1)
  return { start, borrowed: borrow(port2), close: () => port1.close() }
}

describe("lending", () => {
  it("hands each reader the file it asked for", async () => {
    const { borrowed, close } = setUp(async (name) => new TextEncoder().encode(name))
    const files = await Promise.all(["font", "map"].map((name) => borrowed.read(name)))
    expect(files.map((bytes) => new TextDecoder().decode(bytes))).toEqual(["font", "map"])
    close()
  })

  it("passes on why a file isn't there", async () => {
    const { borrowed, close } = setUp(async (name) => {
      if (name === "other") throw new Unknown()
      throw new Missing(name === "decoder")
    })
    await expect(borrowed.read("other")).rejects.toThrow(Unknown)
    await expect(borrowed.read("font")).rejects.toMatchObject({ isUnsupported: false })
    await expect(borrowed.read("decoder")).rejects.toMatchObject({ isUnsupported: true })
    close()
  })

  it("starts the page's library", async () => {
    const { start, borrowed, close } = setUp(async () => new Uint8Array())
    borrowed.start()
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1))
    close()
  })
})
