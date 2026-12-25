# Resize Image

Changes the width and height of JPG, PNG and WebP images, in the browser, at `/resize-image`.

## Problem

A form asks for a photo of a certain width, a profile picture has a maximum size, or a photo from a
phone is far larger than an email needs. People do this rarely and have no program for it at hand.
Many sites that offer it want the photo uploaded first.

## Behavior

### Adding Images

- People drop images on **Choose images** or pick several at once, and can add more or remove some.
- Each image shows its width and height as people see it, also if the phone was held on its side.
- A file that can't be used is named, with the reason, and the others stay. The reasons are that it
  isn't a JPG, PNG or WebP image, is animated, is damaged or too big for the device, or is already in
  the list, or that the browser blocks pages from reading images or is too old to work on them.
- If the tool itself can't be loaded, as without a connection, the page says that, keeps the list and
  offers to try again.
- What is in a file decides what it is, not its name. A JPG, PNG or WebP is taken whatever its
  ending. For any other picture, a PDF or text, the page says what it is and what its ending should
  be. It links to HEIC to JPG for a HEIC photo, and to PDF to JPG for a PDF. Links open a new tab,
  so that the list stays.

### Setting the Size

- The new size is in pixels or in percent, and is for all images in the list.
- In pixels, one side is enough. The other follows, so that each image keeps its proportions. If
  images have different shapes, the side that was typed is the same for all of them.
- Without **Keep proportions**, both sides are used as they are. The page warns when that stretches
  the picture.
- Before anything is done, each image shows its size now and the one it will get.
- An image can be made larger. The page says that this makes it softer and adds no detail.
- A size that isn't a whole number, or is more than 16,000 pixels on a side or 100 million in all, is
  turned down with the reason.

### Resizing

- An image stays in its format. Edges stay smooth and details sharp, without a dark or light outline
  around them, the same way in every browser.
- Results can be downloaded one by one, or all in one ZIP. `photo.jpg` becomes `photo-1200x900.jpg`.
  Two that would have the same name are told apart by a number.
- The page shows progress and stays responsive. Changing the size ends the work and takes old results
  away. Adding or removing images also ends it, but finished ones stay.
- If an image fails, the page says which one and why: the file can no longer be read or has changed,
  part of the page didn't load, the browser is old or in Lockdown Mode and lacks something that the
  page needs, or it may be too big for the device. The others are still there, and
  people can try again.

### The Resized Image

- Transparency stays, and a photo taken with the phone on its side is upright, in every browser.
- Quality stays high. An image that already has the new size isn't compressed again. The exception
  is a PNG or WebP that only says how to turn it, which not every browser follows: it is written anew
  to turn it, and its file can get larger.
- Colors under see-through parts are taken out of a PNG, as they can be what somebody erased. They can
  still be in a WebP that is handed back as it came. The page says so and links to WebP to PNG.
- A PNG that is damaged is refused, as browsers show different parts of it. The same goes for a JPG or
  WebP if they show it in different ways.
- Any other damaged JPG or WebP that already has the new size and still opens is saved anew too if its
  notes can't be taken out, and the page says so.
- What is noted in the file is left out, such as where and when a photo was taken, or whose screen its
  colors are for. The colors stay.

### Privacy

- Images never leave the device. They are gone from the page once it is closed or reloaded.
- With the first file that is added, the page loads all that it needs. What it asks the server for
  is the same whatever that file is, and whether it can be used.
- There is no account, no watermark, and no limit on how many images or how often.

## Limits

- A resized PNG screenshot can be a larger file than the original, as its sharp edges get more
  shades. The page shows the new file's size. Compress Image makes it smaller.
- A PNG with a list of at most 256 colors stays one where it can. It is saved with full color, and
  so in a larger file, if the list would lose too much or the new size has more than 16,777,216
  pixels.
- Colors beyond the usual range of screens are lost, and so are more than 8 bits for each. The page says
  so. The extra brightness that phones store for HDR screens is lost too, and the page says so when a
  photo had it.
- The resolution for printing (DPI) isn't kept. It changes no pixel, but some forms ask for it.
- A very large photo takes several seconds and may be too much for a phone with little memory. The
  page then says that it couldn't be resized.
- How a JPG is turned is up to the browser. For a few files with unusual or damaged details, browsers
  disagree, and the result is then the way this one shows it.
- If the screen has a color profile, Firefox turns the colors of an image into those of the screen. The page
  gets around that, and reads them at most 2 of 255 off where nothing shows through. It can't if an image
  was made for HDR screens, or has a profile with tables, as some scanners write. Then it says that the
  colors may be a little off.

## Out of Scope

- **Cropping.** A square picture from a wide photo needs a choice of what to leave out. That suits a
  tool of its own.
- **A size in KB or MB.** Compress Image has a size limit for that.
- **Other formats and animated images.** Changing the format is a job of its own, and only the first
  picture of an animation would be left.
- **Adding detail when enlarging.** That takes a large model that makes things up.
- **Sizes for social networks.** They change often, and the numbers are easy to type.
