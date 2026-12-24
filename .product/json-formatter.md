# JSON Formatter

Lays JSON out for reading, or makes it small, and says where it is broken, in the browser, at
`/json-formatter`.

## Problem

An answer from an API or a settings file is one endless line, or a program says that it is broken and not
where. It often holds customers' data or access keys, which shouldn't be pasted into a site that sends it
away. Many formatters also change it: they round long numbers and sort names.

## Behavior

### Giving It

- People type or paste JSON, or choose a file. The result follows at once, and there is nothing to press.
- A paste that would bring the text to more than a million characters or 10,000 lines is listed like a
  file, together with the text that was there. Chromium needs seconds for more in a text area.
- Files can have up to 100 MB, and can also be dropped on the page when there is text. The page stays
  responsive, and says so if the work takes a while. It doesn't show an old result under a new file, and
  taking a file away ends the work on it.
- Files are read as UTF-8, or as UTF-16 if they are marked so. Others are turned down, as guessing
  could change what is in them. The page says so if one looks like UTF-16 without a mark.
- A byte order mark at the start of a file or text is left out, and the page says so.

### The Result

- **Format** puts each entry on its own line, indented with 2 spaces, 4 spaces or a tab. **Minify** takes
  out all space between entries.
- Only the space between entries changes. Numbers, text with its escapes, and the order of names stay
  exactly as they were typed. `12345678901234567890`, `1.0`, `1e400` and `\u00e9` come out the same.
- There is one exception. Half a character (a surrogate without its other half) can't be in a file in
  UTF-8, so it comes out as its escape, such as `\ud83d`, which means the same.
- The page says that the JSON is valid, and its size before and after.
- If a name is in the same object twice, the page shows the first such place, as it is nearly always a
  slip. Both stay and the JSON is valid, as the standard only advises against it.
- **Copy** and **Download** give all of it. The page itself shows about the first 200,000 characters, and at
  most 5,000 lines.

### Broken JSON

- The page names the line and the column, shows the place, and says what is wrong in plain words. It
  knows the usual mistakes: a comma too many or missing, single or curly quotes, names without quotes,
  comments, a line break in a text, `None`, `NaN` or `undefined`, `1,000`, quotes with a backslash before
  them, full-width commas and colons, and a bracket that is never closed. It gives an invisible character
  its number and name, and says if the text is a web page or something else altogether.
- **Go to the error** takes people to the place in their text.
- There is no result until it is fixed. A screen reader hears about it once a person pauses.

### Privacy

- The JSON never leaves the device, and what the page asks the server for is the same whatever it is.
  Nothing is saved: closing, reloading or leaving the page clears it.
- The browser's spelling check and writing suggestions are off, as some send the text away.

## Limits

- The rules are those of the standard, RFC 8259. JSON with comments or trailing commas (JSONC, JSON5) is
  reported as broken, and so is JSON Lines, which has several values.
- Only the first mistake is shown, as what follows it is often a result of it.
- To find names that are there twice, the page remembers up to 500,000 at a time. In larger objects it can
  miss one.
- The column counts Unicode's code points, as some code editors do. A tab is one, a simple emoji is one, and
  a family emoji is five. Other editors can differ in a line with emoji.
- A result of more than 250 million characters is given up, as browsers run out of memory. Deep nesting
  leads to that from a small file: with 2 spaces from about 11,000 levels, with 4 from about 8,000. The
  page says so, and Minify still works.
- How large a file can be depends on the device. A file of 100 MB took 1.5 to 3.4 GB of memory, and up to
  3.6 GB with Copy. Phones often have less, and can close the page then.
- A dropped or typed text isn't listed as a file, only a pasted one.

## Out of Scope

- **Repairing broken JSON.** It would have to guess what was meant.
- **Sorting names, a tree to click through, search and queries.** Those are for exploring data.
- **Checking against a schema, and turning it into YAML, CSV or code.** Those are pages of their own.
