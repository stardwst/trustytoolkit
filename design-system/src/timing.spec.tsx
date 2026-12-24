import { act, renderHook } from "@testing-library/react"
import { afterEach, context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { useLasting, useSettled } from "./timing.ts"

afterEach(() => {
  vi.useRealTimers()
})

const wait = (time: number) => act(() => vi.advanceTimersByTime(time))

describe("useSettled", () => {
  it("follows once the value has stayed", () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(useSettled, { initialProps: "a" })
    rerender("ab")
    wait(1000)
    rerender("abc")
    wait(1000)
    expect(result.current).toBe("a")
    wait(500)
    expect(result.current).toBe("abc")
  })
})

describe("useLasting", () => {
  it("waits before it says that something goes on, and not when it ends", () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(useLasting, { initialProps: true })
    wait(399)
    expect(result.current).toBe(false)
    wait(1)
    expect(result.current).toBe(true)
    rerender(false)
    expect(result.current).toBe(false)
  })

  context("when it ends soon", () => {
    it("says nothing", () => {
      vi.useFakeTimers()
      const { result, rerender } = renderHook(useLasting, { initialProps: true })
      wait(100)
      rerender(false)
      wait(1000)
      expect(result.current).toBe(false)
    })
  })
})
