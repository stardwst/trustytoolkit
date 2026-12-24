# Case Converter

Changes a text to capitals, small letters or a mix of them, in the browser, at `/case-converter`.

## Problem

Somebody typed with Caps Lock on, a headline needs its capitals, or a name has to become a variable. Many
converters get languages wrong: they write `ISTANBUL` for Turkish `istanbul`, `Ijsberg` in Dutch and `ΟΔΥΣΣΕΎΣ` in
Greek, and spoil `NASA` and links on the way.

## Behavior

People type or paste a text, choose a case, and the result follows at once. **Copy** takes it along.

### The Cases

- **UPPERCASE** and **lowercase** change every letter, also in links and addresses, as people who pick them expect that.
- **Sentence case** puts a capital at the start of each sentence and line. A sentence ends with `.`, `!`, `?` or `…` and a
  space, but not after a short form, a single letter or a title, as in `e.g.`, `U.S.`, `J. Smith` or `Dr.` The English `I`
  stays a capital.
- **Title Case** puts a capital on every word except these, which are the short ones that the APA's style leaves small: a, an,
  the, and, as, at, but, by, for, if, in, nor, of, off, on, or, per, so, to, up, via, yet, and the `'n'` of `Rock 'n' Roll`. The page lists them. The first and the last word of a
  line always get one, and so does the word after a colon or a dash. In the languages that can be chosen, every word gets one, as
  the list is English. The page says that too.
- **Capitalize Each Word** makes no exceptions.
- **aLtErNaTiNg cAsE** starts each word small.
- **camelCase**, **snake_case** and **kebab-case** make one name of each line. They split at spaces, signs and inner
  capitals, so `parseHTMLText` becomes `parse_html_text`. Apostrophes go. Accents stay. The language doesn't count here.

In sentence, title and capitalized case:

- Words with a capital inside, such as `NASA`, `iPhone` or `McDonald`, stay as they are, and so do short forms with periods, such as
  `U.S.` or `Ph.D.`
- A line with two capitals or more and no small letter counts as typed with Caps Lock, so everything in it changes. In
  `BREAKING NEWS from NASA`, all the capitals stay.
- Words that start with a digit get no capital: `21st`, `1990s`.
- Roman numerals in capitals stay, and `part ii` becomes `Part II` in titles. `VI`, `XI` and `XX` typed with Caps Lock become `Vi`,
  `Xi` and `Xx`, as they are words and names too.

In those and in alternating case, links, e-mail addresses, handles, paths, and names of sites and files stay as typed, as a capital
can break them. Without `https://` or `www.`, that is a name with a dot inside and a slash after it, or one with small letters
behind its last dot and at least two characters before it: `example.de/Weg`, `node.js`, `README.md`. There is no list of endings.

### Languages

- Turkish and Azerbaijani have `i` with `İ`, and `ı` with `I`. Dutch starts words with `IJ`, and in
  `'s Avonds` the second word gets the capital. Lithuanian keeps the dot of an `i`
  below an accent. People choose one of these. If the text has letters of Turkish, the page suggests it.
- Greek needs no choice. In all capitals the accents go, and at the start of a word they stay. A small sigma at the end of a
  word is `ς`.
- `ß` becomes `SS`, as Unicode has it. The page says so, and that German also allows `ẞ`.

### Privacy

The text never leaves the device, what the page asks the server for is the same whatever is typed, and nothing is saved.

## Limits

- Sentence case can't tell names. `Anna lives in Paris` keeps only the first capital. The page says so.
- A sentence without a space after its period looks like the name of a file: in `the end.start again`, `end.start` stays as it is where addresses do.
  The page names what it left alone for that reason, and what to do.
- Georgian stays as it is in capitals. Unicode has them, but people hardly write them and many fonts lack them. The page
  says so.
- Letters that Unicode added lately stay as they are in browsers that don't know them yet. The page says so. Four older letters, such as
  `ƛ`, have got a capital only lately, and stay without a word.
- `SS` can't be turned back into `ß`, and Greek capitals don't get their accents back.
- Names with an apostrophe or a prefix, such as `O'Neill`, need their capitals in the text already.
- Style guides differ on titles. Others leave longer words such as `with` small too.
- Scripts without capitals, such as Chinese, Arabic or Hindi, stay as they are.

## Out of Scope

- **Finding names, and correcting spelling.** That takes a model of the language.
- **Changing files.** Text can be pasted from a document.
