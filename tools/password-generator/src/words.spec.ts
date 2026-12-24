import { afterEach, context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import list from "../words/eff_large_wordlist.txt?raw"
import { loadWords } from "./words.ts"

const answer = (body: string, status = 200) =>
  vi.stubGlobal("fetch", async () => new Response(body, { status }))

afterEach(() => vi.unstubAllGlobals())

describe("loadWords", () => {
  it("has the whole list", async () => {
    answer(list)
    expect(await loadWords()).toHaveLength(7776)
  })

  context("when something else comes", () => {
    it.each([
      ["a page to sign in", "<html>\n<p>Sign in to the network</p>\n</html>", 200],
      ["half of the list", list.slice(0, list.length / 2), 200],
      ["an error", list, 503],
    ])("fails for %s", async (_, body, status) => {
      answer(body, status)
      await expect(loadWords()).rejects.toThrow("The word list couldn't be loaded.")
    })
  })
})
