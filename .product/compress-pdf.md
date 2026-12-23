# Compress PDF

Makes a PDF file smaller, in the browser, at `/compress-pdf`.

## Problem

A PDF is too big to email, or an upload form turns it away. That mostly happens to scans, phone
photos of documents and slides, whose pictures hold far more detail than anyone will see. People need
a clearly smaller file that still reads well, right now, and once. The files are often private, and
most sites that do this ask people to upload them, or limit how much they can do for free.

## Behavior

### Adding a File

- People drop a PDF on **Choose a PDF file** or pick one. The illustration gives way to the file, with
  its name and size. **Choose another PDF** replaces it, and removing it restores the initial view.
- The first file makes the page download the program that does the work, about 5 MB. The page says so
  while it lasts. If the download fails, the page says that too, and the file stays for another try.
  That try looks at the file first. If there is something to warn about, it says so and waits for
  another press of **Compress PDF**.
- An old browser, or one in Lockdown Mode, may lack something that the page needs. The page then
  says so, and what people can do.
- A file that can't be used is named, with the reason: it isn't a PDF, is damaged, is protected with
  a password, or can't be read.
- A file counts as damaged when something that a page needs can't be read, such as its text, a font
  or a picture, even if the file opens elsewhere. So does one that was cut off.

### Compressing

- People choose how small the file should get. **Balanced** is hard to tell from the original.
  **Smallest** goes further, and photos and scans lose some detail.
- The page shows progress and stays responsive while it works.
- The page then says how big the file was, how big it is now, and how much smaller that is in
  percent. People download it with a button, under the original's name with `-compressed` added.
- If the file can't be made clearly smaller, by at least 2%, the page says so and offers no download.
  After **Balanced**, it suggests **Smallest**.
- Choosing another strength or file ends the work that is going on and takes an old result away.
- If compressing fails, the page says so and keeps the file, so that people can try again.

### The Compressed File

- Nothing that could be read in the original is left out. The page checks that each page of the
  result still has what it had, and offers no download otherwise.
- Text stays text: sharp, selectable and searchable. Pages are never turned into pictures.
- Links, bookmarks, forms and what was filled into them, layers, attachments and the structure for
  screen readers stay as they were.
- Photos and scans get the detail that their size on the page calls for: 150 pixels per inch with
  **Balanced**, 110 with **Smallest**. A picture used more than once gets what its largest use calls
  for, also one that is on a layer that is off, or in a note that is hidden or only printed. Drawings
  and screenshots with few colors stay sharp. A picture that wouldn't get clearly smaller is left
  alone.

### Privacy

- Files never leave the device. They are gone from the page once it is closed or reloaded.
- People can read how local processing works, and what the page downloads, from the privacy button or
  footer.
- There is no account, no watermark, and no limit on how often the tool is used.

## Limits

- How much is saved depends on what is in the file. Scans, photos and slides often shrink to a tenth
  or less. Documents that are mostly text or forms usually lose 10 to 40%. Black and white scans and
  files that were compressed before may not get smaller, and the page then says so.
- What was made for a printing press is meant for a screen afterwards: its photos change from four
  inks to the three colors of a screen. Their colors can shift slightly on the way, mostly greens and
  oranges, and a print shop may not want them. The page says this when a file has such pictures.
- A digital signature is no longer valid, because compressing changes the document. The page says
  this when the file is signed.
- A file that promises to follow an archiving standard, such as PDF/A, may no longer do so.
- Large scans take a while: about a second for each page on a computer, and longer on a phone. There
  is no set limit on file size, but a device with little memory may not manage very large files. The
  page then says that the file couldn't be compressed.

## Out of Scope

- **Several files at once.** People come with the one file that was turned away.
- **A target size.** Aiming at "under 2 MB" takes many attempts at compressing the same file, which is
  slow on a phone. Two strengths and the size of the result answer the same question.
- **Unlocking PDFs.** This includes files that open without a password but restrict changes, as
  compressing would remove a restriction that their author set.
- **Leaving out fonts, links or notes.** They save little, and people would miss them.
- **Images.** Making a photo smaller suits a tool of its own.
