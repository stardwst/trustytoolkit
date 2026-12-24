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
  images or is too old to work on them.
- If the tool itself can't be loaded, as without a connection, the page says that, keeps the image and
  offers to try again.

### Setting the Frame

- A frame lies on the image, and what will be cut off is darker. Lines at each third help to place
  things.
- With a mouse or a finger, people drag the frame, its edges and its corners. It never leaves the
  image.
- With a keyboard, the frame and each of its edges can be reached with Tab and moved with the arrow
  keys: by one pixel on the screen, and by ten with Shift. Screen readers say where an edge is, and
  where the frame went.
- Width, height and the distance from the left and the top are also numbers to read and to type, in
  pixels of the image. The last number typed counts. The others give way if they have to.
- A number that can't be used stays in view with the ones that can, and the image can't be cropped
  until it is right.
- **Proportions** are free, or 1:1, 4:3, 3:2, 16:9 and the last three upright. Choosing some makes the
  frame as large as they allow, around the same middle. From then on, the other side follows, rounded
  to a whole pixel.

### The Cropped Image

- It has exactly the pixels in the frame, and stays in its format. `photo.jpg` becomes
  `photo-cropped.jpg`. The page shows its size in pixels and as a file.
- A PNG, or a WebP that was saved without loss, loses nothing. A JPG or any other WebP is compressed
  again, at a quality where a difference is hard to see, and the page says so. If all of the image is
  in the frame, it isn't compressed again.
- Transparency stays, and a photo taken with the phone on its side is upright, in every browser.
- What is noted in the file is left out, such as where and when a photo was taken.
- Changing the frame takes an old result away.
- If it fails, the page says why, and the image and the frame stay: the file can no longer be read or
  has changed, part of the page didn't load, the browser lacks something the page needs, or the image
  may be too big for the device.

### Privacy

- The image never leaves the device. It is gone from the page once it is closed or reloaded.
- What the page asks the server for is the same for every image, so not even its format shows there.
- There is no account, no watermark and no limit on how often.

## Limits

- A frame that is tiny on the screen, as for a few pixels of a large photo, is hard to take hold of with a
  finger. The numbers set it.
- A JPG can't be cropped without compressing it again. The page says so.
- A JPG that came with a low quality can get about as large as it was before, although it shows less.
- Colors beyond the usual range of screens, and extra brightness for HDR screens, are lost.
- A PNG with 16 bits for each color is saved with 8.
- The resolution for printing (DPI) isn't kept.
- A very large photo takes several seconds and may be too much for a phone with little memory. The
  page then says that it may be too big.
- How a JPG is turned is up to the browser. For a few files with unusual or damaged details, browsers
  disagree, and the result is then the way this one shows it.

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
