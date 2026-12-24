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
- A pasted text of more than a million characters is listed like a file, as text areas are slow with
  that much. Files can have up to 100 MB. The page stays responsive, and says so if the work takes a while.
- Files are read as UTF-8, or as UTF-16 if they are marked so. Others are turned down, as guessing
  could change what is in them.

### The Result

- **Format** puts each entry on its own line, indented with 2 spaces, 4 spaces or a tab. **Minify** takes
  out all space between entries.
- Only the space between entries changes. Numbers, text with its escapes, and the order of names stay
  exactly as they were typed. `12345678901234567890`, `1.0`, `1e400` and `\u00e9` come out the same.
- The page says that the JSON is valid, and its size before and after.
- **Copy** and **Download** give all of it. The page itself shows about the first 200,000 characters.

### Broken JSON

- The page names the line and the column, shows the place, and says what is wrong in plain words. It
  knows the usual mistakes: a comma too many or missing, single or curly quotes, names without quotes,
  comments, a line break in a text, `None`, `NaN` or `undefined`, and a bracket that is never closed.
- **Go to the error** takes people to the place in their text.
- There is no result until it is fixed. A screen reader hears about it once a person pauses.

### Privacy

- The JSON never leaves the device, and what the page asks the server for is the same whatever it is.
  Nothing is saved: closing or reloading the page clears it.
- The browser's spelling check and writing suggestions are off, as some send the text away.

## Limits

- The rules are those of the standard, RFC 8259. JSON with comments or trailing commas (JSONC, JSON5) is
  reported as broken, and so is JSON Lines, which has several values.
- Only the first mistake is shown, as what follows it is often a result of it.
- A name that appears twice in an object is allowed by the standard. Both stay, and the page doesn't
  mention it.
- The column counts characters as code editors do that count an emoji as one. Others can differ in a line with
  emoji. A tab is one.
- A result of more than 250 million characters is given up, as browsers run out of memory. Very deep
  nesting can lead to that from a small file.

## Out of Scope

- **Repairing broken JSON.** It would have to guess what was meant.
- **Sorting names, a tree to click through, search and queries.** Those are for exploring data.
- **Checking against a schema, and turning it into YAML, CSV or code.** Those are pages of their own.
