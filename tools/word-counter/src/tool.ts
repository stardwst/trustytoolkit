import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "word-counter",
  messages: {
    en: {
      title: "Word Counter",
      description:
        "Count words, characters, sentences and paragraphs as you type, with the reading time.",
      privacy: {
        label: "Your text stays on this device.",
        explanation:
          "Your browser counts the text on this device. Trusty Toolkit never receives it and doesn't save it. Leaving or reloading this page clears it. The browser's spelling check and writing suggestions are off here, as some browsers send text away for them.",
      },
      text: "Your text",
      placeholder: "Type or paste your text here",
      clear: "Clear text",
      long: "This text is too long to change here, so you only see its beginning. All of it is counted. Clear it to use another one.",
      words: "Words",
      characters: "Characters",
      solid: "{count} without spaces",
      sentences: "Sentences",
      paragraphs: "Paragraphs",
      reading: "Reading time",
      speaking: "Speaking time",
      pace: "Reading at {reading} words a minute, speaking at {speaking}.",
      summary: "Words: {words}. Characters: {characters}.",
      counting: "Counting…",
      failed: "The tool couldn't be loaded. Check your connection and try again.",
      retry: "Try again",
      guessed:
        "Some of this text has no spaces between words, as in Chinese, Japanese or Thai. Your browser finds the words with a dictionary, so their number is an estimate.",
      unsupported:
        "This browser is too old to find words that have no spaces between them, so the number of words is too low. Update it, or use another one.",
      wrapped:
        "Some lines end in the middle of a sentence, as in text copied from a PDF. Each line counts as a paragraph and as at least one sentence.",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
