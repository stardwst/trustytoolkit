import url from "../words/eff_large_wordlist.txt?url&no-inline"

/** Five dice have as many results. */
const size = 6 ** 5

/** Enough for the list on a very slow connection. */
const patience = 60_000

/** The words behind the dice rolls that each line of the list starts with. */
export const wordsIn = (list: string): string[] =>
  list
    .trim()
    .split("\n")
    .map((line) => line.replace(/^\d+\s+/, "").trim())

/**
 * Loads the list. Call it when the page opens, and never when somebody picks a passphrase: the
 * request would tell the server so.
 *
 * It fails if the answer is something else, such as the page on which a hotel's network asks people
 * to sign in, or takes too long.
 */
export const loadWords = async (): Promise<string[]> => {
  const response = await fetch(url, { signal: AbortSignal.timeout(patience) })
  const words = response.ok ? wordsIn(await response.text()) : []
  if (words.length !== size) throw new Error("The word list couldn't be loaded.")
  return words
}
