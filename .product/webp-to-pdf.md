# WebP to PDF

Turns WebP images into one PDF with an image on each page, in the browser, at `/webp-to-pdf`.

## Problem

Pictures saved from a website are often WebP: product photos, recipes, plans, pages of a comic. Office
programs, print shops and upload forms often don't take that, but nearly all take a PDF. People find that
out when they try to print or send the pictures, and most tools that help want them uploaded.

## Behavior

### Adding Images

- Before a file is added, the page says what a PDF is good for, and links to WebP to JPG for when
  that suits better.
- People drop WebP images on **Choose WebP images** or pick several at once, and add more with **Add
  more WebP images**.
- Each image is listed with a small picture, its name and its size, in the order of the pages.
  People can move it up or down, with a mouse, by touch or with a keyboard, and can remove it.
- Each file is checked as it is added. One that can't be used is named, with the reason, and the
  others stay in the list. The reasons are that the file:
  - isn't a WebP image
  - is damaged
  - can't be drawn, as the browser blocks that or is too old to do it. Every WebP needs it
  - has the same name and size as one in the list, or can't be read
- If the tool itself can't be loaded, as without a connection, the page says that, keeps the list and
  offers to try again.
- What is in a file decides what it is, not its name. A WebP is taken whatever its ending. For any
  other picture, a PDF or text, the page says what it is and what its ending should be. It links to
  JPG to PDF for a JPG or PNG, which puts all three into one PDF, to HEIC to JPG for a HEIC photo,
  whose JPG that tool takes, and to Merge PDF for a PDF. Links open a new tab, so that the list
  stays.

### Choosing Pages

- By default each page has the shape of its image, with nothing around it. It is as large as the
  image is on a screen, and its shorter side is at most as wide as an A4 sheet.
- For **A4** or **US Letter**, which suit printing, people can choose portrait or landscape, or let each
  page suit its image, which is the default. They can also leave a white margin of half an inch, as
  most printers can't print up to the edge.
- On paper the whole image is shown in the middle of the page, as large as fits. A small image isn't
  blown up until it looks coarse.

### Creating the PDF

- **Create PDF** works with one image or more, once they are checked. The page shows progress and
  stays responsive.
- A single image gives its name to the PDF. Several become `images.pdf`.
- Changing the list or the pages ends work that is going on and takes an old result away.
- If it fails, the page says so and keeps the list, so that people can try again. It says when that
  is because the browser lacks something, as an old one may.

### The PDF

- A PDF can't hold WebP. A graphic that was saved without loss, such as a logo, keeps every pixel. A
  photo is saved again as a JPG of high quality.
- An image that says how to turn it is upright, in every browser.
- Notes saved in an image, such as where a photo was taken, stay out of the PDF.

### Privacy

- Images never leave the device. They are gone from the page once it is closed or reloaded.
- With the first file that is added, the page loads all that it needs. What it asks the server for
  is the same whatever that file is, and whether it can be used.
- There is no account, no watermark, and no limit on how many images there are.

## Limits

- The PDF is usually larger than the WebP images, as WebP packs pictures more tightly than a PDF can.
- Images on websites are often small. They look coarse on a full sheet, so they aren't blown up to fill
  one.
- What is see-through becomes white, as paper is. The page says so when an image has such parts.
- Only the first picture of an animated WebP is shown, and the page says so.
- Colors beyond the usual range of screens may be lost.
- Images move one step at a time, which is slow in a long list.
- There is no set limit on size, but a device with little memory may not manage very large images.
- If the screen has a color profile, Firefox turns the colors of an image into those of the screen. The page
  gets around that, and reads them at most 2 of 255 off where nothing shows through. It can't if an image was made for HDR screens, or
  has a profile with tables, as some scanners write. Then it names the file and says that
  the colors may be a little off.

## Out of Scope

- **JPG and PNG.** JPG to PDF takes them, and WebP images along with them.
- **Every picture of an animation** on a page of its own.
- **WebP to JPG or PNG.** Tools of their own do that.
- **Making the PDF smaller.** Compress PDF does that.
