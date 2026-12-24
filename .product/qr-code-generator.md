# QR Code Generator

Turns a link or a text into a QR code, as a PNG or SVG file, in the browser, at `/qr-code-generator`.

## Problem

Someone needs a code for a menu, a poster or a slide. Many sites that make one put an address of
their own into it, count who scans it, and let it stop working unless people pay. Others want an
account before the download.

## Behavior

### Making a Code

- People type or paste a link or any other text, and the code appears as they type.
- The code holds exactly that, to the last space, in any language. It leads through no other address,
  so it can't expire and nobody can count its scans.
- The code is the smallest one that has room. Digits and capital letters are written in the shorter
  ways that the standard has for them.
- Below it, the page says how many squares it has, and how wide it should be in print, for 0.4 mm for
  each square and at least 2 cm.
- The page links to the Barcode Generator, for the numbers of products and boxes.

### Settings

- **Error correction** says how much of the code can be dirty or damaged and still scan: about 7, 15,
  25 or 30 percent, which the standard calls L, M, Q and H. It starts with 15.
- **PNG size** is 512, 1024 or 2048 pixels.

### Downloads

- The PNG has exactly the chosen size, and sharp edges, as each square is a whole number of pixels.
- The SVG stays sharp at any size, as for a poster. It starts out about as large as the PNG, with a whole
  number of pixels for each square, as a screen shows uneven ones otherwise.
- Both are black on white, with the light margin of at least four squares that scanners need. The files
  are always called `qr-code`, and nothing in them but the code says what it holds.

### When Something Is Wrong

- If a text is too long, the page says how much room it takes and how much there is, and whether a lower
  error correction would help. The largest code holds 2,953, 2,331, 1,663 or 1,273 English letters at the
  four levels. Digits take less room. Accents, emoji and most other alphabets take more.
- A link without `https://`, a space or line break in or around a link, and invisible characters there are
  pointed out, as some phones don't open those, or open a page that doesn't exist. The code is still made
  as typed.
- These notices wait for a pause in typing. A screen reader hears the code's size then too.
- From about 100 squares on a side, the page says that some cameras can't read so many.
- If the browser is too old to make a PNG, the page says that and still offers the SVG.

### Privacy

- The text never leaves the device, and what the page asks the server for is the same whatever is
  typed. Nothing is saved: leaving or reloading the page clears the text, also for somebody who comes
  back to it.
- The browser's spelling check and writing suggestions are off in the text, as some browsers send what is
  typed away for them.

## Limits

- What a code holds can't be changed later. If a printed link moves, the old address has to lead to the
  new one.
- The page doesn't check whether a link works. Try the code with a phone before printing many.
- Text beyond English is written as UTF-8 without a note that says so, as phones expect. A very old
  scanner may show other letters.
- Half of an emoji, which some programs leave behind when they cut a text, can't be written in UTF-8. The
  code holds `�` in its place.
- With much text in a small PNG, the margin gets wider, as squares only grow by whole pixels.

## Out of Scope

- **Codes for Wi-Fi, contacts, e-mail and events.** Each needs its own fields and has its own rules, so
  each suits a page of its own. A text that is already written in such a format works here too.
- **Links that can be changed or counted.** They take a server that everyone who scans has to pass.
- **A logo in the middle, colors and round squares.** They use up the error correction, and make codes
  that some phones can't read.
- **Many codes at once, and reading codes.** Both are jobs of their own.
