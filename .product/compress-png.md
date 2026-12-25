# Compress PNG

Makes PNG images smaller in file size, in the browser, at `/compress-png`.

## Problem

Screenshots, logos and graphics for a website are PNGs, and larger than they need to be. People want them
smaller, still see-through, and as sharp as before. A PNG has no quality to turn down as a JPG has, which
few tools explain, so people don't know what they are giving up. Many sites also want an upload.

## Behavior

### Adding Images

- Before a file is added, the page says what each setting is good for, and links to PNG to JPG for
  when that suits better.
- People drop PNGs on **Choose PNG images** or pick several at once, and can add more or remove some.
- A file that can't be used is named, with the reason, and the others stay. The reasons are that it
  isn't a PNG, is animated, is damaged or too big for the device, or is already in the list, or that
  the browser blocks pages from reading images or is too old to work on them.
- If the tool itself can't be loaded, as without a connection, the page says that, keeps the list and
  offers to try again.
- What is in a file decides what it is, not its name. A PNG is taken whatever its ending. For any
  other picture, a PDF or text, the page says what it is and what its ending should be. It links to
  Compress JPG, Compress Image for a WebP, HEIC to JPG for a photo that would only grow as a PNG, or
  Compress PDF. Links open a new tab, so that the list stays.

### Compressing

- A PNG gets smaller in two ways: by packing the same pixels more tightly, and by using fewer colors.
  People choose, for all images at once:
  - **Lossless** only packs. Everything that can be seen stays exactly as before.
  - **Balanced**, the default, also reduces the image to at most 256 colors.
  - **Strong** tries 128 colors too, and takes the smaller file.
  - **Size limit** takes a number in KB, 500 to start with. The image is packed first, then gets fewer
    colors. If that isn't enough, it also gets fewer pixels, and the page says how many are left.
- Colors are only given up when that makes the file at least 5% smaller and the image still looks like
  itself. Otherwise the image is only packed, and the page says that everything one can see is kept.
- Each image shows its size before and after, and how much smaller it is. A file never comes back
  larger, apart from one that had to be turned.
- A stronger setting never gives a larger file than a lighter one.
- Results can be downloaded one by one, or all in one ZIP, `compressed-pngs.zip`. `logo.png` becomes
  `logo-compressed.png`. Two that would have the same name are told apart by a number.
- The page shows progress and stays responsive. Changing the setting ends the work and takes old
  results away. Adding or removing images also ends it, but finished ones stay.
- If an image fails, the page says which one and why, the others are still there, and people can try
  again.

### The Compressed Image

- Transparency stays, also where an image is only partly see-through.
- What is noted in the file is left out, such as the program it was made with.
- Its colors stay, also strong ones that only some screens show, as in a PNG in Display P3.
- Its colors don't bring along the name or serial number of the screen that they were made for.
- Colors under see-through parts are taken out, as they can be what somebody erased. Data that a program
  left behind the pixels is left out too.
- A PNG that is damaged is refused, as browsers show different parts of it.
- A few PNGs say something about their colors or what is see-through that browsers don't agree on. They
  aren't packed, as that would change the picture in one of them. If it is about what is see-through,
  they only lose colors for a size limit that they don't fit.
- A PNG that only says how to turn it, which not every browser follows, is written anew, upright. Its
  file can then be larger than the original, and the page says that it was turned.

### Privacy

- Images never leave the device. They are gone from the page once it is closed or reloaded.
- With the first file that is added, the page loads all that it needs. What it asks the server for
  is the same whatever that file is or which setting is chosen, and whether it can be used.
- There is no account, no watermark, and no limit on how many images or how often.

## Limits

- With fewer colors, soft gradients can show bands or grain, and small colored details can shift.
- A photo saved as PNG stays much larger than it would be as JPG, and has to lose many pixels to fit a
  small limit.
- An image that was packed well before hardly gets smaller. The page says when that is so.
- A PNG with more than 16,777,216 pixels, such as one of 6000 × 4000, can't be reduced to a list of
  colors. It is only packed, and the page says why. With **Size limit**, if packing isn't enough, it
  gets no more than that many pixels before its colors are reduced.
- An HDR image that gets fewer colors may look duller. The page says so.
- Safari's engine on Linux leaves out some ways in which a PNG states its colors. There they can change
  when a PNG gets fewer of them.
- A very large image can take a minute, longer with a size limit, and may be too much for a phone with
  little memory. The page then says that it couldn't be compressed.
- If the screen has a color profile, Firefox turns the colors of an image into those of the screen. The page
  gets around that, and reads them at most 2 of 255 off where nothing shows through. It can't if an image
  was made for HDR screens, or has a profile with tables, as some scanners write. Then it says that the
  colors may be a little off.

## Out of Scope

- **JPG and WebP.** Compress JPG and Compress Image take them.
- **Changing the format.** For a photo that saves the most, and PNG to JPG does it.
- **Choosing the number of colors.** Four settings are easier to choose from, and the original is kept,
  so trying another one costs nothing.
- **Choosing the new width and height.** Resize Image does that.
- **Animated PNGs.** Compressing them would leave only their first picture.
