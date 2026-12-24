# Reorder PDF Pages

Puts the pages of a PDF in another order and saves it that way, in the browser, at
`/reorder-pdf-pages`.

## Problem

Scans come out back to front, a signed page has to go back to its place in a contract, and slides
need another order before they are sent. PDF readers can't move pages, and the programs that can
often cost money. Free tools online ask people to upload the document, which is often a private one.

## Behavior

### Moving Pages

- People choose one PDF, or drop it on the page. **Choose another PDF** replaces it.
- The file is checked first. One that can't be used is named, with the reason: it isn't a PDF, is
  damaged, is protected with a password, is a form that only Adobe Reader can show, or is a
  portfolio, a cover page around other files.
- A PDF with only one page is kept, and the page says that there is nothing to move.
- If the tool itself can't be loaded, as without a connection, the page says that, keeps the file and
  offers to try again.
- Every page is shown with a small preview, in the order that the new PDF will have. Under each is
  the page's number in the original, which goes with it when it moves. Previews appear as people get
  to them. There are none in a browser that hides what a page draws.
- With a mouse or a pen, people drag a page to its new place. A line shows where it will go, and the
  pages scroll when it is held near an edge of the list or of the window. With a finger, they drag it by
  its handle, so that touching anywhere else still scrolls. Escape puts a page back that is being
  dragged. So does letting go outside of the pages, and then the page says that nothing was moved.
- Without dragging, people choose a page and use the buttons: **Move earlier** and **Move later** by one
  place, or they type its new place and press **Move there**.
- With a keyboard, the arrow keys lead from page to page and Space chooses one. Shift with an arrow key
  moves the page in that direction, and with Home or End to the start or the end. Focus stays on the
  page that was moved. Where there is no room to go on, screen readers say that it stays.
- Several pages can be chosen, also by typing numbers and ranges, such as `1-3, 7`. They move
  together, end up next to each other, and keep their order among themselves. Moving one of them with
  a mouse, a finger or a key takes all of them along. A key moves them by the place of the first one.
- **Reverse order** turns the whole document around, for a scan that came out back to front.
- **Undo** takes back the last step, and can be used until the original order is reached.
- Screen readers say each page's number and its place now, and announce where pages went.

### Saving

- **Save PDF** is ready once the order is another than that of the original.
- The result is one PDF with all pages, named after the original, such as `report-reordered.pdf`. The
  original file stays as it is.
- Moving another page ends a save that is going on and takes an old result away. Choosing pages
  doesn't, as it changes nothing in the PDF.
- If saving fails, the page says so and keeps the order, so that people can try again.

### The New File

- Only the order changes. Pages keep their size, rotation and quality, and forms, notes, layers and
  attached files stay as they were. No watermark is added.
- Data that a print shop's program added for a print run, which says what belongs to which customer, is
  taken out. It follows the order of the pages, and would be wrong.
- Links and bookmarks lead to the same pages as before, wherever those are now.
- If the document has page numbers of its own that readers show, such as iv, each page keeps its
  number.

### Privacy

- The PDF never leaves the device. There is no account, and no limit on how often the tool is used.

## Limits

- Bookmarks stay in their old order, so they may no longer follow the pages.
- Page numbers that are printed on the pages, and those in a table of contents, stay as they are.
- The text for screen readers stays with its page, but a program that reads the whole document in one
  go may follow the old order.
- A document that opens at a certain page still opens at that page, wherever it is now.
- Digital signatures are no longer valid, because the document changes. The page says this when the
  PDF is signed. What a signature looks like stays on its page, but its details, such as the
  signer's certificate, aren't in the new PDF. A form made with Adobe's designer can also have the
  signer's name in its own data, and there it stays.
- Links and scripts that name a page by its number in JavaScript lead to whichever page has that number
  now.
- WebKit, as in Safari, is slow with thousands of pages: with 2,000, each step takes about 0.4 seconds.
- Extra features that a PDF unlocks in Adobe Reader, such as saving a filled-in form, aren't in the
  new PDF. The page says this when the PDF has them.
- There is no set limit on file size, but a device with little memory may not manage very large files.

## Out of Scope

- **Deleting, turning or copying pages.** These are jobs for tools of their own.
- **Moving pages between two PDFs.** People can merge the files first, and then move the pages.
- **Putting the two sides of a scan together.** A scan of all fronts and then all backs needs pages
  taken in turns, which deserves a tool of its own.
- **Unlocking PDFs.** This includes files that open without a password but restrict changes, as
  saving would remove a restriction that their author set.
