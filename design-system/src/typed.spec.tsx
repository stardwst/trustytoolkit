import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { useTyped } from "./typed.ts"

class Navigation {
  type = "navigate"
}

const start = (type: string) => {
  vi.stubGlobal("PerformanceNavigationTiming", Navigation)
  const entry = Object.assign(new Navigation(), { type }) as unknown as PerformanceEntry
  vi.spyOn(performance, "getEntriesByType").mockReturnValue([entry])
}

const Area = () => {
  const { area, text, setText } = useTyped()
  return (
    <>
      <textarea ref={area} defaultValue="early" onChange={({ target }) => setText(target.value)} />
      <output>{text}</output>
    </>
  )
}

const area = () => screen.getByRole<HTMLTextAreaElement>("textbox")

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("useTyped", () => {
  it("has what was typed before it ran, and follows", () => {
    start("navigate")
    render(<Area />)
    expect(screen.getByRole("status").textContent).toBe("early")
    fireEvent.change(area(), { target: { value: "later" } })
    expect(screen.getByRole("status").textContent).toBe("later")
  })

  context("when somebody comes back to the page", () => {
    it("is empty, if the browser filled the text in again", () => {
      start("back_forward")
      render(<Area />)
      expect(area().value).toBe("")
      expect(screen.getByRole("status").textContent).toBe("")
    })

    it("is empty, if the browser kept the whole page", () => {
      start("navigate")
      render(<Area />)
      const event = Object.assign(new Event("pageshow"), { persisted: true })
      act(() => void dispatchEvent(event))
      expect(area().value).toBe("")
      expect(screen.getByRole("status").textContent).toBe("")
    })
  })
})
