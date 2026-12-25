# Image Color Picker

Shows the color of any pixel in a JPG, PNG or WebP image, and the image's main colors, at
`/image-color-picker`.

## Problem

Someone wants the exact color of a logo, a wall in a photo or a button in a screenshot, to use it in a
design or on a website. Design programs can tell, but not everybody has one, and many sites that do it want
the image uploaded first.

## Behavior

### Adding an Image

- People drop an image on **Choose an image** or pick one. Another one takes its place.
- The image is shown upright, also if the phone was held on its side, with its width and height.
- A file that can't be used is named, with the reason: it isn't a JPG, PNG or WebP image, is animated,
  is damaged or too big for the device, or can't be read, or the browser blocks pages from reading
  images or is too old to work on them. For a HEIC photo, the page names the tool that turns it into a JPG.
- If the tool itself can't be loaded, as without a connection, the page says that, keeps the image and
  offers to try again.

### Picking a Color

- A mark lies on one pixel of the image, at first on one with the most common color.
- With a mouse or a finger, people press on the image or drag across it, and the mark follows.
- An image that is more than two and a half times as long as wide, or the other way around, is shown in
  part, 240 pixels across, and scrolls. There a finger scrolls when it moves, and picks when it doesn't.
- With a keyboard, the arrow keys move the mark by one pixel, and with Shift by a twentieth of the
  image's longer side. Where there is no mouse, four buttons do the same as the arrow keys.
- Screen readers say the new color and place once the mark rests, also after a place was typed.
- The place is also two numbers to read and to type, counted from 0 at the top left. A number that can't be
  used stays in view with the ones that can, and the mark stays where it was.
- A magnifier shows the marked pixel and five more on each side of it. It is above the image, so that a
  finger doesn't cover it. What lies beside the image is striped there.
- An image that is smaller than its place on the page is shown with hard edges between its pixels.
- The color is that of the pixel in the image itself, also if the page shows the image smaller.

### Using the Color

- The color is written as HEX, RGB and HSL, as CSS and design programs read them. Each has a button that
  copies it, and the page says for three seconds that it did, or that the browser didn't allow it.
- If the pixel is partly see-through, the codes say how much.

### Main Colors

- Up to eight colors that make up the image are listed, the most common first. Small details are left out.
- Colors that fill whole areas, as in a logo or a screenshot, are listed apart unless people can hardly tell
  them from each other. The many shades of a photo are put together more freely, and the soft edges between
  two areas don't count.
- If there are more than eight, those that are closest to each other become one.
- Each is the color of a real pixel, with how see-through it is. Choosing one moves the mark there.
- **Copy all** copies their HEX codes, one on each line.

### Privacy

- The image never leaves the device, nor do the colors. The image is gone from the page once it is closed or
  reloaded.
- What the page asks the server for is the same for every image.
- There is no account and no limit on how often.

## Limits

- In a JPG, neighboring pixels differ a little even where a photo looks even, so one pixel may not be the
  color that people see. The magnifier shows its neighbors.
- HEX and RGB are exactly the numbers in the file where nothing shows through, for the usual images with 256
  steps for each color and no color profile. With a profile, Firefox can be 1 off, rarely 2. An image with
  finer steps is rounded, which can be 1 off.
- HSL is rounded to whole numbers, as is usual. Turned back into RGB, that can be up to 5 off.
- The codes are for sRGB, which websites use. A color beyond it, as newer phones take them, is given as the
  closest one that fits.
- If the screen has a color profile, Firefox turns the colors of an image into those of the screen. The page
  finds that out and gets the image's own, at most 2 of 255 off if the image has a profile. It can't if the
  image was made for HDR screens, or has a profile with tables, as some scanners write. Then it says that the
  codes may be a little off.
- Where the image is partly see-through, red, green and blue can be a step off, and further the less there is
  of the color.
- A very large photo may be too much for a phone with little memory. The page then says so.

## Out of Scope

- **Picking a color from anywhere on the screen.** That needs no image, and only some browsers can do it.
- **Collecting several picked colors.** The page keeps one, and people copy what they need.
- **The average of an area.** It isn't a color that the image has.
- **Making matching colors, checking contrast, and naming colors.** They are other jobs.
- **CMYK and Pantone.** Without the profile of a printer they are only guesses.
