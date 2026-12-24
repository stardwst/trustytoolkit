# Sample photos

`plain.jpg` is a test pattern made with FFmpeg. `plain.heic` is a plain red that was made for the tests
of HEIC to JPG with [pillow_heif](https://github.com/bigcat88/pillow_heif). Neither has any details.
The specs plant some in them. PNGs and WebPs are put together in `src/fixtures.ts`.

`restarts.jpg`, `progressive.jpg` and `transparent.webp` are the same made-up gradient, saved with
Pillow: with marks for a fresh start among its pixels, in several rounds, and with see-through parts.

The E2E tests use the same two with made-up details:

- `phone.jpg` has the EXIF of a phone that was held on its side: `exif({ orientation: 6 })`.
- `screen.jpg` has the color profile of a screen: `profile("Ann's screen")`.
- `phone.heic` has a place and a camera, written with ExifTool.
