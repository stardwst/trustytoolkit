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
- **Sentence case** puts a capital at the start of each sentence and line. What else changes depends on how the line was
  typed; see below.
- **Title Case** puts a capital on every word except these, which are the short ones that the APA's style leaves small: a, an,
  the, and, as, at, but, by, for, if, in, nor, of, off, on, or, per, so, to, up, via, vs., yet, and the `n` of `Rock 'n' Roll`. The page lists them. The first and the last word of a
  line always get one, and so do the word after a colon or a dash, the first word in quotes that hold several, and both ends of a word with hyphens: `In-House`, but
  `State-of-the-Art`. `at&t` becomes `AT&T`, and `at&amp;t` becomes `AT&amp;T`. In all languages but English every word gets one, as the list is English. The page says that too.
- **Capitalize Each Word** makes no exceptions.
- **aLtErNaTiNg cAsE** starts each word small.
- **camelCase**, **snake_case** and **kebab-case** make one name of each line. They split at spaces, signs and inner
  capitals, so `parseHTMLText` becomes `parse_html_text` and `userIDs` becomes `user_ids`. Apostrophes and characters that
  nobody sees go. Accents stay. Two numbers in a row keep a `_` between them in camelCase.

### Lines in Sentence Case

A person wants different things from sentence case for a shouted line and for one that is nearly right. So each line is
taken as one of three, and the page says how many lines it took as which:

- **Typed with Caps Lock**: nine of ten letters are capitals, and there are two at least. Links, addresses, `iPhone`, `1990s`, Roman numerals and `ß`
  don't count, and neither does a capital that only starts its word, as the case itself may have set it. A line isn't shouted if most of its letters have no case, as in `我在 NASA 和 IBM 工作。`
- **Typed as a headline**: every word has a capital, and three words or more have one. In English, the short words of titles may be small.
  In other languages none may, as `Der Herr der Ringe` and `Jan i Ewa Nowak` are ordinary lines typed right.
- **Ordinary**: all others.

An ordinary line keeps every capital, so names, `R&D`, `vitamin C` and `J. R. R. Tolkien` survive. Only starts of sentences get a
capital, and in English the word `I`.

In the other two, words become small. What stays: letters tied by a sign (`R&D`, `AT&T`, `I/O`, `C++`, `T-shirt`), initials, and a single
capital that isn't a word of one letter in the chosen language, as in `vitamin C`. In a headline, `NASA` stays too. A capital next to a digit stays, as in `Q3` and `4B`,
but `1990S` becomes `1990s`. In English, Mr., Mrs., Ms., Dr., Prof., St., Jr., Sr., Ltd., Inc. and Corp. keep their capital. The first word in quotes
that hold several gets one.

A sentence ends with `.`, `!`, `?` or `…`, then closing quotes, brackets, marks for notes such as `[1]` or marks of Markdown, and a
space. It doesn't end after a known short form, a single letter or initials. If the text has sentences that start with a capital, a small
letter after a period or a quote stays, as in `"Is it?" she asked.` or `Acme Ltd. is`. The page says so where it applies. The same goes for a small letter at the start of a line, if the line before it is an ordinary one that
doesn't end a sentence: text from a PDF or an e-mail, and verse. An empty line, a sign of a list or a number starts anew.

After a question or an exclamation in quotes, no line gets a capital: `"IS IT READY?" SHE ASKED.` becomes `"Is it ready?" she asked.`

Title, capitalized and sentence case give the same when somebody applies them to their own result, but for the limits below.

### Words and Addresses

In sentence, title and capitalized case:

- Words with a capital inside, such as `NASA`, `iPhone` or `McDonald`, stay as they are, and so do short forms with periods, such as
  `U.S.` or `Ph.D.` In a line typed with Caps Lock, everything changes: `USA` becomes `Usa`, even alone on its line. The page
  says so.
- Short forms typed small or with Caps Lock get their usual form where it is known: `Ph.D.` and `a.m.` in English, `z.B.` and `т.д.` in the
  other languages. In English titles, others become initials: `u.s.` is `U.S.`
- Words that start with a digit get no capital: `21st`, `1990s`.
- Soft hyphens and other characters that nobody sees, apostrophes of all kinds and the `·` of `paral·lel` don't start a new word. Neither does the
  ending in `EU:n`.
- Roman numerals in capitals stay, and `part ii` becomes `Part II` in titles. `VI`, `XI` and `XX` are words and names too, so they
  stay only after an English word such as `Chapter` or `Henry`. The page says so.

In those and in alternating case, what a capital can break stays as typed:

- links, e-mail addresses, handles, `#tags` and `r/forums`, also `localhost:3000`, and links without `https://` that have a port, a query or an anchor;
- paths that start with `/`, `./`, `../`, `~/`, `C:\` or `\\`, or with a usual folder such as `src/`. Others, such as
  `red/green/blue`, look like words;
- names of sites and files, which are a name with small letters behind its last dot, such as `node.js`. There is no list of
  endings. One character before the dot is enough if three or more follow, as in `x.com` and `a.txt`. With fewer it would be a short form such as
  `p.ex.`. Endings of one letter, as in `main.c`, are known for C and R only, and endings in capitals for names with a small letter:
  `photo.JPG`;
- `.gitignore`, `--help`, versions such as `v2.1.0`, and units such as `km/h`.

### Languages

- English is a language of its own here, and what the English page starts with. Only it has the word `I`, the short words of titles and English
  short forms. **Any other language** applies none of them, so `Mam psa i kota.` stays. Where English makes an `i` large, the page
  says how to avoid it.
- Turkish and Azerbaijani have `i` with `İ`, and `ı` with `I`. Dutch starts words with `IJ`, and in
  `'s Avonds` the second word gets the capital. Lithuanian keeps the dot of an `i`,
  `į` or `j` below an accent. People choose one of these. If the text has letters of Turkish, the page suggests it.
- Greek needs no choice. In all capitals the accents go, and at the start of a word they stay. A small sigma at the end of a
  word is `ς`.
- `ß` becomes `SS`, as Unicode has it. The page says so, and that German also allows `ẞ`.

### Privacy

The text never leaves the device, what the page asks the server for is the same whatever is typed, and nothing is saved.

### Long Texts

Browsers get slow with very much text in a field. Of a text with more than 10,000 lines or a million characters, people see the
beginning and can't change it there. The result shows 5,000 lines or 200,000 characters at most. **Copy** gives all of it. The page says
both.

## Limits

- Only a reader can tell names. In headlines and lines typed with Caps Lock they become small, and a name of three words alone on a line, such as
  `New York City`, looks like a headline. The page says so.
- Sentence case can't know the nouns of German. A German headline or line typed with Caps Lock comes out with small nouns, each time. The page says so.
- With Caps Lock on, nothing shows that a new sentence starts after a quote: `"IS IT READY?" HE LEFT.` becomes `"Is it ready?" he left.` The first of several words
  in quotes gets a capital even if the quote is no sentence: `The "Best pizza" in town`.
- Links and e-mail addresses typed in capitals stay so, as a path can depend on them. The page says so.
- Words such as `up` and `in` stay small in titles also where they belong to a verb, as in `Turn Up`. The page says so.
- A short form at the end of a sentence, as in `AT 5 P.M. THE RAIN BEGAN`, hides that a new one starts.
- A text typed without any capital has only the list of short forms. After others, such as `foo. bar`, a word gets a capital.
- A period and small letters behind it look like the name of a file: `the end.start again` keeps `end.start`, and `hello.world` stays in titles. The page names
  what it left alone for that reason, and what to do.
- In titles, `и т.д.` becomes `И т.д.`, like any word, and `o'clock` becomes `O'clock`, as `don't` becomes `Don't`.
- In a text without any capital, each line starts with one, also where a sentence goes on.
- Applied twice, sentence case can take a line for a headline: `john Smith Jones` becomes `John Smith Jones`, and then `John smith jones`. A letter that
  becomes two, such as `ß` or `ŉ`, can do so in every case, as the line then has more capitals. In camelCase, single letters run into the next word:
  `9 A.M.` becomes `9AM`, and then `9Am`.
- In a text with one capital at the start of a sentence, later sentences typed small stay small.
- Georgian stays as it is in capitals. Unicode has them, but people hardly write them and many fonts lack them. The page
  says so.
- Letters that Unicode added lately stay as they are in browsers that don't know them yet. The page says so. Four older letters, such as
  `ƛ`, have got a capital only lately, and stay without a word.
- `SS` can't be turned back into `ß`, and Greek capitals don't get their accents back.
- Names with an apostrophe or a prefix, such as `O'Neill`, need their capitals in the text already. The page says so for Caps Lock.
- Style guides differ on titles. Others leave longer words such as `with` small too.
- Scripts without capitals, such as Chinese, Arabic or Hindi, stay as they are.

## Out of Scope

- **Finding names, and correcting spelling.** That takes a model of the language.
- **Changing files.** Text can be pasted from a document.
