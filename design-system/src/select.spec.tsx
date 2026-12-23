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
  // It shows that before it has the keyboard, and until then a key goes to the button.
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("listbox")))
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

    it("lets them go on from the button at once", async () => {
      render(
        <>
          <Select label="Format" items={formats} />
          <input aria-label="Name" />
        </>,
      )
      screen.getByRole("combobox", { name: "Format" }).focus()
      await userEvent.keyboard("{Enter}")
      await highlighted("PNG")
      // No frame comes until the person is in the next field, as on a slow device.
      const frames: FrameRequestCallback[] = []
      vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame))
      await userEvent.keyboard("{Enter}")
      expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Format" }))
      const name = screen.getByRole("textbox", { name: "Name" })
      name.focus()
      while (frames.length > 0) frames.shift()?.(0)
      expect(document.activeElement).toBe(name)
      vi.unstubAllGlobals()
    })
  })
})
