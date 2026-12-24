# Word Counter

Counts the words, characters, sentences and paragraphs of a text, in the browser, at `/word-counter`.

## Problem

An essay has a word limit, a form takes only so many characters, or a talk has to fit into ten
minutes. The program at hand doesn't count, or the text is in several places. Many sites that count
save the text, or send it away to check its grammar.

## Behavior

### Typing

- People type or paste text, and the numbers follow at once. There is nothing to press.
- A whole book can be pasted. The page stays responsive while it is counted, and says so if that
  takes a while. After that, only the lines that change are counted again.
- Browsers get slow with very much text in a field. Of a text with more than 10,000 lines or a million characters, people
  see the beginning and can't change it there. All of it is counted, and the page says so.
- **Clear text** empties the page and leaves people ready to type.
- A screen reader says the words and characters once a person pauses, not with every letter.
- If the part that counts can't be loaded, as without a connection, the page says so, keeps the text
  and offers to try again.

### What the Numbers Mean

- **Words** are what stands between spaces or dashes and has a letter or a digit in it. `well-known`,
  `don't`, `and/or`, `3.50` and a web address are one word each, as in common word processors. A sign
  alone, such as `&`, is none.
- In scripts that don't put spaces between words, which are Chinese, Japanese, Thai, Lao, Khmer and
  Burmese, the browser finds the words with a dictionary. The page then says that the number is an
  estimate. Tibetan is counted in syllables.
- **Characters** are what people see as one: an emoji of a family, a flag, or a letter with its accents
  and vowel signs. Spaces count, and a line break is one character. The number without both is below.
  Marks that nobody sees, such as soft hyphens, don't count.
- **Sentences** end with the marks of their language, such as `.`, `…`, `?`, `。`, `।` or `؟`, or with their
  line. The number of a list item, as in `1. Buy milk`, isn't one.
- What follows speech belongs to it if it starts with a small letter, as in `“Is it?” she asked.` That goes for the marks
  `"…"`, `“…”`, `„…”`, `„…“`, `»…«`, `«…»` and `« … »`. In Chinese and Japanese, which have no small letters, whatever stands
  right behind `”`, `」` or `』` belongs to it.
- **Paragraphs** are the lines with something in them.
- **Reading time** is for 238 words a minute, the average for adults who read English silently.
  **Speaking time** is for 140, an unhurried talk. The page shows both speeds.

### Privacy

- The text never leaves the device, and what the page asks the server for is the same whatever is
  typed. Nothing is saved: leaving or reloading the page clears the text, also for somebody who comes
  back to it. That keeps it from the next person at a shared computer.
- The browser's spelling check and writing suggestions are off in the text, as some browsers send what is
  typed away for them.

## Limits

- Other programs count a little differently. Some take `word—word` for one word, or a sign alone for a
  word. A form can count an emoji as two characters or more.
- Browsers have different dictionaries, so words in Chinese or Thai can differ between them. For a
  Chinese text, people often mean the characters when they ask for words.
- A period before a small letter doesn't end a sentence, as it mostly stands after an abbreviation there. A chat
  without any capitals has too few sentences because of that.
- An abbreviation before a name, as in `Dr. Smith`, looks like the end of a sentence, and so does a German date,
  as in `am 3. Oktober`. In Chinese, `“好。”他走了。` counts as one, although it can be two. Thai has no mark
  for the end of one, so there each line counts as one.
- Text copied from a PDF often has a line break at the end of each line. Each line is then a paragraph
  and a sentence. The page says so when it sees that.
- Browsers from before 2024 may be unable to split text. There, words in scripts without spaces are
  counted too low, which the page says, and rare characters can be off.
- Rarer scripts without spaces, such as Javanese or Balinese, count as one word a line, as browsers have no
  dictionary for them.
- The whole text has one direction, that of its first letter. If each line had its own, a letter typed into one line of a million
  characters would take Chromium over three seconds.
- The times are averages for English. People, languages and texts differ a lot.

## Out of Scope

- **Saving the text.** It would stay on a shared computer for the next person.
- **Grammar, spelling and style.** That is a job of its own, and takes large models.
- **Counting in files.** Text can be pasted from a document. Opening Word files and PDFs is another job.
- **How often each word is used.** That is for a different purpose, and would crowd the page.
- **Limits of social networks.** Each counts in its own way, and they change.
