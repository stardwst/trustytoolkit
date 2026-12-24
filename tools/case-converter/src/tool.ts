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
        en: "English",
        az: "Azerbaijani",
        nl: "Dutch",
        lt: "Lithuanian",
        tr: "Turkish",
        other: "Any other language",
      },
      lines:
        "Lines typed with Caps Lock: {caps}. Lines typed as a headline: {headline}. Ordinary lines: {ordinary}.",
      advice: {
        turkish:
          "This text has letters of Turkish or Azerbaijani, where i and ı are two letters. If it is one of them, choose it above.",
        sharp: "ß has become SS, as is usual. German also allows the capital ẞ.",
        georgian:
          "Georgian letters stay as they are, as people hardly write Georgian in capitals and many fonts lack them.",
        unknown: "This text has letters that are newer than your browser. Those stay as they are.",
        short:
          "These short words stay small, but not at the start or end of a line: {words}. The list is for English. Check verbs such as Turn Up or Check In, where they need a capital. For other languages, choose Capitalize Each Word.",
        foreign:
          "Every word gets a capital, as the list of short words that stay small in titles is for English only.",
        me: "The word i becomes I, as in English. If i is a word of its own in your language, choose the language above.",
        caps: "In a line typed with Caps Lock, every word changes: USA becomes Usa, even alone on its line, and O'NEILL becomes O'neill. Links and e-mail addresses stay in capitals. Most Roman numerals stay, but VI, XI and XX only after an English word such as Chapter or Henry.",
        headline:
          "A line counts as a headline if its words have capitals, three at least. In headlines and lines typed with Caps Lock, names lose their capitals too, and so do the nouns of German, as only a reader can tell them apart. Check them.",
        ordinary:
          "An ordinary line keeps the capitals that it has. Only the starts of its sentences get one.",
        hesitant:
          "Some words after a period or at the start of a line stay small, as you typed them so and other sentences start with a capital. The period may belong to a short form, or a sentence may go on from the line before.",
      },
      guessed:
        "Left as typed, as it looks like a link or the name of a file: {names}. If it isn't one, put a space after the period.",
      long: "This text is too long to change here, so you only see its beginning. The tool uses all of it. Clear it to use another one.",
      beginning: "Only the beginning is shown here. Copy gives all of it.",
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
