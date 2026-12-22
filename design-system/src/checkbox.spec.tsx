import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { Checkbox } from "./checkbox.tsx"

const checkbox = () => screen.getByRole<HTMLInputElement>("checkbox", { name: "Keep metadata" })

describe("Checkbox", () => {
  context("when a person clicks its label", () => {
    it("is checked", async () => {
      render(<Checkbox>Keep metadata</Checkbox>)
      await userEvent.click(screen.getByText("Keep metadata"))
      expect(checkbox().checked).toBe(true)
    })
  })

  context("when only some of what it stands for is chosen", () => {
    it("shows a dash instead of the full box", async () => {
      const { container } = render(<Checkbox checked="indeterminate">Keep metadata</Checkbox>)
      const shown = [...container.querySelectorAll<HTMLElement>('[data-part="indicator"]')].filter(
        (mark) => !mark.hidden,
      )
      expect(shown.map((mark) => mark.querySelector(".lucide-minus") !== null)).toEqual([true])
      await waitFor(() => expect(checkbox().indeterminate).toBe(true))
    })
  })

  context("when it is disabled", () => {
    it("stays as it is", async () => {
      render(<Checkbox disabled>Keep metadata</Checkbox>)
      await userEvent.click(screen.getByText("Keep metadata"))
      expect(checkbox().checked).toBe(false)
    })
  })
})
