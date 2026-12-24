# Merge PDF

Combines several PDF files into one, in the browser, at `/merge-pdf`.

## Problem

People often have to send one PDF when they have several: a signed contract and its attachments,
scans of the same document, or a month of invoices. They do it rarely, so they look for a free tool
online. Most of those files are private, and many sites ask people to upload them, sign up or accept
a watermark.

## Behavior

### Adding Files

- People drop PDFs on **Choose PDF files** or pick several at once. The illustration gives way
  to the list, where **Add another PDF** accepts more files. Removing the last file restores the
  initial view.
- The files are listed in the order they will be merged, each with its name and size.
- People can move a file up or down, with a mouse, by touch or with a keyboard, and can remove it.
- Each file is checked as it is added. One that can't be used is named, with the reason, and the
  other files stay in the list. The reasons are that the file:
  - isn't a PDF, or is damaged
  - has the same name and size as one in the list
  - is protected with a password
  - is a form that only Adobe Reader can show
  - has layers that are hidden, on the screen or by a condition, which merging would show
  - is a portfolio, a cover page around other files
- If the tool itself can't be loaded, as without a connection, the page says that, keeps the list and
  offers to try again.

### Merging

- **Merge PDFs** appears once a file is listed. It stays disabled until two or more files are
  ready. The page explains when another file is needed or checks are running.
- The page shows progress and stays responsive while it works.
- The result is one PDF, `merged.pdf`, with every page of every file in the listed order. People
  download it with a button.
- Changing the list ends a merge that is going on and takes an old result away, so nobody downloads
  an outdated file.
- If merging fails, the page says so and keeps the list, so that people can try again.

### The Merged File

- Pages keep their size, rotation and quality. Nothing is compressed again, and no watermark is added.
- Links to websites still work.
- What was filled into a form looks as it did, in any language. Most forms become plain parts of
  their pages, which can't be edited anymore. A form that leaves it to the PDF reader to draw what
  was filled in stays a form. What lies over something else, such as a signature, stays on top.
- An empty place for a digital signature can't be signed anymore either, unless its form stays a form.
  What it looks like stays.

### Privacy

- Files never leave the device. They are gone from the page once it is closed or reloaded.
- People can read how local processing works from the privacy button or footer. Closing the
  explanation returns them to their files.
- There is no account, and no limit on how often the tool is used.

## Limits

- Bookmarks, and links from one page to another, don't work in the merged file.
- Digital signatures are no longer valid, because merging changes the document. The page says this
  when a signed file is in the list. A signature's details, such as the signer's certificate, aren't
  in the new file.
- Files attached to a PDF, such as the data in some electronic invoices, aren't in the merged file.
  The page says this when such a PDF is in the list.
- The structure that helps screen readers through a document is lost.
- There is no set limit on file size, but a device with little memory may not manage very large files.

## Out of Scope

- **Choosing, rotating or deleting pages.** The tool merges whole files. Working on single pages
  suits tools of its own.
- **Page previews.** File names are enough to put whole files in order.
- **Unlocking PDFs.** This includes files that open without a password but restrict changes, as
  merging would remove a restriction that their author set.
- **Images and other formats.** Turning them into PDFs suits a tool of its own.
