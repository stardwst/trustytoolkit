import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { FileUpload } from "./file-upload.tsx"
import { LocaleProvider } from "./locale.tsx"

const messages = {
  label: "Images",
  prompt: "Drop images here or click to choose",
  remove: "Remove",
  removeFile: "Remove {file}",
  rejected: "{file} can't be used",
}
const cat = new File(["meow"], "cat.png", { type: "image/png" })

const pick = (file: File) =>
  userEvent.upload(document.querySelector<HTMLInputElement>('input[type="file"]')!, file)

describe("FileUpload", () => {
  context("when a person picks a file", () => {
    it("lists the file", async () => {
      render(<FileUpload messages={messages} />)
      await pick(cat)
      expect(await screen.findByText("cat.png")).toBeTruthy()
    })
  })

  context("when a person removes a file", () => {
    it("takes the file off the list", async () => {
      render(<FileUpload messages={messages} />)
      await pick(cat)
      await userEvent.click(await screen.findByRole("button", { name: "Remove cat.png" }))
      expect(screen.queryByText("cat.png")).toBeNull()
    })

    it("moves the keyboard to the next file, or the one before", async () => {
      render(<FileUpload messages={messages} maxFiles={3} />)
      const files = ["a", "b", "c"].map((name) => new File([name], `${name}.png`))
      await userEvent.upload(document.querySelector<HTMLInputElement>('input[type="file"]')!, files)
      await userEvent.click(await screen.findByRole("button", { name: "Remove b.png" }))
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove c.png" }))
      await userEvent.click(screen.getByRole("button", { name: "Remove c.png" }))
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove a.png" }))
    })

    it("moves the keyboard to where files are picked after the last one", async () => {
      render(<FileUpload messages={messages} />)
      await pick(cat)
      await userEvent.click(await screen.findByRole("button", { name: "Remove cat.png" }))
      expect(document.activeElement).toBe(screen.getByRole("button", { name: messages.prompt }))
    })
  })

  context("when a file is too big", () => {
    it("says which file was turned away", async () => {
      render(<FileUpload messages={messages} maxFileSize={1} />)
      await pick(cat)
      expect((await screen.findByRole("status")).textContent).toBe("cat.png can't be used")
    })
  })

  context("when the page is in another language", () => {
    it("writes the file's size that language's way", async () => {
      render(
        <LocaleProvider locale="pl">
          <FileUpload messages={messages} />
        </LocaleProvider>,
      )
      await pick(new File(["x".repeat(1500)], "cat.png", { type: "image/png" }))
      expect(await screen.findByText(/1,5/)).toBeTruthy()
    })
  })
})
