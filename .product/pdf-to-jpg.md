# PDF to JPG

Turns every page of a PDF into a JPG image, in the browser, at `/pdf-to-jpg`.

## Problem

Some places take pictures but no PDFs: a form that wants a photo of a document, a chat, a slide, a
social network. People then take screenshots, which are blurry and cut off, or upload a private
document to a site they don't know.

## Behavior

### Adding a File

- People drop a PDF on **Choose a PDF file** or pick one. It is listed with its size and the number of
  its pages. Choosing another replaces it, also one with the same name and size.
- The file is checked as it is added. One that can't be used is named, with the reason:
  - it isn't a PDF, or is damaged
  - it is protected with a password or a certificate, or its author doesn't allow copying from it
  - it is a form that only Adobe Reader can show
  - it is a portfolio, a cover page around other files
  - the browser keeps pages from making images, so the result would be noise, or is too old to make
    them

### Converting

- People choose between **normal** quality, 150 dots per inch, which is easy to read on a screen, and
  **high**, 300, for printing. Normal is the default.
- The page shows progress and stays responsive while it works, also with hundreds of pages.
- Changing the file or the quality ends work that is going on and takes old images away.
- If it fails, the page says so and keeps the file, so that people can try again. That includes a lost
  connection: some files need a font, a character map or a decoder from the site, and an image never
  comes out with something missing because of that. A browser that is too old for such a part is named
  as the reason.
- If a page can't be drawn, the page says which one, and no images are made.
- If the tool itself can't be loaded, as without a connection, it says that, keeps the file and offers
  to try again.

### The Images

- Every page becomes one image, the way a PDF reader shows it: turned the right way, on white, with
  comments and what was filled into a form. Colors follow the file's color profiles, so those of a
  wide-gamut photo are right on an ordinary screen.
- One page is downloaded as a JPG. For several, there is one ZIP with all of them, and a small picture
  of each page that downloads only that page.
- Images are named after the file and the page, as in `offer-01.jpg`, so that a folder keeps them in
  order. They print at the size of their page.

### Privacy

- The file never leaves the device, and neither do the images. They are gone from the page once it is
  closed or reloaded.
- What the page loads is the same for every PDF, so that the site learns nothing about what is in it.
  The first PDF therefore also loads fonts, character maps and decoders that it may not need, about
  1.5 MB. If that fails, the page tries again by itself for every PDF, and never because one needs it. After about ten minutes it stops, and offers everybody to try again. While a PDF waits for a part, the page says that fonts are loading.
- There is no account, no watermark, and no limit on how often the tool is used.

## Limits

- A very large page, such as a poster, gets fewer dots per inch than people picked, up to 16 million
  dots in all. The page says so when it happens.
- Text becomes part of the picture. It can't be searched, copied or enlarged without getting blurry.
- Where a PDF doesn't bring its own fonts, similar ones are used, so letters may look a little
  different. The one for Arial and Helvetica has no non-breaking hyphen, so that is left blank.
- Layers that are hidden in the PDF stay hidden.
- There is no set limit on size, but a device with little memory may not manage very large files.
- It hasn't been tried in Safari itself, only in a browser with the same engine. That one used to crash
  the tab now and then when somebody left the page after converting a PDF. The tool now avoids what set
  it off, but whether Safari ever crashed, or no longer does, is unproven.

## Out of Scope

- **Taking the pictures out of a PDF.** People who want the original photos in a document, not its
  pages, need a tool that does that.
- **Choosing pages first.** Every page can be downloaded by itself afterwards.
- **PNG and other formats.** They suit tools of their own.
- **Unlocking PDFs.** That would undo what the author of the file decided.
