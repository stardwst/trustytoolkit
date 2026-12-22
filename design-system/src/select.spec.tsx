import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { Select } from "./select.tsx"

const formats = [
  { label: "PNG", value: "png" },
  { label: "JPG", value: "jpg" },
]

describe("Select", () => {
  context("when a person picks an item with the keyboard", () => {
    it("reports the item's value", async () => {
      const picked = vi.fn<(value: string[]) => void>()
      render(<Select label="Format" items={formats} onValueChange={({ value }) => picked(value)} />)
      screen.getByRole("combobox", { name: "Format" }).focus()
      await userEvent.keyboard("{Enter}")
      const jpg = await screen.findByRole("option", { name: "JPG" })
      await userEvent.keyboard("{End}")
      await waitFor(() => expect(jpg.hasAttribute("data-highlighted")).toBe(true))
      await userEvent.keyboard("{Enter}")
      expect(picked).toHaveBeenCalledWith(["jpg"])
    })
  })
})
