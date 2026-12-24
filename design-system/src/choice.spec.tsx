import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, context, describe, expect, it, vi } from "@trustytoolkit/utils/test"
import { renderToString } from "react-dom/server"

import { Choice } from "./choice.tsx"
import * as typed from "./typed.ts"

const strengths = [
  { value: "light", label: "Light", hint: "Looks the same" },
  { value: "strong", label: "Strong", hint: "Smallest file" },
  { value: "custom", label: "Custom", disabled: true },
]

const radio = (name: string) => screen.getByRole<HTMLInputElement>("radio", { name })

/** The page as the server sends it, where the browser has chosen "Strong" before React runs. */
const startLate = ({ returned }: { returned: boolean }) => {
  vi.spyOn(typed, "isReturn").mockReturnValue(returned)
  const picked = vi.fn<(value: string | null) => void>()
  const choice = (
    <Choice
      label="Strength"
      items={strengths}
      value="light"
      onValueChange={({ value }) => picked(value)}
    />
  )
  const container = document.createElement("div")
  document.body.append(container)
  container.innerHTML = renderToString(choice)
  radio("Strong").checked = true
  render(choice, { container, hydrate: true })
  return picked
}

afterEach(() => vi.restoreAllMocks())

const start = () => {
  const picked = vi.fn<(value: string | null) => void>()
  render(
    <Choice
      label="Strength"
      items={strengths}
      defaultValue="light"
      onValueChange={({ value }) => picked(value)}
    />,
  )
  return picked
}

describe("Choice", () => {
  it("names the group, and explains each option to a screen reader", () => {
    start()
    expect(screen.getByRole("radiogroup", { name: "Strength" })).toBeTruthy()
    expect(radio("Light").checked).toBe(true)
    const hint = radio("Strong").getAttribute("aria-describedby") ?? ""
    expect(document.querySelector(`[id="${hint}"]`)?.textContent).toBe("Smallest file")
  })

  context("when a person clicks an option's explanation", () => {
    it("chooses that option", async () => {
      const picked = start()
      await userEvent.click(screen.getByText("Smallest file"))
      expect(picked).toHaveBeenCalledWith("strong")
      expect(radio("Strong").checked).toBe(true)
      expect(radio("Light").checked).toBe(false)
    })
  })

  context("when the browser has chosen another option before React runs", () => {
    it("takes that one", () => {
      expect(startLate({ returned: false })).toHaveBeenCalledWith("strong")
    })

    it("sets it back for somebody who comes back to the page", () => {
      expect(startLate({ returned: true })).not.toHaveBeenCalled()
      expect(radio("Light").checked).toBe(true)
    })
  })

  context("when an option is disabled", () => {
    it("can't be chosen", async () => {
      const picked = start()
      await userEvent.click(screen.getByText("Custom"))
      expect(picked).not.toHaveBeenCalled()
    })
  })
})
