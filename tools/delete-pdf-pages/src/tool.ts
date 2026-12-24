import { pageMessages } from "@trustytoolkit/pdf/pages/messages"
import { defineTool } from "@trustytoolkit/utils/tool"

const { en } = pageMessages

const tool = defineTool({
  slug: "delete-pdf-pages",
  messages: {
    en: {
      ...en,
      title: "Delete PDF Pages",
      description: "Remove pages from a PDF and download the rest.",
      activeDescription: "Choose the pages to delete.",
      privacy: {
        label: "Your file stays on this device.",
        explanation:
          "Your browser shows the PDF and deletes its pages on this device. Trusty Toolkit never receives the file. Closing or reloading this page clears it. Your original and any PDF you downloaded stay on your device.",
      },
      pages: {
        ...en.pages,
        field: "Pages to delete",
        chosen: "{chosen} of {count} to delete",
      },
      attachments: "This PDF has other files attached to it. They stay in the new PDF.",
      signature: "This PDF is signed. The digital signature won't be valid in the new PDF.",
      rights:
        "This PDF unlocks extra features in Adobe Reader, such as saving a filled-in form. The new PDF won't.",
      single: "This PDF has only one page, so there is nothing to delete.",
      missing: "Choose at least one page to delete.",
      everything: "At least one page has to stay.",
      left: {
        one: "The new PDF will have 1 page.",
        several: "The new PDF will have {count} pages.",
      },
      make: "Delete pages",
      making: "Deleting pages",
      done: "Your PDF is ready.",
      unclear:
        "This PDF may still contain parts of the pages you deleted. The original doesn't show clearly what the other pages need, so don't rely on this file to keep them private.",
      failed: "The pages couldn't be deleted. The PDF may be too big for this device. Try again.",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
