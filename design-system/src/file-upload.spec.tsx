import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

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
  context("when the picker has separate messages for adding files", () => {
    const picker = {
      ...messages,
      choose: "Choose images",
      add: "Add another image",
      summary: "{count} images",
    }

    it("keeps the existing files when a person picks more", async () => {
      render(<FileUpload messages={picker} maxFiles={3} />)
      expect(screen.getByRole("button", { name: `${picker.choose} ${picker.prompt}` })).toBeTruthy()
      expect(screen.getByText(picker.prompt)).toBeTruthy()
      await pick(cat)
      expect(await screen.findByRole("button", { name: picker.add })).toBeTruthy()
      expect(screen.queryByText(picker.prompt)).toBeNull()
      await pick(new File(["woof"], "dog.png", { type: "image/png" }))
      expect(await screen.findByText("dog.png")).toBeTruthy()
      expect(screen.getByText("cat.png")).toBeTruthy()
      expect(screen.getByText("2 images")).toBeTruthy()
    })

    it("returns focus to the initial picker when the final file is removed", async () => {
      render(<FileUpload messages={picker} />)
      await pick(cat)
      await userEvent.click(await screen.findByRole("button", { name: "Remove cat.png" }))
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: `${picker.choose} ${picker.prompt}` }),
      )
      expect(screen.queryByText("1 images")).toBeNull()
    })
  })

  context("when it is quiet, next to something that matters more", () => {
    it("still says what to do, and takes a file", async () => {
      render(<FileUpload messages={messages} isQuiet />)
      const picker = screen.getByRole("button", { name: messages.prompt })
      expect(picker.querySelector(".action-primary")).toBeNull()
      await pick(cat)
      expect(await screen.findByText("cat.png")).toBeTruthy()
    })
  })

  context("when a person picks a file", () => {
    it("lists the file", async () => {
      render(<FileUpload messages={messages} />)
      await pick(cat)
      expect(await screen.findByText("cat.png")).toBeTruthy()
    })

    it("writes its size the way the tools do, in the page's language", async () => {
      const { unmount } = render(<FileUpload messages={messages} />)
      await pick(cat)
      expect(await screen.findByText("4 bytes")).toBeTruthy()
      unmount()
      render(
        <LocaleProvider locale="pl">
          <FileUpload messages={messages} />
        </LocaleProvider>,
      )
      await pick(cat)
      expect(await screen.findByText("4 bajty")).toBeTruthy()
    })
  })

  context("when the tool looks inside of files itself", () => {
    it("shows what usually fits in the picker, and still takes anything", async () => {
      const accept = vi.fn<(details: { files: File[] }) => void>()
      render(<FileUpload messages={messages} offers=".jpg" onFileAccept={accept} />)
      const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
      expect(input.accept).toBe(".jpg")
      await userEvent.setup({ applyAccept: false }).upload(input, cat)
      expect(await screen.findByText("cat.png")).toBeTruthy()
      expect(accept).toHaveBeenCalledWith({ files: [cat] })
    })
  })

  context("when one file is taken, and a person picks its namesake", () => {
    it("takes it in place of the first, every time", async () => {
      const accept = vi.fn<(details: { files: File[] }) => void>()
      render(<FileUpload messages={messages} onFileAccept={accept} />)
      await pick(cat)
      await screen.findByText("cat.png")
      const namesakes = ["woem", "meow"].map(
        (content) => new File([content], "cat.png", { type: "image/png" }),
      )
      for (const namesake of namesakes) {
        // One after another, as a person does.
        // oxlint-disable-next-line no-await-in-loop
        await pick(namesake)
        // oxlint-disable-next-line no-await-in-loop
        await vi.waitFor(() => expect(accept.mock.lastCall?.[0].files).toEqual([namesake]))
        expect(accept.mock.lastCall?.[0].files[0]).toBe(namesake)
      }
      // It is turned away for a moment, until the list is drawn anew.
      await vi.waitFor(() => expect(screen.queryByText("cat.png can't be used")).toBeNull())
    })
  })

  context("when the page has more to say about a file", () => {
    it("says it in that file's row", async () => {
      render(
        <FileUpload messages={messages} detail={({ name }) => <a href="#done">Get {name}</a>} />,
      )
      await pick(cat)
      const row = (await screen.findByText("cat.png")).closest("li")
      expect(row?.contains(screen.getByRole("link", { name: "Get cat.png" }))).toBe(true)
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

  context("when the page takes a file off the list", () => {
    const files = ["a", "b"].map((name) => new File([name], `${name}.png`))
    const list = (acceptedFiles: File[]) => (
      <FileUpload messages={messages} maxFiles={3} acceptedFiles={acceptedFiles} />
    )

    it("moves the keyboard on if it was on that file", () => {
      const { rerender } = render(list(files))
      screen.getByRole("button", { name: "Remove b.png" }).focus()
      rerender(list(files.slice(0, 1)))
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove a.png" }))
      rerender(list([]))
      expect(document.activeElement).toBe(screen.getByRole("button", { name: messages.prompt }))
    })

    it("leaves the keyboard alone if it was elsewhere", () => {
      const { rerender } = render(list(files))
      rerender(list([]))
      expect(document.activeElement).toBe(document.body)
    })
  })

  context("when a file is too big", () => {
    it("says which file was turned away", async () => {
      render(<FileUpload messages={messages} maxFileSize={1} />)
      await pick(cat)
      expect((await screen.findByRole("status")).textContent).toBe("cat.png can't be used")
    })
  })

  context("when a file is turned away for a known reason", () => {
    it("gives the reason", async () => {
      const reasons = { FILE_TOO_LARGE: "{file} is too big" }
      render(<FileUpload messages={{ ...messages, reasons }} maxFileSize={1} />)
      await pick(cat)
      expect((await screen.findByRole("status")).textContent).toBe("cat.png is too big")
    })

    it("can lead to somewhere that takes the file", async () => {
      const reasons = {
        FILE_TOO_LARGE: ({ name }: File) => <a href="/shrink">Make {name} smaller</a>,
      }
      render(<FileUpload messages={{ ...messages, reasons }} maxFileSize={1} />)
      await pick(cat)
      expect(await screen.findByRole("link", { name: "Make cat.png smaller" })).toBeTruthy()
    })
  })

  context("when something is wrong with a file after all", () => {
    it("says what", () => {
      render(<FileUpload messages={messages} problems={["cat.png is damaged"]} />)
      expect(screen.getByRole("status").textContent).toBe("cat.png is damaged")
    })
  })

  context("when the tool has small pictures of the files", () => {
    it("shows each in its row, and the file icon until it is there", async () => {
      const dog = new File(["woof"], "dog.png", { type: "image/png" })
      const thumbnail = (file: File) => (file === cat ? "blob:cat" : undefined)
      render(
        <FileUpload
          messages={messages}
          maxFiles={2}
          acceptedFiles={[cat, dog]}
          thumbnail={thumbnail}
        />,
      )
      const rows = screen.getAllByRole("listitem")
      expect(rows[0]?.querySelector("img")?.getAttribute("src")).toBe("blob:cat")
      // The name is next to it, so a screen reader has nothing to gain from the picture.
      expect(rows[0]?.querySelector("img")?.alt).toBe("")
      expect(rows[1]?.querySelector("img")).toBeNull()
    })
  })

  context("when the files' order matters", () => {
    const order = {
      up: "Move {file} up",
      down: "Move {file} down",
      moved: "{file} is now number {position} of {count}",
    }
    const names = () => screen.getAllByText(/^[abc]\.png$/).map((name) => name.textContent)
    const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name })

    const start = async () => {
      render(<FileUpload messages={{ ...messages, order }} maxFiles={3} />)
      const files = ["a", "b", "c"].map((name) => new File([name], `${name}.png`))
      await userEvent.upload(document.querySelector<HTMLInputElement>('input[type="file"]')!, files)
      await screen.findByText("c.png")
    }

    it("moves a file up or down", async () => {
      await start()
      await userEvent.click(button("Move c.png up"))
      expect(names()).toEqual(["a.png", "c.png", "b.png"])
      await userEvent.click(button("Move a.png down"))
      expect(names()).toEqual(["c.png", "a.png", "b.png"])
    })

    it("says where the file is now", async () => {
      await start()
      await userEvent.click(button("Move a.png down"))
      expect(screen.getByText("a.png is now number 2 of 3")).toBeTruthy()
    })

    it("keeps the keyboard on the file, so that it can move on", async () => {
      await start()
      await userEvent.click(button("Move a.png down"))
      expect(document.activeElement).toBe(button("Move a.png down"))
      await userEvent.keyboard("{Enter}")
      expect(names()).toEqual(["b.png", "c.png", "a.png"])
      expect(document.activeElement).toBe(button("Move a.png up"))
    })

    it("offers no way past either end", async () => {
      await start()
      expect(button("Move a.png up").disabled).toBe(true)
      expect(button("Move c.png down").disabled).toBe(true)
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
