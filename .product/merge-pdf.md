# Merge PDF

Combines several PDF files into one, in the browser, at `/merge-pdf`.

## Problem

People often have to send one PDF when they have several: a signed contract and its attachments,
scans of the same document, or a month of invoices. They do it rarely, so they look for a free tool
online. Most of those files are private, and many sites ask people to upload them, sign up or accept
a watermark.

## Behavior

### Adding Files

- People drop PDF files on the marked area or pick them, several at once, and can add more later.
- The files are listed in the order they will be merged, each with its name and size.
- People can move a file up or down, with a mouse, by touch or with a keyboard, and can remove it.
- Each file is checked as it is added. One that can't be used is named, with the reason, and the
  other files stay in the list. The reasons are that the file:
  - isn't a PDF, or is damaged
  - has the same name and size as one in the list
  - is protected with a password
  - has a form that would look different after a merge
  - has layers that are hidden, on the screen or by a condition, which merging would show
  - is a portfolio, a cover page around other files

### Merging

- Merging takes at least two files. Until then, and while files are being checked, the button is off
  and the page says why.
- The page shows progress and stays responsive while it works.
- The result is one PDF, `merged.pdf`, with every page of every file in the listed order. People
  download it with a button.
- Changing the list ends a merge that is going on and takes an old result away, so nobody downloads
  an outdated file.
- If merging fails, the page says so and keeps the list, so that people can try again.

### The Merged File

- Pages keep their size, rotation and quality. Nothing is compressed again, and no watermark is added.
- Links to websites still work.
- What was filled into a form stays visible, but can't be edited anymore.

### Privacy

- Files never leave the device. They are gone from the page once it is closed or reloaded.
- There is no account, and no limit on how often the tool is used.

## Limits

- Bookmarks, and links from one page to another, don't work in the merged file.
- Digital signatures are no longer valid, because merging changes the document. The page says this
  when a signed file is in the list.
- Files attached to a PDF, such as the data in some electronic invoices, aren't in the merged file.
  The page says this when such a PDF is in the list.
- Some forms leave it to the PDF reader to draw what was filled in. They are turned away if they have
  letters from outside Western Europe, such as "ł" or "ш", or a hidden password. So are forms that
  only Adobe Reader can show. People can print such a file to a new PDF and merge that.
- The structure that helps screen readers through a document is lost.
- There is no set limit on file size, but a device with little memory may not manage very large files.

## Out of Scope

- **Choosing, rotating or deleting pages.** The tool merges whole files. Working on single pages
  suits tools of its own.
- **Page previews.** File names are enough to put whole files in order.
- **Unlocking PDFs.** This includes files that open without a password but restrict changes, as
  merging would remove a restriction that their author set.
- **Images and other formats.** Turning them into PDFs suits a tool of its own.
