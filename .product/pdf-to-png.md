# PDF to PNG

Turns every page of a PDF into a PNG image, in the browser, at `/pdf-to-png`.

## Problem

People need a page as a picture with sharp letters and lines: a diagram for a slide, a form for a
website, a logo that came as a PDF. JPG blurs edges and always has a background, so a logo sits in a
white box. Screenshots are cut off, and free tools online ask people to upload the document.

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

- People choose the size of the images: **normal**, 150 dots per inch, which is easy to read on a
  screen, or **large**, 300, for printing. Normal is the default.
- They also choose the background: **white**, as on paper, or **transparent**, which lets show through
  what is behind the image. White is the default.
- The page shows progress and stays responsive while it works, also with hundreds of pages.
- Changing the file, the size or the background ends work that is going on and takes old images away.
- If it fails, the page says so and keeps the file, so that people can try again. An image never comes
  out with something missing or with the wrong colors because a part of the tool didn't load.
- If a page can't be drawn, the page says which one, and no images are made.
- If the tool itself can't be loaded, as without a connection, it says that, keeps the file and offers
  to try again.

### The Images

- Every page becomes one image, the way a PDF reader shows it: turned the right way, with comments and
  what was filled into a form. Colors follow the file's color profiles. Nothing is lost when the image
  is saved, as PNG keeps every dot as it was drawn. The edges of letters are shades of their color, the
  same on every computer.
- With a transparent background, only what the page draws is there. The small pictures on the page
  show a checkered pattern where an image is see-through.
- One page is downloaded as a PNG. For several, there is one ZIP with all of them, and a small picture
  of each page that downloads only that page.
- Images are named after the file and the page, as in `offer-01.png`, so that a folder keeps them in
  order. They print at the size of their page.
- Besides the picture, an image only says how many dots per inch it has. What a browser adds is taken
  out, such as a code by Firefox that would be the same in all images until it is closed.

### Privacy

- The file never leaves the device, and neither do the images. They are gone from the page once it is
  closed or reloaded.
- There is no account, no watermark, and no limit on how often the tool is used.

## Limits

- Scans and photos make very large files, often several times the size of a JPG that looks the same.
  The page says so next to the choice of size, and names PDF to JPG.
- Many PDFs draw their own white background, as scans and most slides do. It is a part of the page, so
  it stays with a transparent background too.
- Where a page mixes colors with what is behind them, as some highlights and shadows do, a transparent
  image can look different from the page.
- A very large page, such as a poster, gets fewer dots per inch than people picked, up to 16 million
  dots in all. The page says so when it happens.
- Text becomes part of the picture. It can't be searched, copied or enlarged without getting blurry.
- Where a PDF doesn't bring its own fonts, similar ones are used, so letters may look a little
  different.
- Layers that are hidden in the PDF stay hidden.
- There is no set limit on size, but a device with little memory may not manage very large files.

## Out of Scope

- **Taking the pictures out of a PDF.** People who want the original photos in a document, not its
  pages, need a tool that does that.
- **Removing a background.** A white area that the page draws can't be told from one that belongs to
  a picture.
- **Choosing pages first.** Every page can be downloaded by itself afterwards.
- **JPG and other formats.** PDF to JPG makes smaller files for photos and scans.
- **Drawings that stay sharp at any size.** That needs a format such as SVG, and a tool of its own.
- **Unlocking PDFs.** That would undo what the author of the file decided.
