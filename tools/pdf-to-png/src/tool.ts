import { imageMessages } from "@trustytoolkit/pdf/images/messages"
import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "pdf-to-png",
  messages: {
    en: {
      ...imageMessages.en,
      title: "PDF to PNG",
      description: "Turn every page of a PDF into a sharp PNG image, with or without a background.",
      activeDescription: "Pick a size and a background, then save all pages or only some.",
      quality: {
        label: "Image size",
        normal: { label: "Normal", hint: "150 DPI, for screens" },
        high: { label: "Large", hint: "300 DPI, for printing" },
      },
      background: {
        label: "Background",
        white: { label: "White", hint: "As on paper" },
        transparent: { label: "Transparent", hint: "Only what the page draws" },
      },
      advice:
        "PNG files of scans and photos are very large. For those, PDF to JPG is a better choice.",
      failed:
        "The PDF couldn't be converted. Check your connection and try again. If the file is very big, normal size may work.",
      convert: "Convert to PNG",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
