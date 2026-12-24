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
          "Your browser does all the work on this device. Trusty Toolkit never receives your JSON and doesn't save it. Closing, reloading or leaving this page clears it.",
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
      unreadable: {
        wide: "This file looks like UTF-16 or UTF-32, and JSON has to be UTF-8. Open it in an editor and save it as UTF-8.",
        other:
          "This file isn't text in UTF-8, which JSON has to be. Open it in an editor and save it as UTF-8.",
      },
      style: { label: "Layout", format: "Format", minify: "Minify" },
      indent: { label: "Indent", two: "2 spaces", four: "4 spaces", tab: "Tab" },
      valid: "This is valid JSON. It had {before}, and now has {after}.",
      marked: "It began with an invisible mark (U+FEFF, byte order mark), which is left out.",
      repeated:
        "This name is in the same object already. JSON allows that and both stay, but most programs take only the last one.",
      huge: "This is valid JSON, but the result would have more than {limit} characters, which is too much for a browser. With very deep nesting that happens early, from about 8,000 levels. Try Minify.",
      at: "Line {line}, column {column}: {problem}",
      mistakes: {
        value: "A value is missing here.",
        start: "No value in JSON starts like this. Text needs double quotes.",
        name: "A name in double quotes has to be here.",
        bare: "This name needs double quotes. JavaScript and JSON5 go without them, but JSON doesn't.",
        colon: "There has to be a colon between a name and its value.",
        comma: "A comma or a closing bracket is missing before this.",
        trailing:
          "This comma has nothing after it. Remove it. Only JSON5 and some settings files allow it.",
        quotes: 'JSON takes only straight double quotes ("). Replace this one.',
        escaped:
          "This quote has a backslash before it, as in a text inside of another program. Remove the backslashes before the quotes.",
        lookalike: "This character ({character}) only looks like a {sign}. Type a normal one.",
        comment:
          "JSON can't have comments. Remove this one. Only JSON5 and some settings files allow them.",
        invisible:
          "There is an invisible character here ({character}) that JSON doesn't allow. Remove it, or replace it with a normal space.",
        word: "JSON doesn't know this word. Text needs double quotes, and only true, false and null go without.",
        other: "This doesn't look like JSON, which mostly starts with { or [.",
        markup: "This looks like a web page or XML, and not like JSON.",
        number:
          "JSON doesn't write numbers like this. It takes 0.5, -12 or 1e6, without a plus or zeros in front.",
        thousands: "A number can't have a comma inside. Write 1000, and not 1,000.",
        open: 'This text isn\'t closed with a double quote on the same line. A line break in a text is written as "\\n".',
        control:
          'There is a tab or another control character in this text. A tab is written as "\\t".',
        escape:
          'JSON doesn\'t know what this backslash and the character after it mean. Write a single backslash as two, as in "C:\\\\dir".',
        unclosed: "This bracket is never closed.",
        extra:
          "The JSON ends before this, and only one value is allowed. Put several in square brackets, with commas between them.",
      },
      signs: {
        ",": "comma",
        ":": "colon",
        "-": "minus",
        "{": "curly bracket",
        "}": "curly bracket",
        "[": "square bracket",
        "]": "square bracket",
      } as Record<string, string>,
      characters: {
        "U+0000": "null character",
        "U+000B": "vertical tab",
        "U+000C": "form feed",
        "U+00A0": "no-break space",
        "U+00AD": "soft hyphen",
        "U+2002": "en space",
        "U+2003": "em space",
        "U+2009": "thin space",
        "U+200B": "zero-width space",
        "U+200C": "zero-width non-joiner",
        "U+200D": "zero-width joiner",
        "U+200E": "left-to-right mark",
        "U+200F": "right-to-left mark",
        "U+2028": "line separator",
        "U+2029": "paragraph separator",
        "U+202F": "narrow no-break space",
        "U+2060": "word joiner",
        "U+3000": "ideographic space",
        "U+FEFF": "byte order mark",
      } as Record<string, string>,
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
