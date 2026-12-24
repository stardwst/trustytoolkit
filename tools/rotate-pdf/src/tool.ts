import { pageMessages } from "@trustytoolkit/pdf/pages/messages"
import { defineTool } from "@trustytoolkit/utils/tool"

const { en } = pageMessages

const tool = defineTool({
  slug: "rotate-pdf",
  messages: {
    en: {
      ...en,
      title: "Rotate PDF",
      description: "Turn all pages of a PDF, or only some, and save it that way.",
      activeDescription: "Turn all pages, or choose the ones to turn.",
      privacy: {
        label: "Your file stays on this device.",
        explanation:
          "Your browser shows the PDF and turns its pages on this device. Trusty Toolkit never receives the file. Closing or reloading this page clears it. Your original and any PDF you downloaded stay on your device.",
      },
      pages: {
        ...en.pages,
        field: "Pages to turn",
        hint: "Leave this empty to turn all pages. Type some, like 1-3, 7, or choose them below.",
      },
      turn: {
        left: "Turn left",
        right: "Turn right",
        /** Added to a page's name for screen readers. */
        angles: { 90: "turned right", 180: "turned upside down", 270: "turned left" },
        page: "Page {page}, {angle}",
        /** Said to screen readers after each turn. */
        done: { left: "Turned left.", right: "Turned right." },
      },
      signature: "This PDF is signed. The digital signature won't be valid in the new PDF.",
      rights:
        "This PDF unlocks extra features in Adobe Reader, such as saving a filled-in form. The new PDF won't.",
      missing: "Turn the pages first.",
      turned: { one: "1 page is turned.", several: "{count} pages are turned." },
      make: "Save rotated PDF",
      making: "Saving",
      done: "Your PDF is ready.",
      failed: "The PDF couldn't be saved. It may be too big for this device. Try again.",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
