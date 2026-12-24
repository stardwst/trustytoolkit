# Rotate PDF

Turns all pages of a PDF, or only some, and saves it that way, in the browser, at `/rotate-pdf`.

## Problem

Scans often come out sideways or upside down, some pages more than others. PDF readers can turn
the view, but many forget it once the file is closed, and the next person gets it sideways again.
Free tools online ask people to upload the scan, which is often a private document.

## Behavior

### Turning Pages

- People choose one PDF, or drop it on the page. **Choose another PDF** replaces it.
- The file is checked first. One that can't be used is named, with the reason: it isn't a PDF, is
  damaged, is protected with a password, is a form that only Adobe Reader can show, or is a
  portfolio, a cover page around other files.
- If the tool itself can't be loaded, as without a connection, the page says that, keeps the file and
  offers to try again.
- Every page is shown with its number and a small preview, which appears as people get to it. There
  are none in a browser that hides what a page draws.
- If a font or another part for a preview can't be loaded, the page says so instead of showing wrong
  text, and the preview appears by itself once it is there. People can still choose pages and save the
  new file meanwhile. A browser that is too old for such a part is named as the reason.
- **Turn left** and **Turn right** turn the pages by a quarter each time. The previews turn too.
- With no page chosen, all pages turn. People choose some by clicking or touching them, with a
  keyboard, or by typing numbers and ranges, such as `1-3, 7`.
- Pages can be turned in several steps, each with other pages chosen.
- Screen readers say how each page is turned, and announce every turn.

### Saving

- **Save rotated PDF** is ready once a page is turned. Pages that are turned back to where they
  were don't count.
- The result is one PDF, named after the original, such as `scan-rotated.pdf`.
- Turning another page ends a save that is going on and takes an old result away. Choosing other
  pages doesn't, as it changes nothing in the PDF.
- If saving fails, the page says so and keeps the turned pages, so that people can try again.

### The New File

- Only the rotation changes. Pages keep their size and quality, and links, bookmarks, forms, layers
  and attached files stay as they were. No watermark is added.

### Privacy

- The PDF never leaves the device. There is no account, and no limit on how often the tool is used.
- What the page loads is the same for every PDF, so that the site learns nothing about what is in it.
  The first PDF therefore also loads fonts, character maps and decoders that it may not need, about
  1.5 MB. If that fails, the page tries again by itself for every PDF, and never because one needs it. After about ten minutes it stops, and offers everybody to try again. While a PDF waits for a part, the page says that fonts are loading.

## Limits

- Pages turn by quarters only. A scan that is slightly crooked stays that way.
- Digital signatures are no longer valid, because the document changes. The page says this when the
  PDF is signed. What a signature looks like stays on its page, but its details, such as the
  signer's certificate, aren't in the new PDF.
- Some forms are in the PDF once more as XML, and that part stays as it is. If a program wrote the
  signer's name there, it is still in the new PDF.
- A damaged part of a PDF that can't be read stays as it is, along with what it leads to.
- Extra features that a PDF unlocks in Adobe Reader, such as saving a filled-in form, aren't in the
  new PDF. The page says this when the PDF has them.
- There is no set limit on file size, but a device with little memory may not manage very large files.

## Out of Scope

- **Straightening crooked scans.** It has to draw the pages again, which costs quality.
- **Deleting or moving pages.** These are jobs for tools of their own.
- **Unlocking PDFs.** This includes files that open without a password but restrict changes, as
  saving would remove a restriction that their author set.
