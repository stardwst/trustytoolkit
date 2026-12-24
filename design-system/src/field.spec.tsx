import { render, screen } from "@testing-library/react"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { Field, Input, Textarea } from "./field.tsx"

const width = (invalid = false) => (
  <Field label="Width" hint="In pixels" error="Enter a number" invalid={invalid}>
    <Input />
  </Field>
)

describe("Field", () => {
  it("names its input and describes it with the hint", () => {
    render(width())
    const input = screen.getByRole("textbox", { name: "Width" })
    expect(input.getAttribute("aria-describedby")).toContain(screen.getByText("In pixels").id)
  })

  context("when the value is valid", () => {
    it("keeps its error to itself", () => {
      render(width())
      expect(screen.queryByText("Enter a number")).toBeNull()
    })
  })

  context("when the value is invalid", () => {
    it("shows the error and marks the input", async () => {
      render(width(true))
      expect(await screen.findByText("Enter a number")).toBeTruthy()
      expect(screen.getByRole("textbox").getAttribute("aria-invalid")).toBe("true")
    })
  })

  context("when a tool reads a long text itself", () => {
    it("names the text area and hands it over", () => {
      const area: { current: HTMLTextAreaElement | null } = { current: null }
      render(
        <Field label="Your text">
          <Textarea ref={area} defaultValue="Hello" />
        </Field>,
      )
      expect(screen.getByRole("textbox", { name: "Your text" })).toBe(area.current)
      expect(area.current?.value).toBe("Hello")
    })
  })
})
