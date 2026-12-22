import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { FileUpload } from "./file-upload.tsx"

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
  })

  context("when a file is too big", () => {
    it("says which file was turned away", async () => {
      render(<FileUpload messages={messages} maxFileSize={1} />)
      await pick(cat)
      expect((await screen.findByRole("status")).textContent).toBe("cat.png can't be used")
    })
  })
})
