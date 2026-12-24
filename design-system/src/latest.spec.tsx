import { act, renderHook } from "@testing-library/react"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { useLatest } from "./latest.ts"

const settle = () => act(async () => void (await Promise.resolve()))

describe("useLatest", () => {
  it("keeps the last output until the next is there", async () => {
    const work = async (text: string) => text.toUpperCase()
    const { result, rerender } = renderHook(({ text }) => useLatest(work, text), {
      initialProps: { text: "a" },
    })
    expect(result.current).toMatchObject({ output: undefined, working: true })
    await settle()
    expect(result.current).toMatchObject({ output: "A", working: false })
    rerender({ text: "b" })
    expect(result.current).toMatchObject({ output: "A", working: true })
    await settle()
    expect(result.current).toMatchObject({ output: "B", working: false })
  })

  context("when the work fails", () => {
    it("says so, and can try again", async () => {
      let broken = true
      const work = async (text: string) => {
        if (broken) throw new Error("No worker")
        return text
      }
      const { result } = renderHook(() => useLatest(work, "a"))
      await settle()
      expect(result.current).toMatchObject({ output: undefined, working: false, failed: true })
      broken = false
      act(() => result.current.retry())
      await settle()
      expect(result.current).toMatchObject({ output: "a", working: false, failed: false })
    })
  })
})
