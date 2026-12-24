import { pageMessages } from "@trustytoolkit/pdf/pages/messages"
import { defineTool } from "@trustytoolkit/utils/tool"

const { en } = pageMessages

const tool = defineTool({
  slug: "reorder-pdf-pages",
  messages: {
    en: {
      ...en,
      title: "Reorder PDF Pages",
      description: "Rearrange the pages of a PDF by dragging them, and save it that way.",
      activeDescription: "Drag pages to a new place, or choose them and use the buttons.",
      privacy: {
        label: "Your file stays on this device.",
        explanation:
          "Your browser shows the PDF and moves its pages on this device. Trusty Toolkit never receives the file. Closing or reloading this page clears it. Your original and any PDF you downloaded stay on your device.",
      },
      pages: {
        ...en.pages,
        field: "Pages to move",
        hint: "Type their numbers in the original, like 1-3, 7, or choose them below.",
        keys: "Drag a page to move it. If it is one of several chosen ones, all of them go along. The arrow keys lead from page to page, Space chooses one, and Shift with an arrow key moves it.",
      },
      move: {
        earlier: "Move earlier",
        later: "Move later",
        place: "New place",
        put: "Move there",
        outside: "Write a number from 1 to {count}.",
        reverse: "Reverse order",
        undo: "Undo",
        /** A page's name for screen readers, once it is in another place. */
        page: "Page {page}, now number {place}",
        /** Said to screen readers after each step. */
        done: {
          one: "Page {page} is now number {place} of {count}.",
          several: "{pages} pages are now numbers {from} to {to} of {count}.",
          /** There is no room to go on. */
          still: {
            one: "Page {page} stays number {place} of {count}.",
            several: "{pages} pages stay numbers {from} to {to} of {count}.",
          },
          /** Shown to everybody, as nothing else tells what happened. */
          returned: "Nothing was moved, as you let go outside of the pages.",
          reversed: "The order is reversed.",
          undone: "The last step is undone.",
        },
      },
      signature: "This PDF is signed. The digital signature won't be valid in the new PDF.",
      rights:
        "This PDF unlocks extra features in Adobe Reader, such as saving a filled-in form. The new PDF won't.",
      single: "This PDF has only one page, so there is nothing to move.",
      missing: "Move a page first.",
      ready: "The pages are in a new order.",
      make: "Save PDF",
      making: "Saving",
      done: "Your PDF is ready.",
      failed: "The PDF couldn't be saved. It may be too big for this device. Try again.",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
