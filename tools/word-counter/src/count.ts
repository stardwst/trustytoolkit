import type { Segments } from "./segment.ts"

export type Counts = {
  words: number
  characters: number
  /** Characters without spaces and line breaks. */
  solid: number
  sentences: number
  paragraphs: number
  /** Some words aren't set apart by spaces, so they had to be guessed. */
  guessed: boolean
  /** Lines end in the middle of a sentence, as in text copied from a PDF. */
  wrapped: boolean
}

export const nothing: Counts = {
  words: 0,
  characters: 0,
  solid: 0,
  sentences: 0,
  paragraphs: 0,
  guessed: false,
  wrapped: false,
}

type Line = Pick<Counts, "words" | "characters" | "solid" | "sentences" | "guessed">

const breaks = /\r\n|[\n\r\u0085\u2028\u2029]/u

/** Spaces, dashes and the word mark of Ethiopic, also a dash typed as two hyphens. One joins a word. */
const between = /[\s\u200B\u1361\u2012-\u2015\u2E3A\u2E3B]+|--+/u

/** What makes a word: a letter or a digit. */
const meaning = /[\p{L}\p{N}]/u

/** Scripts that don't put spaces between words. Tibetan marks syllables, which stand in for words. */
const unspaced =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}]/u

const space = /^\s+$/u

/** Marks that only guide the layout, such as a soft hyphen, and that nobody sees. */
const invisible = /^(?:\p{Default_Ignorable_Code_Point}|(?!\s)\p{Cc})+$/u

/** How many lines have to go on in the next one before the page says so. One or two can be a style. */
const enough = 3
/** Shorter ones that go on are rather a list, or a poem. Chinese and Japanese letters are twice as wide. */
const wide = 40
const ideographic = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]$/u
const open = /[\p{L}\p{M}\p{N},;،؛、，]$/u
/** A small letter, or one of a script that has no capitals to start a sentence with. */
const continues = /^\s*[\p{Ll}\p{Lo}]/u

/**
 * The words in text without spaces. Where parts of it are written in a script that uses spaces,
 * those stay together: `Wi-Fi路由器` is `Wi-Fi` and the Chinese words after it.
 */
const wordsWithin = (text: string, segments: Segments): number => {
  const words = segments.words(text).filter((word) => meaning.test(word))
  return words.filter((word, index) => {
    const before = words[index - 1]
    return before === undefined || unspaced.test(word) || unspaced.test(before)
  }).length
}

/** Speech that ends here. German and Danish close it with marks that others open it with. */
const speech = /[.!?]["'”’“‘»«›‹)]+\s*$/u
/** French has a space before the mark, which then starts what the browser takes for the next sentence. */
const speechWithSpace = /[.!?]\s+$/u
const small = /^\p{Ll}/u
const closedSmall = /^[»›«‹]\s*\p{Ll}/u
/** Without capitals and spaces, only what follows at once can belong to the speech. */
const wideSpeech = /[.!?。！？｡]["'”’」』》〉]+$/u
const wideLetter = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u

/** Whether `sentence` belongs to the one before, as in `“Is it?” she asked.` */
const goesWith = (before: string, sentence: string): boolean =>
  (speech.test(before) && small.test(sentence)) ||
  (speechWithSpace.test(before) && closedSmall.test(sentence)) ||
  (wideSpeech.test(before) && wideLetter.test(sentence))

/** The number of an item in a list: `1. Buy milk`. */
const item = /^\s*(?:\d{1,3}|\p{L})\.\s*$/u

/** The sentences with something in them. */
const sentencesIn = (line: string, segments: Segments): number => {
  // Browsers end a sentence at three periods, and not at the one character for them.
  const all = segments.sentences(line.replaceAll("…", "..."))
  const sentences = all.filter((sentence) => meaning.test(sentence))
  return sentences.filter((sentence, index) => {
    const before = sentences[index - 1]
    if (before === undefined) return true
    return !goesWith(before, sentence) && !(index === 1 && item.test(before))
  }).length
}

const countLine = (line: string, segments: Segments): Line => {
  const characters = segments.characters(line).filter((character) => !invisible.test(character))
  const chunks = line.split(between).filter((chunk) => meaning.test(chunk))
  const guessed = unspaced.test(line)
  return {
    characters: characters.length,
    solid: characters.filter((character) => !space.test(character)).length,
    words: guessed
      ? chunks.reduce((sum, chunk) => sum + wordsWithin(chunk, segments), 0)
      : chunks.length,
    sentences: sentencesIn(line, segments),
    guessed,
  }
}

const goesOn = (line: string): boolean => {
  const text = line.trimEnd()
  // Only its last letter, as a line can be a whole book.
  const end = text.slice(-2)
  return text.length > (ideographic.test(end) ? wide / 2 : wide) && open.test(end)
}

const isWrapped = (lines: readonly string[]): boolean => {
  let found = 0
  return lines.some((line, index) => {
    const next = lines[index + 1]
    if (next !== undefined && goesOn(line) && continues.test(next)) found += 1
    return found >= enough
  })
}

/**
 * Counts a text again and again as it changes. A line that was there the last time isn't counted
 * again, so a letter typed into a book takes no longer than one typed into a note.
 */
export const createCounter = (segments: Segments): ((text: string) => Counts) => {
  let known = new Map<string, Line>()

  return (text) => {
    if (text === "") return nothing
    const lines = text.split(breaks)
    const current = new Map<string, Line>()
    const total = { ...nothing, characters: lines.length - 1, wrapped: isWrapped(lines) }
    for (const line of lines) {
      const counted = current.get(line) ?? known.get(line) ?? countLine(line, segments)
      current.set(line, counted)
      total.words += counted.words
      total.characters += counted.characters
      total.solid += counted.solid
      total.sentences += counted.sentences
      total.paragraphs += counted.solid > 0 ? 1 : 0
      total.guessed ||= counted.guessed
    }
    known = current
    return total
  }
}
