/** Whether a place is between two characters, and not inside of one. */
export const isGap = (text: string, at: number): boolean => {
  if (text[at - 1] === "\u200D") return false
  const after = text.slice(at, at + 2)
  return !(
    /^[\uDC00-\uDFFF]/.test(after) ||
    after.startsWith("\u200D") ||
    /^(?:\p{M}|\p{Emoji_Modifier})/u.test(after)
  )
}

const letters = new Intl.Segmenter(undefined, { granularity: "grapheme" })

/** No character is longer than this, not even a family of emoji. */
const widest = 64

/** The last place up to `at` that isn't inside of a character. */
export const gapBefore = (text: string, at: number): number => {
  if (at <= 0 || at >= text.length) return Math.min(Math.max(at, 0), text.length)
  const start = Math.max(0, at - widest)
  const around = letters.segment(text.slice(start, at + widest))
  return start + (around.containing(at - start)?.index ?? at - start)
}

/** The first place from `at` on that isn't inside of a character. */
export const gapAfter = (text: string, at: number): number => {
  const before = gapBefore(text, at)
  if (before === at || at >= text.length) return before
  const [letter] = letters.segment(text.slice(before, before + 2 * widest))
  return before + (letter?.segment.length ?? 0)
}

const isInWord = (text: string, at: number): boolean =>
  /[\p{L}\p{N}_]/u.test(text[at] ?? "") && /[\p{L}\p{N}_]/u.test(text[at - 1] ?? "")

/** The end of a word that isn't very long, or the same place again. */
const wordEnd = (text: string, at: number): number => {
  let end = at
  while (end - at < widest && isInWord(text, end)) end += 1
  return end
}

/**
 * Cuts a text where the last few characters say so. After a change, two texts are cut in the same
 * places again, so that equal parts can be found however long the texts are. `size` is the usual length,
 * a power of two.
 */
export const chunksOf = (text: string, size: number, keepsWords = false): string[] => {
  const chunks: string[] = []
  let start = 0
  let hash = 0
  for (let at = 1; at < text.length; at += 1) {
    // Each step moves the older characters up, until they are gone after eight of them.
    hash = ((hash << 4) + Math.imul(text.charCodeAt(at - 1), 0x9e3779b1)) >>> 0
    const length = at - start
    if (length < size / 4 || ((hash >>> 8) % size !== 0 && length < 8 * size)) continue
    const end = keepsWords ? wordEnd(text, at) : at
    if (!isGap(text, end)) continue
    chunks.push(text.slice(start, end))
    start = end
    at = Math.max(at, end)
  }
  if (start < text.length) chunks.push(text.slice(start))
  return chunks
}
