import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "password-generator",
  messages: {
    en: {
      title: "Password Generator",
      description:
        "Make a strong random password, or a passphrase that is easier to remember, in your browser.",
      privacy: {
        label: "Your password never leaves this device.",
        explanation:
          "Your browser makes the password on this device, from the system's own source of randomness. Trusty Toolkit never receives it and doesn't save it. What the page loads is the same for everyone, whatever you choose. It reaches your clipboard only when you copy it, and reloading or leaving this page forgets it.",
      },
      mode: {
        label: "What to make",
        password: { label: "Password", hint: "For a password manager to remember." },
        passphrase: { label: "Passphrase", hint: "English words, easier to remember and type." },
      },
      result: { password: "Your password", passphrase: "Your passphrase" },
      strength: {
        weak: "Weak: {bits} bits. Fine only where a few wrong guesses lock the account. Make it longer.",
        fair: "Fair: {bits} bits. Enough for guesses on a login page, but maybe not if the site's passwords leak.",
        strong:
          "Strong: {bits} bits. Out of reach for almost anybody, even if the site's passwords leak.",
        ample: "Very strong: {bits} bits. More than anybody can guess. A longer one adds nothing.",
      },
      loading: "The list of words is still loading.",
      missing: "The list of words didn't load. Check your connection and reload the page.",
      made: { password: "New password made.", passphrase: "New passphrase made." },
      copy: "Copy",
      renew: { password: "New password", passphrase: "New passphrase" },
      copied:
        "Copied. It stays on the clipboard until you copy something else, and some devices keep a history of that.",
      blocked: "The browser didn't allow copying. It is selected now, so copy it yourself.",
      length: {
        label: "Length",
        hint: "{min} to {max} characters.",
        error: "Type a whole number from {min} to {max}.",
      },
      count: {
        label: "Words",
        hint: "{min} to {max} words. Six are strong.",
        error: "Type a whole number from {min} to {max}.",
      },
      kinds: {
        label: "Characters",
        lowercase: "Lowercase letters",
        uppercase: "Uppercase letters",
        digits: "Digits",
        symbols: "Symbols, such as ! # $ %",
        none: "Choose at least one kind.",
      },
      distinct: "Leave out look-alikes: I, l, 1, O and 0",
      separator: {
        label: "Between the words",
        hyphen: "Hyphen (-)",
        period: "Period (.)",
        space: "Space",
      },
      capitals: "Start each word with a capital",
      digit: "End one word with a digit",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
