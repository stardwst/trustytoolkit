# PNG to PDF

Turns PNG images into one PDF with an image on each page, in the browser, at `/png-to-pdf`.

## Problem

PNGs are what a computer makes: screenshots of a chat, a receipt or a ticket, scans, charts, exported
designs. People have to hand several of them in as one PDF. Their letters are small and sharp, and many
converters turn the images into JPGs on the way, which leaves smudges around the text. Free tools online
also ask people to upload what is on their screen.

## Behavior

### Adding Images

- Before a file is added, the page says what a PDF is good for, and links to JPG to PDF for when
  that suits better.
- People drop PNGs on **Choose PNG images** or pick several at once, and add more with **Add more PNG
  images**.
- Each image is listed with a small picture, its name and its size, in the order of the pages.
  People can move it up or down, with a mouse, by touch or with a keyboard, and can remove it.
- Each file is checked as it is added. One that can't be used is named, with the reason, and the
  others stay in the list. The reasons are that the file:
  - isn't a PNG
  - is damaged, or has more than 100 million pixels
  - can't be read, as the browser is too old
  - has the same name and size as one in the list, or can't be read
- If the tool itself can't be loaded, as without a connection, the page says that, keeps the list and
  offers to try again.
- What is in a file decides what it is, not its name. A PNG is taken whatever its ending. For any
  other picture, a PDF or text, the page says what it is and what its ending should be. It links to
  JPG to PDF for a JPG or WebP, which puts all three into one PDF, to HEIC to PNG for a HEIC photo,
  and to Merge PDF for a PDF. Links open a new tab, so that the list stays.

### Choosing Pages

- By default each page has the shape of its image, with nothing around it, so that a tall screenshot
  isn't cut or shrunk. It is as large as the image is on a screen, and its shorter side is at most as
  wide as an A4 sheet.
- For **A4** or **US Letter**, people can choose portrait or landscape, or let each page suit its
  image, which is the default. They can also leave a white margin of half an inch.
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

- No PNG is turned into a JPG. Most without transparency go in as they are. Any other is stored pixel for
  pixel, on white where it was see-through.
- The colors look as they do in a browser, however the PNG states them: as a profile, in numbers or as a
  brightness curve.
- An image that says how to turn it is upright, in every browser.
- Notes saved in a PNG, such as a program's name, stay out of the PDF, and so does the name or serial
  number of the screen that its colors are for.
- A PNG whose pixels are damaged is refused, as browsers show different parts of it. One with something
  else in it that can't be accounted for is drawn anew, and the page names it and says that it is damaged.

### Privacy

- Images never leave the device. They are gone from the page once it is closed or reloaded.
- With the first file that is added, the page loads all that it needs. What it asks the server for
  is the same whatever that file is, and whether it can be used.
- There is no account, no watermark, and no limit on how many images there are.

## Limits

- What is see-through becomes white, as paper is. The page says so when an image has such parts, as
  screenshots of windows with round corners do. White drawings on a see-through ground can't be seen.
- A photo saved as PNG makes a large PDF, as nothing is thrown away.
- An image with 16 bits for each color gets 8 if its pixels have to be stored anew.
- An HDR image can look duller. The page says so, by name.
- Text in a screenshot stays a picture, which can't be searched or copied.
- Of an animated PNG, only a still picture is shown, and the page says so.
- A very tall screenshot becomes a very tall page, or a narrow strip on paper. It isn't cut into pages.
- Images move one step at a time, which is slow in a long list.
- There is no set limit on size, but a device with little memory may not manage very large images.
- If the screen has a color profile, Firefox turns the colors of an image that it draws into those of the
  screen. That can concern a PNG that is drawn anew. The page gets around it, unless the image was made for
  HDR screens or has a profile with tables, as some scanners write. Then it names the file and says that the
  colors may be a little off.

## Out of Scope

- **JPG and WebP.** JPG to PDF takes them, and PNGs along with them.
- **Cutting a long screenshot into pages**, which is another job.
- **Several images on a page.** That is a collage.
- **Making the PDF smaller.** Compress PDF does that.
- **PDF to PNG**, the way back.
