# Text Compare

Shows what changed between two texts or files, by line and by word, in the browser, at `/text-compare`.
It is what many people call a diff checker.

## Problem

Somebody has two versions of a contract, a letter, a list or a settings file, and has to know what is
different. Reading both side by side misses things. What is being compared is often confidential, and many
sites that compare send the texts away or save them under a link. Most also show two lines as different
without saying why when the difference can't be seen, such as another kind of space.

## Behavior

### Giving the Texts

- There are two places, and each takes typed or pasted text, or a file. The result follows at once, and
  there is nothing to press.
- A file can be dropped anywhere on the page. It goes to the side that it is dropped on, or else to the
  first one that is empty. Two files dropped together fill both sides.
- A paste that would bring a text to more than 5,000 lines or a million characters is listed like a file,
  together with the text that was there. Chromium needs seconds for more in a text area.
- Files are read as UTF-8, or as UTF-16 if they are marked so. Others are turned down, as guessing would
  make up differences or hide them.
- A text can have up to 50 MB and 200,000 lines. The page says so if one has more.
- The page stays responsive during long work, and says that it is comparing. Taking a file away ends the
  work on it.

### The Result

- It says how many lines were removed, added and changed. A line counts as changed if about half of it or
  more is the same, or if it looks the same. Otherwise one line was removed and another one added.
- The number of lines that differ is always as small as possible, however different the texts are.
- The texts are shown side by side, or in one column, which is where a phone starts. In a changed line, the
  words or letters that changed are marked.
- Of a long line, every change is shown with some of the text around it, up to 500 changes. The page says
  how many more there are, and how many characters it leaves out, equal or changed ones.
- On a screen that is too narrow for two columns, as with very large text, there is one, and the page says
  why.
- Signs, underlines and a text for screen readers say what was removed and added, and not only colors.
- More than ten equal lines in a row are hidden behind a button, except for three at each end.
- If nothing differs, the page says that the texts are the same. Two files with the same text in UTF-8 and
  UTF-16 are the same too, and the page says that only the encoding differs.

### What Can't Be Seen

- Two lines that look the same and differ are shown as changed, and the page names what each text has in
  that place, with its number in Unicode: a no-break space, a zero-width character, a tab in place of
  spaces, another way to write `é`, a Cyrillic letter that looks like a Latin one, or another dash or quote.
  It names them next to a change that everybody sees, too.
- Lines that end in another way (CRLF or LF) differ, and so does a last line without a line break. Each
  such line says how it ends, and the page says once how each text ends its lines.
- A character that turns the text around it, as used to disguise code, is always shown as its number and
  has no effect.

### Ignoring

- People can ignore capital letters, white space at line ends, all white space, and blank lines.
- If that is all that differs, the page says that the texts are the same apart from it, and how many lines
  it concerns. Such lines have a sign of their own, `≈`.
- Capital letters are those with exactly one small letter: `ß` and `SS`, or the Turkish `İ` and `i`, still
  differ, and the page says so if a text has such letters. All forms of the Greek sigma are the same.

### The Diff

- **Copy as diff** and **Download diff** give the result as a unified diff, which `patch` and `git apply`
  read. Applied to the first text, it gives the second, byte for byte.
- It always has every difference, also those that are ignored on the page, which then says so.
- Both sides of the diff have the name of the first file, as that is the file that it is applied to.

### Privacy

- The texts never leave the device, and what the page asks the server for is the same whatever they are.
  Nothing is saved: closing, reloading or leaving the page clears it, also for somebody who comes back.
- The browser's spelling check and writing suggestions are off, as some send the text away.

## Limits

- A text area doesn't keep how lines ended, so two pasted texts can't differ in that. The page says so
  when they are the same. Next to a file with CRLF, a pasted text is taken as if it had them too.
- Half a character (a surrogate without its other half) can be compared here, but no file in UTF-8 can hold
  it. The diff has the replacement character `�` in its place, as any program would save it.
- A carriage return alone, as at the line ends of old Macs, doesn't end a line, as in `patch` and Git. The
  page says so if a file has one.
- The diff is always UTF-8. For a UTF-16 file it doesn't fit, and the page says so.
- In a changed line of a very long block, the page can miss that two lines belong together, and shows one
  removed and one added. The diff is right all the same.
- In a line with more than 40,000 characters between its first and last change, more can be marked than the
  fewest possible changes. Of a very long result, 100,000 rows are shown, and the browser's
  own search finds only what is near the part in view. The diff has all of it.
- Two texts of 50,000 lines take 1 to 3 seconds, and 200,000 changed lines 2 to 4. The worst case, 200,000 lines that are
  all repeated in another order, can take half a minute.
- Blocks that were moved are shown as removed in one place and added in the other.
- Word and PDF files have to be pasted as text.

## Out of Scope

- **Coloring code by its language.** It would compete with the colors of the differences.
- **Comparing three texts, and merging.** That is work for a program that knows the history.
- **Saving or sharing a comparison under a link.** The texts would have to leave the device.
- **Comparing folders, pictures or PDF files.**
