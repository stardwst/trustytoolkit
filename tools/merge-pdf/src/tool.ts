import { defineTool } from "@trustytoolkit/utils/tool"

import wordmark from "./wordmark.svg?url"

const tool = defineTool({
  slug: "merge-pdf",
  messages: {
    en: {
      title: "Merge PDF",
      wordmark,
      description: "Combine two or more PDFs into one file.",
      activeDescription: "Arrange the files in the order you want them to appear.",
      privacy: {
        label: "Your files stay on this device.",
        explanation:
          "Your browser checks and merges the PDFs on this device. Trusty Toolkit never receives the files. Closing or reloading this page clears the list. Your originals and any PDFs you downloaded stay on your device.",
      },
      files: {
        label: "PDF files",
        choose: "Choose PDF files",
        prompt: "or drop PDFs here",
        add: "Add another PDF",
        single: "1 file",
        multiple: "{count} files",
        remove: "Remove",
        removeFile: "Remove {file}",
        rejected: "{file} can't be used.",
        exists:
          "The list already has a file with the same name and size as {file}. To add both, rename one.",
        order: {
          up: "Move {file} up",
          down: "Move {file} down",
          moved: "{file} is now number {position} of {count}.",
        },
      },
      problems: {
        format: "{file} isn't a PDF.",
        password: "{file} is protected with a password. Remove the protection first.",
        form: "{file} is a form that only Adobe Reader can show. Print it to a new PDF there first.",
        layers: "{file} has hidden layers, which merging would show. Print it to a new PDF first.",
        portfolio: "{file} is a collection of other files. Take them out and add them one by one.",
        damaged: "{file} is damaged.",
        unread: "{file} can't be read. Try to add it again.",
      },
      merge: "Merge PDFs",
      few: "Add at least two files to merge them.",
      checking: "Checking your files…",
      unloaded: "The tool couldn't be loaded. Check your connection and try again.",
      retry: "Try again",
      losses: {
        signature:
          "A signed file is in the list. Its digital signature won't be valid after merging.",
        attachments:
          "A PDF in the list has other files attached to it. They won't be in the merged PDF.",
      },
      merging: "Merging",
      done: "Your PDF is ready.",
      download: "Download",
      failed: "The files couldn't be merged. They may be too big for this device. Try again.",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
