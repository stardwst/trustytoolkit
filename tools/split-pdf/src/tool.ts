import { pageMessages } from "@trustytoolkit/pdf/pages/messages"
import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "split-pdf",
  messages: {
    en: {
      ...pageMessages.en,
      title: "Split PDF",
      description: "Take pages out of a PDF, or split it into several files.",
      activeDescription: "Choose the pages you want and how to save them.",
      privacy: {
        label: "Your file stays on this device.",
        explanation:
          "Your browser shows and splits the PDF on this device. Trusty Toolkit never receives the file. Closing or reloading this page clears it. Your original and any files you downloaded stay on your device.",
      },
      mode: {
        label: "Save as",
        together: { label: "One PDF", hint: "All chosen pages in one file" },
        ranges: { label: "A PDF per range", hint: "1-3, 7 makes two files" },
        pages: { label: "A PDF per page", hint: "Choose none to get every page" },
      },
      attachments:
        "This PDF has other files attached to it. They won't be in the files you make here.",
      signature: "This PDF is signed. The digital signature won't be valid in the files you make.",
      rights:
        "This PDF unlocks extra features in Adobe Reader, such as saving a filled-in form. The files you make won't.",
      single: "This PDF has only one page, so there is nothing to split.",
      missing: "Choose at least one page.",
      one: "You will get one PDF.",
      several: "You will get {count} PDFs in a zip file.",
      make: "Split PDF",
      making: "Splitting",
      done: {
        one: "Your PDF is ready.",
        several: "Your {count} PDFs are ready, in one zip file.",
      },
      unclear: {
        one: "This PDF may still contain parts of the pages you left out. The original doesn't show clearly what each page needs, so don't rely on this file to keep them private.",
        several:
          "Some of these PDFs may still contain parts of pages that aren't in them. The original doesn't show clearly what each page needs, so don't rely on these files to keep them private.",
      },
      failed: "The PDF couldn't be split. It may be too big for this device. Try again.",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
