# JPG to PNG

Turns JPG photos into PNGs, in the browser, at `/jpg-to-png`.

## Problem

Some apps, shops and forms only take a PNG. Others who search for this go on working with a picture, and
know that a JPG gets a little worse each time it is saved. Many also hope that a PNG looks better, or
that the background becomes see-through, and no converter tells them that it doesn't. Most want an upload
as well.

## Behavior

### Adding Photos

- Before a file is added, the page says what a PNG is good for, and links to Compress JPG for when
  that suits better.
- People drop JPGs on **Choose JPG photos**, or pick several at once. **Add more photos** takes more
  of them later.
- Each photo is converted as soon as it is added, one after another, in the order of the list. The
  page shows progress and stays responsive. Screen readers are told which one is being converted.
- While people work, the page says that a PNG is larger and looks no better than the JPG.
- A photo that is removed is no longer converted, and its PNG is gone. The others stay.
- A file that can't be converted is named, with the reason, and the others stay. The reasons are
  that the file:
  - isn't a JPG
  - has the same name and size as one in the list
  - is damaged, or only partly there, or is made for printing, with four inks (CMYK)
  - is too big for the device
  - can't be read, or the converter didn't load
  - needs something that the browser lacks, as an old one or one in Lockdown Mode may
- What is in a file decides what it is, not its name. A JPG is taken whatever its ending. For any
  other picture, a PDF or text, the page says what it is and what its ending should be. It links to
  WebP to PNG, HEIC to PNG or PDF to JPG for what those take. Links open a new tab, so that the list
  stays.

### The PNGs

- One photo has a **Download PNG** button. With several, each has a link in its row, and **Download
  all as ZIP** puts them in one file, `png-photos.zip`.
- A PNG is called like its photo: `beach.jpg` becomes `beach.png`. Two that would have the same name are
  told apart by a number.
- The PNG has every pixel that the JPG holds, its size and its color profile, and is upright when the
  phone was held on its side. Saving it again as a PNG costs nothing further.
- The color profile is kept without the name or serial number of the screen that it was made for. The
  page says so if one is damaged, as the photo may then look different.
- Where, when and with which camera a photo was taken isn't copied. The page says so when a photo has
  such details. In the ZIP, a PNG is dated when the ZIP is made.

### Privacy

- Photos never leave the device. They are gone from the page once it is closed or reloaded.
- With the first file that is added, the page loads all that it needs. What it asks the server for
  is the same whatever that file is, and whether it can be used.
- There is no account, no watermark and no limit on how many photos are converted.

## Limits

- A PNG is several times larger than its JPG, and can't bring back what the JPG had already lost: blocks
  and smudges stay. The page says both. For sending or posting a photo, the JPG suits better.
- The background doesn't become see-through. A PNG only can be, and nothing in a JPG says what the
  background is.
- Rare kinds of JPG aren't converted: those for printing, in CMYK, with 12 bits, or saved without loss.
  The page says that it is a rare kind.
- Large photos take several seconds each, as every pixel is written.
- Photos with more than 100 million pixels are refused. A device with little memory may not manage
  somewhat smaller ones either.

## Out of Scope

- **Removing the background**, which is another job.
- **Keeping the date, location and camera.** Few programs look for them in a PNG.
- **PNG to JPG**, which is a tool of its own.
- **Making the PNGs smaller.** Compress PNG does that.
