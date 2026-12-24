import url from "../words/eff_large_wordlist.txt?url&no-inline"

/** The words behind the dice rolls that each line of the list starts with. */
export const wordsIn = (list: string): string[] =>
  list
    .trim()
    .split("\n")
    .map((line) => line.replace(/^\d+\s+/, "").trim())

/**
 * Loads the list. Call it when the page opens, and never when somebody picks a passphrase: the
 * request would tell the server so.
 */
export const loadWords = async (): Promise<string[]> => {
  const response = await fetch(url)
  if (!response.ok) throw new Error("The word list couldn't be loaded.")
  return wordsIn(await response.text())
}
