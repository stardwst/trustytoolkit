/** Splits text into what people see as one character, into words, and into sentences. */
export type Segments = {
  characters: (text: string) => string[]
  words: (text: string) => string[]
  sentences: (text: string) => string[]
}

const parts = (segmenter: Intl.Segmenter) => (text: string) =>
  Array.from(segmenter.segment(text), ({ segment }) => segment)

/** By the browser's own knowledge of writing systems, which includes dictionaries. */
const known = (locale: string): Segments => {
  const by = (granularity: Intl.SegmenterOptions["granularity"]) =>
    parts(new Intl.Segmenter(locale, { granularity }))
  return { characters: by("grapheme"), words: by("word"), sentences: by("sentence") }
}

/** An emoji with what belongs to it, a flag, or any other letter, each with the marks on it. */
const character =
  /(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F|[\u{E0020}-\u{E007F}]|\u200D\p{Extended_Pictographic})*|[^])\p{M}*/gu

/** After a mark that ends a sentence and a space, or after one that needs no space. */
const end = /(?<=[.!?…؟۔।॥։።។]["'”’»)\]]*)\s+|(?<=[。!?][」』”’)]*)(?![。!?」』”’)])/u

/**
 * For browsers from before 2024 or so. Close for languages that put spaces between words. Without a
 * dictionary, text in others can't be split into words at all.
 */
export const simple: Segments = {
  characters: (text) => text.match(character) ?? [],
  words: (text) => [text],
  sentences: (text) => text.split(end),
}

export const canSegment = (): boolean => "Segmenter" in Intl

export const segmentsFor = (locale: string): Segments => (canSegment() ? known(locale) : simple)
