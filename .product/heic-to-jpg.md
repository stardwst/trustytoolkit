# HEIC to JPG

Turns HEIC photos, such as those from an iPhone, into JPGs, in the browser, at `/heic-to-jpg`.

## Problem

iPhones save photos as HEIC. Many computers, websites and forms don't take that, so people find out
that they can't open or send a photo just when they need it. The converters they find online want the
photos uploaded, although they are private and often say where they were taken.

## Behavior

### Adding Photos

- People drop HEIC or HEIF files on **Choose HEIC photos**, or pick several at once. **Add more
  photos** takes more of them later.
- Each photo is converted as soon as it is added, one after another, in the order of the list. The
  page says which one is being converted, to screen readers too, shows progress and stays
  responsive.
- A photo that is removed is no longer converted, and its JPG is gone. The others stay.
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
  to PNG to JPG, WebP to JPG or PDF to JPG for what those take. Links open a new tab, so that the
  list stays.

### The JPGs

- One photo has a **Download JPG** button. With several, each has a link in its row, and **Download
  all as ZIP** puts them in one file, `jpg-photos.zip`.
- A JPG is called like its photo: `IMG_0001.HEIC` becomes `IMG_0001.jpg`. Two that would have the same
  name are told apart by a number.
- The photo keeps its size in pixels and its colors, and is upright. When a photo states its colors
  in a way that can't be kept, the page names it and says that its JPG may look different.
- The quality is high enough that a difference is hard to see. There is no setting for it.
- Every picture in a file with several becomes a JPG of its own, the main one first, and the page
  says so.
- See-through areas, which are rare in photos, turn white, and the page says so.

### Date, Location and Camera

- The JPGs leave out when, where and with what a photo was taken, so that nobody shares it by
  accident. Its colors stay, but not the name or serial number of a screen that they were made for.
- **Keep the date, location and camera details in the JPGs** puts them back in. It appears when a
  photo has them, and works at once, without converting again. A photo whose details are too large
  for a JPG to hold is named, as its JPG doesn't have them.
- In the ZIP, a JPG is dated when the ZIP is made, as a photo's file date is often when it was taken.
  With the details kept, a JPG that has them gets its photo's file date.

### Privacy

- Photos never leave the device. They are gone from the page once it is closed or reloaded.
- With the first file that is added, the page loads all that it needs. What it asks the server for
  is the same whatever that file is, and whether it can be used.
- There is no account, no watermark and no limit on how many photos are converted.

## Limits

- A JPG is often larger than its HEIC, as it is an older format.
- The first photo takes longer, as the converter, about 1.5 MB, is loaded with it.
- Photos made for HDR screens may look duller. The page says so for those that only exist in HDR. The
  extra brightness that iPhones store next to a normal photo is left out.
- The video of a Live Photo isn't part of its HEIC, so it isn't converted.
- There is no set limit on size. A device with little memory, or an iPhone with an older iOS, may not
  manage the largest photos.
- Details other than Exif, such as captions that an app added, aren't kept.
- A JPG can hold up to 64 KB of Exif. Larger details are left out whole.
- Colors stated as numbers without a color profile are kept for the common kinds, such as Display P3
  and BT.2020. For others, such as logarithmic curves, the page says that the JPG may look different.
- Some browsers hide what a page draws, to stop fingerprinting, such as Firefox set to resist it.
  There the JPGs are made another way, which takes longer and more memory.

## Out of Scope

- **Other formats**, such as HEIC to PNG or PDF. Each suits a tool of its own.
- **Making photos smaller**, by quality or size. Tools of their own do that.
- **Editing details**, such as keeping the date without the location.
- **AVIF**, which is built like HEIC but is a format of its own.
