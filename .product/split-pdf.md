# Split PDF

Takes pages out of a PDF, as one new PDF or as several, in the browser, at `/split-pdf`.

## Problem

People often need only a part of a PDF: one chapter of a report, a single payslip from a year's
worth, or each invoice of one long scan as a file of its own. Free tools online ask them to upload
the whole document to get that part, though it is often private.

## Behavior

### Choosing Pages

- People choose one PDF, or drop it on the page. **Choose another PDF** replaces it.
- The file is checked first. One that can't be used is named, with the reason: it isn't a PDF, is
  damaged, is protected with a password, is a form that only Adobe Reader can show, or is a
  portfolio, a cover page around other files.
- If the tool itself can't be loaded, as without a connection, the page says that, keeps the file and
  offers to try again.
- Every page is shown with its number and a small preview. Previews appear as people get to them,
  so long documents open quickly. They look the same on every device, also where a file leaves the
  fonts to the reader. A page whose preview can't be drawn, as in a browser that hides what a page
  draws, can still be chosen.
- If a font or another part for a preview can't be loaded, the page says so instead of showing wrong
  text, and the preview appears by itself once it is there. People can still choose pages and save the
  new file meanwhile. A browser that is too old for such a part is named as the reason.
- People choose pages by clicking or touching them, or by typing numbers and ranges, such as
  `1-3, 7`. `5-` means page 5 and all after it. Both ways always show the same choice.
- Holding Shift chooses all pages in between. With a keyboard, the arrow keys move between pages,
  and Space chooses one.
- If what was typed can't be understood, or the PDF has no such page, the page says so.

### Splitting

- There are three ways to save the pages:
  - **One PDF** has all chosen pages.
  - **A PDF per range** makes a file of each range, in the order they were typed. Ranges may overlap.
  - **A PDF per page** makes a file of each chosen page, or of every page if none is chosen.
- The page says how many files there will be. Several files come in one zip file.
- Files are named after the original and their pages, such as `report-01-03.pdf`, so that they
  sort in the right order.
- The page shows progress and stays responsive. Changing anything ends a split that is going on
  and takes an old result away.
- If splitting fails, the page says so and keeps the choice, so that people can try again.

### The New Files

- Pages keep their size, rotation and quality. No watermark is added.
- Forms can still be filled in, hidden layers stay hidden, and the structure that helps screen
  readers stays.
- Links and bookmarks still work if the page they lead to is in the same file.
- Pages that weren't chosen aren't in the new files, not even out of sight.

### Privacy

- The PDF never leaves the device. There is no account, and no limit on how often the tool is used.
- What the page loads is the same for every PDF, so that the site learns nothing about what is in it.
  The first PDF therefore also loads fonts, character maps and decoders that it may not need, about
  1.5 MB. If that fails, the page tries again by itself for every PDF, and never because one needs it. After about ten minutes it stops, and offers everybody to try again. While a PDF waits for a part, the page says that fonts are loading.

## Limits

- Pages stay in the order of the document, also when they are typed in another.
- Links to pages that aren't in the same file are taken out. A bookmark of such a page goes too,
  unless it has others below it that stay.
- Digital signatures are no longer valid, because the document changes. The page says this when the
  PDF is signed. What a signature looks like stays on its page, but its details, such as the
  signer's certificate, aren't in the new files.
- A field that waits for a digital signature stays, also if another one in the document is signed.
- A form field that is on no page isn't in the new files, as nothing shows what was filled into it.
- Some programs write a form field twice, in the form and on its page. If nothing tells which two
  belong together, the field stays on its page as a picture, but can't be filled in anymore.
- Extra features that a PDF unlocks in Adobe Reader, such as saving a filled-in form, aren't in the
  new files. The page says this when the PDF has them.
- What design programs, such as Illustrator, keep to edit the file again isn't in the new files,
  as it can hold every page. Neither are the small pictures of pages in the file's details.
- The names of all layers are in every new file, also of layers that only pages in other files
  use.
- Files attached to the PDF aren't in the new files, and the page says so. Nothing tells which
  pages they belong to. Those that belong to something on a page, such as a formula, stay with it.
- In rare files, nothing tells for certain which pictures and fonts a page needs. The new file then
  keeps all that the original lists for that page, also those of pages that weren't chosen. The
  page says so when the file is made.
- A font that pages share keeps all its letters. They show which letters the whole document uses, and
  often in the order in which they first appear, which can give away a word from another page.
- When two pages are cut from one sheet, such as a scan of an open book, each half still holds the
  other, hidden outside its edges.
- What belongs to the document as a whole stays in every new file: its scripts and actions, hidden
  pages kept as templates, and drawings kept under a name. Any of these may repeat something from
  another page.
- A bookmark that leads to no page at all stays in every new file.
- There is no set limit on file size, but a device with little memory may not manage very large files.

## Out of Scope

- **Changing the order of pages.** That needs a page for arranging, and suits a tool of its own.
- **Splitting by file size, by bookmarks or every few pages.** Ranges cover the common cases.
- **Unlocking PDFs.** This includes files that open without a password but restrict changes, as
  splitting would remove a restriction that their author set.
- **Several PDFs at once.** Each needs its own choice of pages.
