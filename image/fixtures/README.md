# Sample images

`transparent.webp` was made for the specs with libwebp, without loss. It is 64 by 48 pixels. The
pixel at `x` and `y` is red `4x`, green `5y` and blue `xy`, each cut to a byte. Its alpha is 0 in the
first 16 columns, `7x + y` cut to a byte up to column 40, and 255 in the rest.

`plain.jpg` is a test pattern made with FFmpeg. `plain.heic` is a plain red that was made for the tests
of HEIC to JPG with [pillow_heif](https://github.com/bigcat88/pillow_heif). Neither has any details.
The specs plant some in them. PNGs and WebPs are put together in `src/clean/fixtures.ts`.

`restarts.jpg`, `progressive.jpg` and `lossy.webp` are the same made-up gradient, saved with
Pillow: with marks for a fresh start among its pixels, in several rounds, and with see-through parts.

`rough.webp` is a made-up gradient with grain, saved with libwebp at quality 0, so that saving it anew
at any setting of Compress Image makes it larger.

`411.jpg`, `ycck.jpg` and `twelve.jpg` are a made-up gradient, written with TurboJPEG: with one color
sample for four pixels, with the four colors of ink stored as light, and with twelve bits a color.
`separate.jpg` and `separate-restarts.jpg` have a round of pixels for each color. They were put
together by hand from random patterns, and TurboJPEG reads them without a warning.

The E2E tests of several tools use the same two with made-up details:

- `phone.jpg` has the EXIF of a phone that was held on its side: `exif({ orientation: 6 })`.
- `screen.jpg` has the color profile of a screen: `profile("Ann's screen")`.
- `phone.heic` has a place and a camera, written with ExifTool.
