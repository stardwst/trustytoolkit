import { render, screen } from "@testing-library/react"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { Button } from "./button.tsx"

describe("Button", () => {
  it("doesn't submit a form by default", () => {
    render(<Button>Convert</Button>)
    expect(screen.getByRole("button", { name: "Convert" }).getAttribute("type")).toBe("button")
  })

  context("when it holds only an icon", () => {
    it("is a square that a finger can hit", () => {
      render(<Button size="icon" aria-label="Remove" />)
      const { classList } = screen.getByRole("button", { name: "Remove" })
      expect(["w-control", "min-h-control"].every((name) => classList.contains(name))).toBe(true)
    })
  })

  context("when it is given a class", () => {
    it("lets the class win over its own style", () => {
      render(<Button className="px-2">Convert</Button>)
      const { classList } = screen.getByRole("button")
      expect(classList.contains("px-2")).toBe(true)
      expect(classList.contains("px-5")).toBe(false)
    })
  })

  context("when it renders as a link", () => {
    it("is a link and not a button", () => {
      render(
        <Button asChild>
          <a href="/merge-pdf">Merge PDF</a>
        </Button>,
      )
      const link = screen.getByRole("link", { name: "Merge PDF" })
      expect(link.getAttribute("href")).toBe("/merge-pdf")
      expect(link.hasAttribute("type")).toBe(false)
    })
  })
})
