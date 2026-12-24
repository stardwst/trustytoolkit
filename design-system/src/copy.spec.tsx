import { act, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { useCopy } from "./copy.ts"

const clipboard = (writeText: (text: string) => Promise<void>) =>
  vi.stubGlobal("navigator", { clipboard: { writeText } })

afterEach(() => void vi.unstubAllGlobals())

describe("useCopy", () => {
  it("says that it copied, until the text is another", async () => {
    const write = vi.fn(async () => {})
    clipboard(write)
    const { result, rerender } = renderHook(({ text }) => useCopy(text), {
      initialProps: { text: "a" },
    })
    expect(result.current.outcome).toBeUndefined()
    await act(() => result.current.copy())
    expect(write).toHaveBeenCalledWith("a")
    expect(result.current.outcome).toBe("copied")
    rerender({ text: "b" })
    expect(result.current.outcome).toBeUndefined()
  })

  it("says when the browser didn't allow it", async () => {
    clipboard(async () => {
      throw new Error("Not allowed")
    })
    const { result } = renderHook(() => useCopy("a"))
    await act(() => result.current.copy())
    expect(result.current.outcome).toBe("blocked")
  })
})
