# Compress Image

Makes JPG, PNG and WebP images smaller in file size, in the browser, at `/compress-image`.

## Problem

An upload form refuses a photo because it is over a limit, or a website loads slowly because of its
pictures. People want the same picture in a smaller file. Many sites that do this ask them to upload
private photos, limit how many they can do, or give little control over what is lost.

## Behavior

### Adding Images

- People drop images on **Choose images** or pick several at once, and can add more or remove some.
- A file that can't be used is named, with the reason, and the others stay. The reasons are that it
  isn't a JPG, PNG or WebP image, is animated, is damaged or too big for the device, or is already
  in the list, or that the browser blocks pages from reading images or is too old to work on them.
- If the tool itself can't be loaded, as without a connection, the page says that, keeps the list and
  offers to try again.
- What is in a file decides what it is, not its name. A JPG, PNG or WebP is taken whatever its
  ending. For any other picture, a PDF or text, the page says what it is and what its ending should
  be. It links to HEIC to JPG for a HEIC photo, and to Compress PDF for a PDF. Links open a new tab,
  so that the list stays.

### Compressing

- People choose how strongly to compress, for all images at once:
  - **Light** looks the same. Of a PNG, all that can be seen stays exactly as it was.
  - **Balanced**, the default, is hard to tell from the original.
  - **Strong** gives the smallest file. The loss may show.
  - **Size limit** takes a number in KB, for a form that sets one. Quality is lowered first. If that
    isn't enough, the image also gets fewer pixels, and the page says how many are left.
- Each image shows its size before and after, and how much smaller it is.
- An image stays in its format. A file never comes back larger, apart from a PNG or WebP that had to
  be turned: when compressing would save less than 5%, the picture is left as it is, and the page says
  so if nothing could be saved.
- A stronger setting never gives a larger file than a lighter one.
- Results can be downloaded one by one, or all in one ZIP. `photo.jpg` becomes
  `photo-compressed.jpg`. Two that would have the same name are told apart by a number.
- The page shows progress and stays responsive. Changing the setting ends the work and takes old
  results away. Adding or removing images also ends it, but finished ones stay.
- If an image fails, the page says which one and why: the file can no longer be read or has changed,
  part of the page didn't load, the browser is old or in Lockdown Mode and lacks something that the
  page needs, or it may be too big for the device. The others are still there, and
  people can try again.

### The Compressed Image

- Transparency stays. A photo taken with the phone on its side is upright, in every browser.
- A PNG or WebP that only says how to turn it, which not every browser follows, is always written anew
  to turn it. Its file can then be larger than the original, and the page says that it was turned.
- What is noted in the file is left out: where and when a photo was taken, with which device, and a
  video or second picture that a phone put in the same file. Colors stay, but not the name or serial
  number of the screen that they were made for.
- Data that a program left behind the pixels of a PNG is left out, and nothing else changes.
- Colors under see-through parts are taken out of a PNG, as they can be what somebody erased. They can
  still be in a WebP that is handed back as it came. The page says so and links to WebP to PNG.
- A PNG that is damaged is refused, as browsers show different parts of it. The same goes for a JPG or
  WebP if they show it in different ways.
- Any other damaged JPG or WebP that still opens may be one whose notes can't be taken out, so it isn't
  handed back as it is. Any smaller file is taken, if need be with a stronger setting than the one chosen. If there is none, it
  fails, and the page says why.
- A few PNGs say something about their colors or what is see-through that browsers don't agree on.
  Packing them more tightly would change the picture in one of them, so they aren't packed.
  If it is about what is see-through, they don't lose colors either at any of the three strengths, as
  that would fix for everybody what this browser shows. Only a size limit that they don't fit does that.

### Privacy

- Images never leave the device. They are gone from the page once it is closed or reloaded.
- With the first file that is added, the page loads all that it needs. What it asks the server for
  is the same whatever that file is or which setting is chosen, and whether it can be used.
- There is no account, no watermark, and no limit on how many images or how often.

## Limits

- An image that was compressed well before hardly gets smaller. The page says when that is so.
- PNG suits screenshots and graphics. A photo saved as PNG stays much larger than it would be as JPG,
  and has to lose many pixels to fit a small limit.
- With **Balanced** and **Strong**, a PNG is reduced to 256 colors, and **Strong** may use 128. That
  can show in soft gradients and small colored details. One that would lose too much, or that packs
  nearly as small with all its colors, as a soft shadow can, is only packed more tightly.
- A PNG with more than 16,777,216 pixels, such as one of 6000 × 4000, can't be reduced to a list of
  colors. **Balanced** and **Strong** then only pack it more tightly, as **Light** does, and all
  that can be seen stays. With **Size limit**, if packing isn't enough, it gets no more than that
  many pixels before its colors are reduced.
- A WebP that is written anew loses colors beyond the usual range of screens, and the page says so. JPGs
  and PNGs keep them.
- The extra brightness that phones store for HDR screens is always lost, and the page says so when a
  photo had it. A PNG that was made for HDR screens may look duller with fewer colors, which it says too.
- With **Balanced** and **Strong**, colored edges in a JPG get softer.
- A very large photo can take a minute, longer with a size limit, and may be too much for a phone
  with little memory. The page then says that it couldn't be compressed.
- How a JPG is turned is up to the browser. For a few files with unusual or damaged details, browsers
  disagree, and the result is then the way this one shows it.
- If the screen has a color profile, Firefox turns the colors of an image into those of the screen. The page
  gets around that, and reads them at most 2 of 255 off where nothing shows through. It can't if an image
  was made for HDR screens, or has a profile with tables, as some scanners write. Then it says that the
  colors may be a little off.

## Out of Scope

- **Other formats.** Turning a PNG into a JPG often saves the most, but changing the format is a job
  of its own.
- **Choosing the new width and height.** Resize Image does that.
- **Animated images.** Compressing them would leave only their first picture.
- **A quality slider and a preview.** Four settings are easier to choose from than a hundred, and the
  original is kept, so trying another one costs nothing.
- **Keeping metadata.** Most people don't know that it is there, and it can give away their home.
