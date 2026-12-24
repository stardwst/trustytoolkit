# Delete PDF Pages

Removes pages from a PDF and saves the rest, in the browser, at `/delete-pdf-pages`.

## Problem

People want to send a PDF without some of its pages: the blank backs of a scan, a cover sheet, or
pages that the other person shouldn't see. Free tools online ask them to upload the document,
together with the very pages that they want to keep private.

## Behavior

### Choosing Pages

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
- People choose the pages to delete by clicking or touching them, with a keyboard, or by typing
  numbers and ranges, such as `1-3, 7`. Chosen pages are crossed out and fade.
- The page says how many pages will be left. At least one has to stay.

### Deleting

- The result is one PDF with the other pages, in their order, named after the original, such as
  `report-edited.pdf`. The original file stays as it is.
- Changing the choice ends work that is going on and takes an old result away.
- If deleting fails, the page says so and keeps the choice, so that people can try again.

### The New File

- Deleted pages are taken out of the file, not just hidden. So are what was filled into forms on
  them, notes on them, and the text that screen readers would read.
- The other pages keep their size, rotation and quality. Their links, bookmarks and forms still
  work, and hidden layers stay hidden. No watermark is added.

### Privacy

- The PDF never leaves the device. There is no account, and no limit on how often the tool is used.
- What the page loads is the same for every PDF, so that the site learns nothing about what is in it.
  The first PDF therefore also loads fonts, character maps and decoders that it may not need, about
  1.5 MB. If that fails, the page tries again by itself for every PDF, and never because one needs it. After about ten minutes it stops, and offers everybody to try again. While a PDF waits for a part, the page says that fonts are loading.

## Limits

- Files attached to the PDF stay in it, and the page says so. They may repeat what was on a deleted
  page, such as the data of an electronic invoice.
- What design programs, such as Illustrator, keep to edit the file again is taken out, as it can
  hold every page. So are the small pictures of pages in the document's details.
- The document's title and other details about it stay. So does the name of a chapter whose own page
  is deleted, if bookmarks below it stay.
- In rare files, nothing tells for certain which pictures and fonts a page needs. The new file then
  keeps all that the original lists for the pages that stay, which can include a picture from a
  deleted page. The page says so when the file is made.
- A font that pages share keeps all its letters. They show which letters the whole document used, and
  often in the order in which they first appeared, which can give away a word from a deleted page.
- When two pages are cut from one sheet, such as a scan of an open book, each half holds the other,
  hidden outside its edges. Deleting one doesn't take it out of the other.
- What belongs to the document as a whole stays: its scripts and actions, hidden pages kept as
  templates, and drawings kept under a name. Any of these may repeat something from a deleted page.
- A bookmark that leads to no page at all stays.
- The names of all layers stay, also of layers that only deleted pages used.
- Links to deleted pages are taken out, but a table of contents still names them.
- Digital signatures are no longer valid, because the document changes. The page says this when the
  PDF is signed. What a signature looks like stays on its page, but its details, such as the
  signer's certificate, aren't in the new PDF.
- A field that waits for a digital signature stays, also if another one in the document is signed.
- A form field that is on no page isn't in the new PDF, as nothing shows what was filled into it.
- Some programs write a form field twice, in the form and on its page. If nothing tells which two
  belong together, the field stays on its page as a picture, but can't be filled in anymore.
- Extra features that a PDF unlocks in Adobe Reader, such as saving a filled-in form, aren't in the
  new PDF. The page says this when the PDF has them.
- There is no set limit on file size, but a device with little memory may not manage very large files.

## Out of Scope

- **Blacking out parts of a page.** Removing single words safely is a job of its own.
- **Finding blank pages.** A nearly empty page may still matter, so people choose for themselves.
- **Moving or turning pages.** These are jobs for tools of their own.
- **Unlocking PDFs.** This includes files that open without a password but restrict changes, as
  deleting would remove a restriction that their author set.
