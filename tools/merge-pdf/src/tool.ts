import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "merge-pdf",
  messages: {
    en: {
      title: "Merge PDF",
      description:
        "Combine PDF files into one, for free. It happens in your browser, so your files never leave your device.",
      files: {
        label: "PDF files",
        prompt: "Drop PDF files here, or click to choose them",
        remove: "Remove",
        removeFile: "Remove {file}",
        rejected: "{file} can't be used.",
        exists: "{file} is already in the list.",
        order: {
          up: "Move {file} up",
          down: "Move {file} down",
          moved: "{file} is now number {position} of {count}.",
        },
      },
      problems: {
        format: "{file} isn't a PDF.",
        password: "{file} is protected with a password. Remove the protection first.",
        form: "{file} has a form that can't be merged. Print it to a new PDF first.",
        layers: "{file} has hidden layers, which merging would show. Print it to a new PDF first.",
        damaged: "{file} is damaged.",
        unread: "{file} can't be read. Try to add it again.",
      },
      merge: "Merge",
      few: "Add at least two files to merge them.",
      checking: "Checking your files…",
      signed: "A signed file is in the list. Its digital signature won't be valid after merging.",
      merging: "Merging",
      done: "Your PDF is ready.",
      download: "Download",
      failed: "The files couldn't be merged. They may be too big for this device. Try again.",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
