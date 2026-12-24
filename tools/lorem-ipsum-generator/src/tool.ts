import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "lorem-ipsum-generator",
  messages: {
    en: {
      title: "Lorem Ipsum Generator",
      description:
        "Get placeholder text for a layout, by paragraphs, sentences, words or bytes, plain or as HTML.",
      privacy: {
        label: "Everything happens on this device.",
        explanation:
          "Your browser makes the text on this device. Trusty Toolkit never learns what you choose here.",
      },
      count: {
        label: "How much",
        error: "Enter a whole number from {min} to {max}.",
      },
      unit: {
        label: "Of what",
        paragraphs: "Paragraphs",
        sentences: "Sentences",
        words: "Words",
        bytes: "Bytes",
      },
      classic: "Start with “Lorem ipsum dolor sit amet”",
      html: "Wrap paragraphs in <p>",
      result: "Placeholder text",
      size: "Words: {words}. Characters: {characters}.",
      tags: "The tags come on top.",
      same: "The same choices always give the same text.",
      copy: "Copy",
      copied: "Copied.",
      blocked: "The browser didn't allow copying. Select the text and copy it yourself.",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
