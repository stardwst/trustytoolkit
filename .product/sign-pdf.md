# Sign PDF

Puts a person's signature on a PDF, in the browser, at `/sign-pdf`.

## Problem

People get contracts, forms and consents as PDFs and have to send them back signed. Many print the
file, sign it and scan it, or upload it to a site that asks for an account. Both the document and
the signature are among the most private things they have, so an upload is the wrong price.

## Behavior

### Opening a File

- People drop a PDF on **Choose a PDF file** or pick one. It is checked, and its first page appears.
  Pages look the same on every device, also where a file leaves the fonts to the reader.
- A file that can't be used is named, with the reason: it isn't a PDF, is damaged, is protected with
  a password, is a form that only Adobe Reader can show, or is a portfolio of other files. Some
  files that readers open can't be changed safely. For these, as for damaged ones, the page suggests
  printing to a new PDF first.
- If the tool itself can't be loaded, as without a connection, the page says that, keeps the file and
  offers to try again.
- If a font or another part of a page can't be loaded, the page says so instead of showing wrong text,
  and appears by itself once it is there. Signatures and dates stay where they are. A browser that is
  too old for such a part is named as the reason.
- People go from page to page, or type a page's number. Screen readers hear which page they are on.

### Making a Signature

- People draw with a mouse, a finger or a pen, and can undo a stroke or clear them all. Or they type
  their name, which is set in handwriting. That works without drawing, with a keyboard alone.
- A typed name can be used once all of it is written. While the handwriting loads, the page says so,
  and it says when it can't be loaded.
- A typed name can have Latin and Cyrillic letters. For any other, the page names the letters that
  it lacks and suggests to draw.
- The signature is dark blue ink with nothing behind it, and stays sharp at any size.
- **Add signature** uses the same one again. **New signature** makes another, such as for a second
  person or for initials. Those already on a page stay.

### Placing It

- A new signature appears in the middle of the part of the page that can be seen. People drag it,
  resize it at its corner, and remove it, with a mouse or by touch. It can't leave the page.
- The same can be done with buttons, or with the arrow, plus, minus and Delete keys.
- People can also pick a line of the page's text, such as "Signature:", to put it there. After each
  step, screen readers hear where it is and which text is next to it.
- **Add date** adds today's date in the same ink, written as is usual where the person is, or in one
  of four other ways.
- Any number of signatures and dates can go on any page.

### The Signed File

- **Sign PDF** makes the file, named after the original: `lease-signed.pdf`. People download it with
  a button. Any change after that takes the outdated result away.
- Signatures and dates are part of the page, not notes on top of it. Everything else stays as it was,
  including quality, links, bookmarks, forms, attachments and hidden layers.
- A form field with a background would cover a signature. One that is under a signature becomes a
  part of the page as it looks. The others can still be filled in.
- If signing fails, the page says so and keeps everything in place, so that people can try again.

### Privacy

- The file and the signature never leave the device. The signature isn't remembered: it is there for
  the next PDF, and gone once the page is closed or reloaded.
- What the page loads is the same for every PDF, so that the site learns nothing about what is in it.
  The first PDF therefore also loads fonts, character maps and decoders that it may not need, about
  1.5 MB. If that fails, the page tries again by itself for every PDF, and never because one needs it. After about ten minutes it stops, and offers everybody to try again. While a PDF waits for a part, the page says that fonts are loading.
- What people type stays on the device too. The first letter of a name, or a date, loads the whole
  handwriting font at once, whichever letters it has, so that the site learns nothing about the name.
  People who draw load none of it.
- There is no account, no watermark, and no limit on how often the tool is used.

## Limits

- The result is a picture of a signature, like one on paper. It isn't a certificate-based digital
  signature or a qualified electronic signature, and doesn't prove who signed. The page always says
  this.
- A PDF that already has a digital signature loses its validity. The page says this when one is
  opened. It also says when a PDF has a field for a digital signature, as this doesn't fill it in.
- A PDF can unlock features in Adobe Reader, such as saving a filled-in form. The change is likely
  to switch them off, so that the form can't be filled in or saved there anymore. The page says this
  when one is opened.
- A comment or a stamp that someone added on top of a page can cover a signature, and so can the box
  of an existing digital signature. The preview still shows the signature whole, so the page says
  which signatures and dates are under one, by the button that makes the file, until they are moved.
- A scan has no text, so its lines can't be picked. Dragging, buttons and keys still work.
- Screen readers don't announce the signature in the signed file.
- There is no set limit on file size, but a device with little memory may not manage very large files.

## Out of Scope

- **Digital signatures with a certificate.** They need an identity that someone has verified.
- **A photo of a signature.** It needs its background removed to look right. Drawing gives a better
  result.
- **Another day's date, and other text.** Filling in a form suits a tool of its own.
- **Asking others to sign.** It takes a server that stores the document.
- **Remembering the signature.** On a shared device, someone else could use it.
- **Unlocking PDFs.** This includes files that open without a password but restrict changes, as
  signing would override a restriction that their author set.
