# HEIC to PNG

Turns HEIC photos, such as those from an iPhone, into PNGs, in the browser, at `/heic-to-png`.

## Problem

Some programs take a PNG but no HEIC: image editors, design tools, print shops, app stores. Others who
search for this want to edit a photo and save it many times, and know that a JPG gets a little worse
with each save. The converters they find online want the photos uploaded, although they are private and
often say where they were taken.

## Behavior

### Adding Photos

- Before a file is added, the page says what a PNG is good for, and links to HEIC to JPG for when
  that suits better.
- People drop HEIC or HEIF files on **Choose HEIC photos**, or pick several at once. **Add more
  photos** takes more of them later.
- Each photo is converted as soon as it is added, one after another, in the order of the list. The
  page says which one is being converted, to screen readers too, shows progress and stays
  responsive. It says beforehand that the PNGs are several times larger.
- A photo that is removed is no longer converted, and its PNG is gone. The others stay.
- A file that can't be converted is named, with the reason, and the others stay. The reasons are
  that the file:
  - isn't a HEIC
  - has the same name and size as one in the list
  - is damaged, or only partly there, such as after a download that broke off
  - is a moving picture
  - is too big for the device
  - can't be read, or the converter didn't load
  - needs something that the browser lacks, as an old one or one in Lockdown Mode may
- What is in a file decides what it is, not its name. A HEIC photo is taken whatever its ending. For
  any other picture, a PDF or text, the page says what it is and what its ending should be. It links
  to JPG to PNG, WebP to PNG or PDF to JPG for what those take. Links open a new tab, so that the
  list stays.

### The PNGs

- One photo has a **Download PNG** button. With several, each has a link in its row, and **Download
  all as ZIP** puts them in one file, `png-photos.zip`.
- A PNG is called like its photo: `IMG_0001.HEIC` becomes `IMG_0001.png`. Two that would have the same
  name are told apart by a number.
- With 8 bits for each color, as most HEIC photos have, every pixel is exactly as the HEIC holds it.
  The finer steps of one with 10 or 12 bits are rounded, which the page says beforehand. The photo
  keeps its size in pixels, its colors and its transparency, and is upright.
- Every picture in a file with several becomes a PNG of its own, the main one first, and the page
  says so.
- When a photo states its colors in a way that can't be kept, the page names it and says that its PNG
  may look different.
- Colors under parts that are fully see-through are left out, as they can be what somebody erased, and
  so is the name or serial number of a screen that the colors were made for.
- The PNGs leave out when, where and with what a photo was taken. The page says so when a photo has
  such details. In the ZIP, a PNG is dated when the ZIP is made.

### Privacy

- Photos never leave the device. They are gone from the page once it is closed or reloaded.
- With the first file that is added, the page loads all that it needs. What it asks the server for
  is the same whatever that file is, and whether it can be used.
- There is no account, no watermark and no limit on how many photos are converted.

## Limits

- A PNG is several times larger than its HEIC: a photo of 12 megapixels often takes more than 15 MB.
  It can't look better than the HEIC either. For sending or posting a photo, HEIC to JPG suits better.
- Large photos take several seconds each, as every pixel is written.
- The first photo takes longer, as the converter, about 1.5 MB, is loaded with it.
- Photos made for HDR screens may look duller. The page says so for those that only exist in HDR. The
  extra brightness that iPhones store next to a normal photo is left out.
- The video of a Live Photo isn't part of its HEIC, so it isn't converted.
- There is no set limit on size. A device with little memory may not manage the largest photos.

## Out of Scope

- **Keeping the date, location and camera.** Few programs look for them in a PNG. HEIC to JPG can keep
  them.
- **HEIC to JPG**, which is a tool of its own, for smaller files that open anywhere.
- **JPG to PNG**, which is a tool of its own.
- **Making the PNGs smaller.** Compress PNG does that.
- **AVIF**, which is built like HEIC but is a format of its own.
