/** Characters that look like one of JSON's own, and which one that is. Keyboards for Chinese give many. */
export const lookalikes: Readonly<Record<string, string>> = {
  "\uFF0C": ",",
  "\uFE50": ",",
  "\u3001": ",",
  "\u060C": ",",
  "\uFF1A": ":",
  "\uFE55": ":",
  "\u2236": ":",
  "\u2212": "-",
  "\u2010": "-",
  "\u2011": "-",
  "\u2013": "-",
  "\u2014": "-",
  "\uFF0D": "-",
  "\uFF5B": "{",
  "\uFF5D": "}",
  "\uFF3B": "[",
  "\uFF3D": "]",
  "\u3010": "[",
  "\u3011": "]",
}

/** What can't be seen, or not told from a normal space. */
export const invisible = /[\s\p{Cf}\p{Cc}]/u

/** As people can look it up, such as `U+200B`. */
export const codeOf = (character: string): string =>
  `U+${(character.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`
