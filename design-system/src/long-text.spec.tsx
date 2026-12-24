import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { useLongText } from "./long-text.ts"

// The test browser lacks it.
vi.stubGlobal("PerformanceNavigationTiming", Object)

const Area = () => {
  const { area, text, empty, isCut, typing } = useLongText()
  return (
    <>
      <textarea ref={area} {...typing} />
      <output>{`${text.length} ${isCut}`}</output>
      <button type="button" onClick={empty}>
        Clear
      </button>
    </>
  )
}

const area = () => screen.getByRole<HTMLTextAreaElement>("textbox")
const paste = (text: string) => fireEvent.paste(area(), { clipboardData: { getData: () => text } })

describe("useLongText", () => {
  it("leaves a short paste to the browser", () => {
    render(<Area />)
    expect(paste("a\n".repeat(100))).toBe(true)
    expect(area().readOnly).toBe(false)
  })

  it("has all of a long paste, and shows its beginning until it is cleared", () => {
    render(<Area />)
    fireEvent.change(area(), { target: { value: "start " } })
    area().setSelectionRange(6, 6)
    expect(paste("a\n".repeat(20_000))).toBe(false)
    expect(screen.getByRole("status").textContent).toBe("40006 true")
    expect(area().value.split("\n")).toHaveLength(5000)
    expect(area().value.startsWith("start a\n")).toBe(true)
    expect(area().readOnly).toBe(true)

    // What is shown isn't all, so nothing can be added to it.
    paste("b\n".repeat(20_000))
    expect(screen.getByRole("status").textContent).toBe("40006 true")

    fireEvent.click(screen.getByRole("button"))
    expect(area().value).toBe("")
    expect(area().readOnly).toBe(false)
  })

  it("does the same for what comes without a paste, such as text that is dropped", () => {
    render(<Area />)
    fireEvent.change(area(), { target: { value: "a\n".repeat(20_000) } })
    expect(screen.getByRole("status").textContent).toBe("40000 true")
    expect(area().value.split("\n")).toHaveLength(5000)
  })
})
