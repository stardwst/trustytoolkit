import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { Button } from "./button.tsx"
import { Checkbox } from "./checkbox.tsx"
import { Field, Input } from "./field.tsx"
import { FileUpload } from "./file-upload.tsx"
import { Progress } from "./progress.tsx"
import { Select } from "./select.tsx"

const field = (invalid: boolean) => (
  <Field label="Width" error="Enter a number" invalid={invalid}>
    <Input />
  </Field>
)

const fileInput = () => document.querySelector<HTMLInputElement>('input[type="file"]')!

describe("Button", () => {
  it("doesn't submit a form unless asked to", () => {
    render(<Button>Convert</Button>)
    expect(screen.getByRole("button", { name: "Convert" }).getAttribute("type")).toBe("button")
  })

  it("lets a tool override its style", () => {
    render(<Button className="px-2">Convert</Button>)
    const { classList } = screen.getByRole("button")
    expect(classList.contains("px-2")).toBe(true)
    expect(classList.contains("px-4")).toBe(false)
  })

  it("can be a link", () => {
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

describe("Field", () => {
  it("names and describes its input", () => {
    render(
      <Field label="Width" hint="In pixels">
        <Input />
      </Field>,
    )
    const input = screen.getByRole("textbox", { name: "Width" })
    const hint = screen.getByText("In pixels")
    expect(input.getAttribute("aria-describedby")).toContain(hint.id)
  })

  it("shows its error only while invalid", async () => {
    const { rerender } = render(field(false))
    expect(screen.queryByText("Enter a number")).toBeNull()
    rerender(field(true))
    expect(await screen.findByText("Enter a number")).toBeTruthy()
    expect(screen.getByRole("textbox").getAttribute("aria-invalid")).toBe("true")
  })
})

describe("Checkbox", () => {
  it("is toggled by its label", async () => {
    render(<Checkbox>Keep metadata</Checkbox>)
    await userEvent.click(screen.getByText("Keep metadata"))
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "Keep metadata" }).checked).toBe(
      true,
    )
  })
})

describe("Select", () => {
  it("reports the item picked with the keyboard", async () => {
    const onValueChange = vi.fn<(value: string[]) => void>()
    render(
      <Select
        label="Format"
        items={[
          { label: "PNG", value: "png" },
          { label: "JPG", value: "jpg" },
        ]}
        onValueChange={(details) => onValueChange(details.value)}
      />,
    )
    screen.getByRole("combobox", { name: "Format" }).focus()
    await userEvent.keyboard("{Enter}")
    await screen.findByRole("option", { name: "JPG" })
    await userEvent.keyboard("{End}{Enter}")
    expect(onValueChange).toHaveBeenCalledWith(["jpg"])
  })
})

describe("Progress", () => {
  it("announces its value", () => {
    render(<Progress label="Compressing" value={42} />)
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("42")
  })
})

describe("FileUpload", () => {
  const messages = {
    label: "Images",
    prompt: "Drop images here or click to choose",
    remove: "Remove",
    removeFile: "Remove {file}",
    rejected: "{file} can't be used",
  }
  it("lists a picked file and lets it be removed", async () => {
    render(<FileUpload messages={messages} />)
    await userEvent.upload(fileInput(), new File(["x"], "cat.png", { type: "image/png" }))
    expect(await screen.findByText("cat.png")).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Remove cat.png" }))
    expect(screen.queryByText("cat.png")).toBeNull()
  })

  it("says which file was turned away", async () => {
    render(<FileUpload messages={messages} maxFileSize={1} />)
    await userEvent.upload(fileInput(), new File(["too big"], "dog.png", { type: "image/png" }))
    expect((await screen.findByRole("status")).textContent).toBe("dog.png can't be used")
  })
})
