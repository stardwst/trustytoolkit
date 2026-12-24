import { imageMessages } from "@trustytoolkit/pdf/images/messages"
import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "pdf-to-jpg",
  messages: {
    en: {
      ...imageMessages.en,
      title: "PDF to JPG",
      description: "Turn every page of a PDF into a JPG image.",
      activeDescription: "Pick a quality, then save all pages or only the ones you need.",
      quality: {
        label: "Image quality",
        normal: { label: "Normal", hint: "150 DPI, for screens" },
        high: { label: "High", hint: "300 DPI, for printing" },
      },
      convert: "Convert to JPG",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
