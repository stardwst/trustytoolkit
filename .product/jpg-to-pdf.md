# JPG to PDF

Turns images into one PDF with an image on each page, in the browser, at `/jpg-to-pdf`.

## Problem

People are asked for a PDF when what they have is photos: an ID, a signed page, receipts, homework.
Most of these come from a phone, are large, and show things that are nobody else's business. Free
tools online ask people to upload them, and many make the photos blurry or add a watermark.

## Behavior

### Adding Images

- People drop images on **Choose images** or pick several at once, and add more with **Add more
  images**. JPG, PNG and WebP work.
- Each image is listed with a small picture, its name and its size, in the order of the pages.
  People can move it up or down, with a mouse, by touch or with a keyboard, and can remove it.
- If the tool itself can't be loaded, as without a connection, the page says that, keeps the list and
  offers to try again.
- Each file is checked as it is added. One that can't be used is named, with the reason, and the
  others stay in the list. The reasons are that the file:
  - isn't a JPG, PNG or WebP image
  - is damaged
  - has to be drawn anew, which the browser blocks or is too old to do. Every WebP
    needs that, a JPG or PNG hardly ever
  - has the same name and size as one in the list
- What is in a file decides what it is, not its name. A JPG, PNG or WebP is taken whatever its
  ending. For any other picture, a PDF or text, the page says what it is and what its ending should
  be. It links to HEIC to JPG for a HEIC photo, and to Merge PDF for a PDF. Links open a new tab, so
  that the list stays.

### Choosing Pages

- By default each page has the shape of its image, with nothing around it. It is as large as the
  image is on a screen, and its shorter side is at most as wide as an A4 sheet.
- For **A4** or **US Letter**, people can choose portrait or landscape, or let each page suit its
  image, which is the default. They can also leave a white margin of half an inch, as most printers
  can't print up to the edge.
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

- Photos are upright, the way they were taken, in every browser and for every kind of image.
- A JPG goes in as it is, so it loses no quality and keeps its colors. So does a PNG.
- Where and with which camera a photo was taken stays out of the PDF. So does the short video that
  some phones add to a photo, and the name or serial number of the screen that its colors are for.
- A JPG or PNG with something in it that can't be accounted for is drawn anew, so that nothing hidden
  gets into the PDF. A JPG then loses a little quality, and the page names the file and says that it is
  damaged. Data that a program left behind the pixels of a PNG is only left out.
- A PNG whose pixels are damaged is refused, as browsers show different parts of it.

### Privacy

- Images never leave the device. They are gone from the page once it is closed or reloaded.
- With the first file that is added, the page loads all that it needs. What it asks the server for
  is the same whatever that file is, and whether it can be used.
- There is no account, no watermark, and no limit on how many images there are.

## Limits

- What is see-through in an image becomes white, as paper is. The small picture shows it.
- A PNG with more than 100 million pixels is refused. One with 16 bits for each color gets 8 if it is
  see-through or has a brightness curve of its own. One made for HDR screens can look duller, which the
  page says.
- A PDF can't hold WebP, so a WebP photo is saved again as a JPG of high quality.
- The extra brightness that phones store for HDR screens isn't in the PDF, as a page can't hold it.
- Text in a photo stays a picture, which can't be searched or copied.
- An animated image becomes a still one.
- Images move one step at a time, which is slow in a long list.
- There is no set limit on size, but a device with little memory may not manage very large images.
- An image whose file says how to turn it in an unusual or damaged way can be turned in the PDF and not in
  the small picture on the page, or the other way around, as the browser draws that one.
- If the screen has a color profile, Firefox turns the colors of an image that it draws into those of the
  screen. That can concern a WebP image, or a damaged JPG or PNG. The page gets around it, unless the image was made for
  HDR screens or has a profile with tables, as some scanners write. Then it names the file and says that the
  colors may be a little off.

## Out of Scope

- **HEIC photos.** Converting them needs a large decoder, and suits a tool of its own. An iPhone
  usually hands over a JPG by itself when a page asks for one.
- **Cropping, straightening and cleaning up scans.** The tool leaves an image as it is.
- **Several images on a page.** That is a collage, which is another job.
- **Making the PDF smaller.** Keeping the quality is the point here. Compressing suits a tool of its
  own.
