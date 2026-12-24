import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "json-formatter",
  messages: {
    en: {
      title: "JSON Formatter",
      description:
        "Beautify, minify and validate JSON in your browser, and see exactly where it is broken.",
      privacy: {
        label: "Your JSON stays on this device.",
        explanation:
          "Your browser does all the work on this device. Trusty Toolkit never receives your JSON and doesn't save it. Closing or reloading this page clears it.",
      },
      text: "Your JSON",
      placeholder: '{"name": "value"}',
      pasted: "Pasted text.json",
      files: {
        label: "JSON file",
        choose: "Choose JSON file",
        add: "Choose another file",
        prompt: "or drop it here",
        remove: "Remove",
        removeFile: "Remove {file}",
        rejected: "{file} can't be used.",
        large: "{file} is too large. Files can have up to {limit}.",
        many: "Only one file fits here. Choose one.",
      },
      unreadable:
        "This file isn't text in UTF-8, which JSON has to be. Open it in an editor and save it as UTF-8.",
      style: { label: "Layout", format: "Format", minify: "Minify" },
      indent: { label: "Indent", two: "2 spaces", four: "4 spaces", tab: "Tab" },
      valid: "This is valid JSON. It had {before}, and now has {after}.",
      at: "Line {line}, column {column}: {problem}",
      mistakes: {
        value: "A value is missing here.",
        name: "A name in double quotes has to be here.",
        colon: "There has to be a colon between a name and its value.",
        comma: "A comma or a closing bracket is missing before this.",
        trailing: "This comma has nothing after it. Remove it.",
        quotes: 'JSON takes only straight double quotes ("). Replace this one.',
        comment: "JSON can't have comments. Remove this one.",
        invisible:
          "There is an invisible character here that JSON doesn't allow, such as a space from a web page. Replace it with a normal space.",
        word: "JSON doesn't know this word. Text needs double quotes, and only true, false and null go without.",
        number:
          "JSON doesn't write numbers like this. It takes 0.5, -12 or 1e6, without a plus or zeros in front.",
        open: 'This text isn\'t closed with a double quote on the same line. A line break in a text is written as "\\n".',
        control:
          'There is a tab or another control character in this text. A tab is written as "\\t".',
        escape:
          'A backslash can\'t stand before this. Write a single backslash as two, as in "C:\\\\dir".',
        unclosed: "This bracket is never closed.",
        extra:
          "The JSON ends before this, and only one value is allowed. Put several in square brackets, with commas between them.",
        huge: "The result would be too large for a browser. Try Minify.",
      },
      go: "Go to the error",
      working: "Working on it…",
      failed: "The tool couldn't do this. Check your connection and free some memory.",
      retry: "Try again",
      result: "Result",
      empty: "The result appears here as you type.",
      none: "There is no result until the error is fixed.",
      beginning: "Only the beginning is shown here. Copy and Download give all of it.",
      copy: "Copy",
      copied: "Copied.",
      blocked: "The browser didn't allow copying. Download it instead.",
      download: "Download",
      clear: "Clear",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
