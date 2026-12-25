# Crop Image

Cuts a JPG, PNG or WebP image down to the part that matters, in the browser, at `/crop-image`.

## Problem

A photo has a stranger at its edge, a profile picture has to be square, or a form wants an exact
number of pixels. People do this rarely, often on a phone, and many sites that offer it want the photo
uploaded first or make it hard to hit an exact size.

## Behavior

### Adding an Image

- People drop an image on **Choose an image** or pick one. Another one takes its place, and the
  proportions that were chosen stay.
- The image is shown upright, also if the phone was held on its side, with its width and height.
- A file that can't be used is named, with the reason: it isn't a JPG, PNG or WebP image, is animated,
  is damaged or too big for the device, or can't be read, or the browser blocks pages from reading
  images or is too old to work on them. For a HEIC photo, the page names HEIC to JPG.
- If there was an image before, it stays with its frame. Only the last refusal is shown.
- If the tool itself can't be loaded, as without a connection, the page says that, keeps the image and
  offers to try again.

### Setting the Frame

- A frame lies on the image, and what will be cut off is darker. Lines at each third help to place
  things.
- With a mouse or a finger, people drag the frame, its edges and its corners. It never leaves the
  image.
- With a keyboard, the frame and each of its edges can be reached with Tab and moved with the arrow
  keys: by one pixel on the screen, and by ten with Shift. Page Up and Page Down move the top and the
  bottom edge by a tenth. Screen readers say where an edge is, where the frame went, and when it can't
  go any further.
- On a large photo, one pixel on the screen is several of the image. The numbers set single ones, and
  the page says so.
- A second finger ends a drag, and the frame goes back to where it was.
- Width, height and the distance from the left and the top are also numbers to read and to type, in
  pixels of the image. The last number typed counts. The others give way if they have to.
- A number that can't be used stays in view with the ones that can, also while the next field is
  filled in, and the image can't be cropped until it is right or the frame is moved. Arabic, Persian,
  Hindi, Bengali and full-width digits count too.
- **Proportions** are free, or 1:1, 4:3, 3:2, 16:9 and the last three upright. Choosing some makes the
  frame as large as they allow, around the same middle. From then on, the other side follows, rounded
  to a whole pixel.

### The Cropped Image

- It has exactly the pixels in the frame, and stays in its format. `photo.jpg` becomes
  `photo-cropped.jpg`. The page shows its size in pixels and as a file.
- A PNG, or a WebP that was saved without loss, isn't compressed with a loss. Each opaque pixel stays
  exactly the same, and so does how transparent the others are.
- A JPG or any other WebP is compressed again, at a quality where a difference is hard to see, and the
  page says so. That is 90 of 100, or 80 if the new file would be larger than the whole old one. The
  colors of a JPG never get coarser than they were. The page says which quality it was, and if the file
  is larger after all.
- If all of the image is in the frame, it isn't compressed again, and keeps all its colors. Only a
  damaged JPG or WebP is saved anew then, with the usual colors, and the page says so.
- Colors under see-through parts are taken out of a PNG, as they can be what somebody erased. They can
  still be in a WebP that is handed back as it came. The page says so and links to WebP to PNG.
- A PNG that is damaged is refused, as browsers show different parts of it. The same goes for a JPG or
  WebP if they show it in different ways.
- An image may have more than the usual colors: a wider range, as photos from an iPhone, or 16 bits for
  each. The page then says that a part of it is saved with the usual ones.
- Transparency stays, and a photo taken with the phone on its side is upright, in every browser.
- What is noted in the file is left out, such as where and when a photo was taken.
- Changing the frame takes an old result away.
- If it fails, the page says why, and the image and the frame stay: the file can no longer be read or
  has changed, part of the page didn't load, the browser lacks something the page needs, or the image
  may be too big for the device.
- Once it is done, the keyboard is at **Download**.

### Privacy

- The image never leaves the device. It is gone from the page once it is closed or reloaded.
- What the page asks the server for is the same for every image, so not even its format shows there.
- There is no account, no watermark and no limit on how often.

## Limits

- A frame that is tiny on the screen, as for a few pixels of a large photo, is hard to take hold of with a
  finger. The numbers set it.
- A JPG can't be cropped without compressing it again. The page says so.
- On a phone, a long screenshot is shown so narrow that it is hard to see what to cut: one of 1080 by
  12,000 pixels is about 46 pixels wide there. The numbers still set it.
- A JPG or WebP that came with a low quality can get larger than it was, although it shows less.
- The colors of half see-through pixels can shift a little, as browsers only keep them multiplied by how
  opaque they are: by up to 2 of 255 where a pixel is at least half opaque, up to 8 at an eighth, and more
  the closer it is to invisible. On any ground, that is at most 1 or 2 of 255. What color a fully
  see-through pixel had is lost.
- A part of an image loses colors beyond the usual range of screens, and has 8 bits for each color. Extra
  brightness for HDR screens is lost too, also if all of the image is in the frame. The page says so.
- A PNG or WebP that only says how to turn it is written anew even if all of it is in the frame, as not
  every browser follows that.
- The resolution for printing (DPI) isn't kept.
- A very large photo takes several seconds and may be too much for a phone with little memory. The
  page then says that it may be too big.
- How a JPG is turned is up to the browser. For a few files with unusual or damaged details, browsers
  disagree, and the result is then the way this one shows it.
- If the screen has a color profile, Firefox turns the colors of an image into those of the screen. The page
  gets around that, and reads them at most 2 of 255 off where nothing shows through. It can't if an image
  was made for HDR screens, or has a profile with tables, as some scanners write. Then it says that the
  colors may be a little off.

## Out of Scope

- **Several images at once.** What to keep is a new decision for each picture. One frame for all only
  suits screenshots of the same size.
- **Cropping a JPG without any loss.** That works only in steps of 8 or 16 pixels, so the frame
  would jump and not every size could be had.
- **Passport photos and pictures for a certain site.** They need a size in millimeters or pixels and
  rules of their own, such as where the head has to be. That suits tools of their own.
- **Round pictures.** Sites that show profile pictures in a circle cut them themselves.
- **Turning, straightening and filters.** They are other jobs.
- **A new size.** Resize Image does that, also with a cropped image.
