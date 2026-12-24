const letter = /\p{L}/u
const leftward =
  /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Adlam}\p{Script=Mandaic}\p{Script=Samaritan}\p{Script=Hanifi_Rohingya}]/u

/**
 * Which way a text runs, by its first letter. `dir="auto"` does that too, but in Chromium it freezes a
 * text area for seconds when a person pastes a book without line breaks.
 */
export const directionOf = (text: string): "ltr" | "rtl" | undefined => {
  const [first] = letter.exec(text) ?? []
  if (first === undefined) return undefined
  return leftward.test(first) ? "rtl" : "ltr"
}
