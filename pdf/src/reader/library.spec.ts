import { context, describe, expect, it } from "@trustytoolkit/utils/test"
import { Unloaded } from "@trustytoolkit/utils/worker"
import { vi } from "vitest"

import { createLibrary, Unknown } from "./library.ts"
import { checksumOf } from "./unpack.ts"

const numbers = (...values: number[]): Buffer =>
  Buffer.from(new Uint8Array(Uint32Array.from(values).buffer))

const list = Buffer.from(
  JSON.stringify([
    ["font", 3, checksumOf(Buffer.from("abc"))],
    ["map", 5, checksumOf(Buffer.from("deabc"))],
  ]),
)
/** "abc", then two new letters and the first three again. */
const steps = [numbers(3, 0, 0), Buffer.from("abc"), numbers(2, 5, 3), Buffer.from("de")]
const plain = Buffer.concat([numbers(list.length, checksumOf(list)), list, ...steps])

/** A connection that sends what it is told to. */
const connection = () => {
  let control: ReadableStreamDefaultController<Uint8Array> | undefined
  const open = vi.fn<Parameters<typeof createLibrary>[0]>(
    async () => new ReadableStream<Uint8Array>({ start: (started) => void (control = started) }),
  )
  return {
    open,
    send: (from: number, to?: number) => control?.enqueue(new Uint8Array(plain.subarray(from, to))),
    end: () => control?.close(),
    drop: () => control?.error(new Error("The connection is gone.")),
  }
}

/** How much has to come for the first file. */
const font = plain.indexOf("abc") + 3
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes)

describe("createLibrary", () => {
  it("hands out a file as soon as it is there, and the rest later", async () => {
    const { open, send } = connection()
    const { start, read } = createLibrary(open)
    start()
    const files = [read("font"), read("map")]
    await vi.waitFor(() => expect(open).toHaveBeenCalled())
    send(0, font)
    expect(text(await files[0]!)).toBe("abc")
    send(font)
    expect(text(await files[1]!)).toBe("deabc")
  })

  it("loads everything once, however often it is started or asked", async () => {
    const { open, send } = connection()
    const { start, read } = createLibrary(open)
    start()
    start()
    await vi.waitFor(() => expect(open).toHaveBeenCalled())
    send(0)
    await read("map")
    await read("font")
    start()
    expect(open).toHaveBeenCalledTimes(1)
  })

  it("asks for nothing because of a file that somebody wants", async () => {
    const { open } = connection()
    void createLibrary(open).read("font")
    expect(open).not.toHaveBeenCalled()
  })

  it("says that there is no such file", async () => {
    const { open, send, end } = connection()
    const { start, read } = createLibrary(open)
    start()
    const file = read("other")
    await vi.waitFor(() => expect(open).toHaveBeenCalled())
    send(0)
    end()
    await expect(file).rejects.toThrow(Unknown)
    await expect(read("other")).rejects.toThrow(Unknown)
  })

  it("keeps its own copy", async () => {
    const { open, send } = connection()
    const { start, read } = createLibrary(open)
    start()
    await vi.waitFor(() => expect(open).toHaveBeenCalled())
    send(0)
    ;(await read("font")).fill(0)
    expect(text(await read("font"))).toBe("abc")
  })

  for (const way of ["drop", "end"] as const) {
    context(`when the connection fails half way (${way})`, () => {
      it("keeps what came, says so for the rest, and starts anew when told to", async () => {
        const first = connection()
        const second = connection()
        const open = vi.fn<typeof first.open>(second.open).mockImplementationOnce(first.open)
        const failed = vi.fn<() => void>()
        const { start, read, losses } = createLibrary(open, failed)
        start()
        const map = read("map")
        await vi.waitFor(() => expect(first.open).toHaveBeenCalled())
        first.send(0, font)
        await read("font")
        first[way]()
        await expect(map).rejects.toThrow(Unloaded)
        expect(failed).toHaveBeenCalledTimes(1)
        expect(losses()).toBe(1)
        expect(text(await read("font"))).toBe("abc")
        await expect(read("map")).rejects.toThrow(Unloaded)
        expect(open).toHaveBeenCalledTimes(1)

        start()
        const again = read("map")
        await vi.waitFor(() => expect(second.open).toHaveBeenCalled())
        second.send(0)
        expect(text(await again)).toBe("deabc")
      })
    })
  }
})
