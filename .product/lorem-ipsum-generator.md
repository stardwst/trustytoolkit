# Lorem Ipsum Generator

Makes placeholder text of any length, in the browser, at `/lorem-ipsum-generator`.

## Problem

A layout needs text before anybody has written it. It should look like language without drawing readers in, and have
the length that the real one will have.

## Behavior

- People choose how much: 1 to 100 paragraphs, 1 to 1,000 sentences, 1 to 10,000 words or 1 to 100,000 bytes. The text is
  there at once, three paragraphs at first.
- The number can be typed as `1,000` too, as the page writes it.
- **Start with "Lorem ipsum dolor sit amet"** puts the classic passage first. Without it, all sentences are made up.
- **Wrap paragraphs in `<p>`** gives HTML.
- **Copy** takes it along.

### What Comes Out

- The words are Latin ones from the classic passage and from the text by Cicero that it was taken from, in sentences of 5 to
  14 words and paragraphs of 4 to 7 sentences. It means nothing.
- **The same settings always give the same text**, and more of it starts with the same words as less. So a layout doesn't jump
  when somebody makes the text again, a screenshot test stays the same, and two people get the same. There is no chance in it.
- **Words** and **sentences** are exact. The last sentence is cut where the words run out. If only one word is left for it, that goes
  into the sentence before.
- **Bytes** are exact too, in one paragraph. No word is cut: another one that fits takes the place of the last. The text has only plain letters, so a byte is
  a character. The page counts characters the same way, and says that tags come on top.

### Privacy

Nothing that people choose leaves the device or is saved.

## Limits

- It says nothing about how text in Chinese, Arabic or German will look, with other letters or longer words.
- It isn't good Latin, and a translator will find words in it.

## Out of Scope

- **Funny versions and other languages.** They draw attention, which placeholder text shouldn't.
- **Headings, lists and links.** A layout that needs those has its own.
