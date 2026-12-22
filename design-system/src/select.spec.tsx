import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { Select } from "./select.tsx"

const formats = [
  { label: "PNG", value: "png" },
  { label: "JPG", value: "jpg" },
]

const highlighted = async (name: string) => {
  const option = await screen.findByRole("option", { name })
  await waitFor(() => expect(option.hasAttribute("data-highlighted")).toBe(true))
}

describe("Select", () => {
  context("when a person picks an item with the keyboard", () => {
    it("reports the item's value", async () => {
      const picked = vi.fn<(value: string[]) => void>()
      render(<Select label="Format" items={formats} onValueChange={({ value }) => picked(value)} />)
      screen.getByRole("combobox", { name: "Format" }).focus()
      await userEvent.keyboard("{Enter}")
      // The menu drops a key that comes before it has highlighted its first item.
      await highlighted("PNG")
      await userEvent.keyboard("{End}")
      await highlighted("JPG")
      await userEvent.keyboard("{Enter}")
      expect(picked).toHaveBeenCalledWith(["jpg"])
    })
  })
})
