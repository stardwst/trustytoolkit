import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "case-converter",
  messages: {
    en: {
      title: "Case Converter",
      description:
        "Change text to uppercase, lowercase, title case or sentence case, by the rules of its language.",
      privacy: {
        label: "Your text stays on this device.",
        explanation:
          "Your browser does all the work on this device. Trusty Toolkit never receives your text and doesn't save it. Leaving or reloading this page clears it. The browser's spelling check and writing suggestions are off here, as some browsers send text away for them.",
      },
      text: "Your text",
      placeholder: "Type or paste your text",
      to: {
        label: "Change to",
        upper: "UPPERCASE",
        lower: "lowercase",
        sentence: "Sentence case",
        title: "Title Case",
        each: "Capitalize Each Word",
        alternating: "aLtErNaTiNg cAsE",
        camel: "camelCase",
        snake: "snake_case",
        kebab: "kebab-case",
      },
      language: {
        label: "Language of the text",
        other: "Any other language",
        az: "Azerbaijani",
        nl: "Dutch",
        lt: "Lithuanian",
        tr: "Turkish",
      },
      advice: {
        turkish:
          "This text has letters of Turkish or Azerbaijani, where i and ı are two letters. If it is one of them, choose it above.",
        sharp: "ß has become SS, as is usual. German also allows the capital ẞ.",
        georgian:
          "Georgian letters stay as they are, as people hardly write Georgian in capitals and many fonts lack them.",
        unknown: "This text has letters that are newer than your browser. Those stay as they are.",
        short:
          "These short words stay small, but not at the start or end of a line: {words}. The list is for English. For other languages, choose Capitalize Each Word.",
        foreign:
          "Every word gets a capital, as the list of short words that stay small in titles is for English only.",
        names:
          "Names of people and places lose their capitals here, as only a reader can tell them from other words. Check them.",
      },
      guessed:
        "Left as typed, as it looks like a link or the name of a file: {names}. If it isn't one, put a space after the period.",
      working: "Working on it…",
      failed: "The tool couldn't do this. Check your connection and free some memory.",
      retry: "Try again",
      result: "Result",
      empty: "The result appears here as you type.",
      copy: "Copy",
      copied: "Copied.",
      blocked: "The browser didn't allow copying. Select the result and copy it yourself.",
      clear: "Clear text",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
