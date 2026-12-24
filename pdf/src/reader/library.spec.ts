import { afterEach, context, describe, expect, it, vi } from "@trustytoolkit/utils/test"
import { Unloaded } from "@trustytoolkit/utils/worker"

import { createLibrary, Gone, Missing, pauses, readFrom, Unknown, type Read } from "./library.ts"

const encode = (text: string) => new TextEncoder().encode(text)
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes)

/** Lets everything happen that waits for nothing but its turn. */
const settle = () => new Promise((resolve) => setTimeout(resolve))

type Try = {
  found: (name: string, content?: string) => void
  end: () => void
  fail: (error?: Error) => void
}

/** A library whose server and clock do what they are told to. */
const setUp = (canUse?: (name: string) => boolean) => {
  const tries: Try[] = []
  const waits: { length: number; end: () => void }[] = []
  const library = createLibrary({
    load: (found) =>
      new Promise((resolve, reject) =>
        tries.push({
          found: (name, content = name) => found(name, encode(content)),
          end: resolve,
          fail: (error = new Error("The connection is gone.")) => reject(error),
        }),
      ),
    wait: (length) => new Promise((end) => waits.push({ length, end })),
    ...(canUse && { canUse }),
  })
  /** Lets the try that goes on fail. */
  const fail = async (error?: Error) => {
    tries.at(-1)?.fail(error)
    await settle()
  }
  /** Lets the pause that goes on end. */
  const pass = async () => {
    waits.at(-1)?.end()
    await settle()
  }
  return { ...library, tries, waits, fail, pass }
}

describe("createLibrary", () => {
  it("hands out a file as soon as it is there, and the rest later", async () => {
    const { start, read, tries } = setUp()
    start()
    const files = [read("font"), read("map")]
    tries[0]?.found("font")
    expect(text(await files[0]!)).toBe("font")
    tries[0]?.found("map")
    expect(text(await files[1]!)).toBe("map")
  })

  it("loads everything once, however often it is started or asked", async () => {
    const { start, read, tries, whole, resume } = setUp()
    start()
    start()
    tries[0]?.found("font")
    tries[0]?.end()
    await whole()
    await read("font")
    start()
    resume()
    expect(tries).toHaveLength(1)
  })

  it("asks for nothing because of a file that somebody wants", () => {
    const { read, tries } = setUp()
    void read("font")
    expect(tries).toHaveLength(0)
  })

  it("says that there is no such file", async () => {
    const { start, read, tries } = setUp()
    start()
    const file = read("other")
    tries[0]?.end()
    await expect(file).rejects.toThrow(Unknown)
    await expect(read("other")).rejects.toThrow(Unknown)
  })

  it("keeps its own copy", async () => {
    const { start, read, tries } = setUp()
    start()
    tries[0]?.found("font")
    ;(await read("font")).fill(0)
    expect(text(await read("font"))).toBe("font")
  })

  context("when the connection fails half way", () => {
    it("keeps what came, says so for the rest, and tries again by itself", async () => {
      const { start, read, tries, fail, pass, whole } = setUp()
      start()
      const map = read("map")
      const isWhole = whole()
      tries[0]?.found("font")
      await Promise.all([expect(map).rejects.toThrow(Missing), fail()])
      expect(text(await read("font"))).toBe("font")
      await expect(read("map")).rejects.toThrow(Unloaded)
      // What somebody wants doesn't bring it on.
      expect(tries).toHaveLength(1)

      await pass()
      const again = read("map")
      tries[1]?.found("map")
      tries[1]?.end()
      expect(text(await again)).toBe("map")
      await expect(isWhole).resolves.toBeUndefined()
    })
  })

  context("when the server can't be reached for long", () => {
    it("waits longer and longer, and stops after the last try", async () => {
      const { start, tries, waits, fail, pass, hasStopped, subscribe } = setUp()
      const listener = vi.fn<() => void>()
      const unsubscribe = subscribe(listener)
      start()
      for (const _ of pauses) {
        // oxlint-disable-next-line no-await-in-loop
        await fail()
        expect(hasStopped()).toBe(false)
        // oxlint-disable-next-line no-await-in-loop
        await pass()
      }
      expect(waits.map(({ length }) => length)).toEqual([
        2_000, 5_000, 15_000, 30_000, 60_000, 120_000, 300_000,
      ])
      listener.mockClear()
      await fail()
      expect(hasStopped()).toBe(true)
      expect(listener).toHaveBeenCalled()
      expect(waits).toHaveLength(pauses.length)
      expect(tries).toHaveLength(pauses.length + 1)

      unsubscribe()
      listener.mockClear()
      start()
      expect(hasStopped()).toBe(false)
      expect(listener).not.toHaveBeenCalled()
    })

    for (const way of ["start", "resume"] as const) {
      it(`tries at once, and waits as at first after that (${way})`, async () => {
        const { tries, waits, fail, pass, ...library } = setUp()
        library.start()
        await fail()
        await pass()
        await fail()
        library[way]()
        expect(tries).toHaveLength(3)
        // The pause that was cut short brings no try of its own.
        await pass()
        expect(tries).toHaveLength(3)
        await fail()
        expect(waits.map(({ length }) => length)).toEqual([2_000, 5_000, 2_000])
      })
    }
  })

  context("when the server doesn't have the files", () => {
    it("stops at once", async () => {
      const { start, read, waits, fail, hasStopped } = setUp()
      start()
      await fail(new Gone())
      expect([hasStopped(), waits]).toEqual([true, []])
      await expect(read("font")).rejects.toThrow(Missing)
    })
  })

  context("when the browser can't use a file", () => {
    it("says so, and hands out the others", async () => {
      const { start, read, tries } = setUp((name) => name !== "map")
      start()
      tries[0]?.found("font")
      expect(text(await read("font"))).toBe("font")
      await expect(read("map")).rejects.toMatchObject({ isUnsupported: true })
    })
  })
})

describe("readFrom", () => {
  afterEach(() => void vi.useRealTimers())

  it("knows what it missed itself, and nothing of other readers", async () => {
    const read: Read = async (name) => {
      if (name === "font") return encode(name)
      throw name === "map" ? new Missing() : new Unknown()
    }
    const [one, other] = [readFrom({ read }), readFrom({ read })]
    await one.read("map").catch(() => {})
    await other.read("font")
    await other.read("other").catch(() => {})
    expect(one.missing()).toBeInstanceOf(Missing)
    expect(other.missing()).toBeUndefined()
  })

  it("tells once that it waits, and when that is over", async () => {
    vi.useFakeTimers()
    const ends: (() => void)[] = []
    const onWaiting = vi.fn<(isWaiting: boolean) => void>()
    const read: Read = (name) => new Promise((resolve) => ends.push(() => resolve(encode(name))))
    const reader = readFrom({ read }, onWaiting)
    const files = [reader.read("font"), reader.read("map")]
    vi.advanceTimersByTime(500)
    expect(onWaiting).not.toHaveBeenCalled()
    vi.advanceTimersByTime(500)
    expect(onWaiting.mock.calls).toEqual([[true]])
    ends[0]?.()
    await files[0]
    expect(onWaiting).toHaveBeenCalledTimes(1)
    ends[1]?.()
    await files[1]
    expect(onWaiting.mock.calls).toEqual([[true], [false]])
  })

  it("says nothing if the files are there soon", async () => {
    vi.useFakeTimers()
    const onWaiting = vi.fn<(isWaiting: boolean) => void>()
    await readFrom({ read: async (name) => encode(name) }, onWaiting).read("font")
    vi.advanceTimersByTime(5_000)
    expect(onWaiting).not.toHaveBeenCalled()
  })
})
