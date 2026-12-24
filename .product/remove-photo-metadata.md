# Remove Photo Metadata

Takes the location and other hidden details out of JPG, PNG, WebP and HEIC photos, in the browser, at
`/remove-photo-metadata`.

## Problem

A photo from a phone says where and when it was taken, and with which device. Most people learn that
only after they have sent one to a buyer, a landlord or a forum. The sites that take it out want the
photo uploaded first, place included, and many save the picture anew in lower quality.

## Behavior

### Adding Photos

- People drop photos on **Choose photos** or pick several at once, and can add more or remove some.
- A file that can't be used is named, with the reason, and the others stay. The reasons are that it
  isn't a JPG, PNG, WebP or HEIC, is damaged or incomplete, is a moving HEIC, can't be read or may be
  too big for the device. Its content decides what a file is, not its name.
- If the tool itself can't be loaded, the page says so, keeps the list and offers to try again.

### What Was Found

- Each photo lists what it says besides its picture, before anything is changed: the location, date,
  camera or phone, lens, serial number, names, captions, software, editing history, Content
  Credentials, camera settings, the camera maker's own notes, and further pictures, videos or data.
- The location is shown as two numbers, as maps take them, because seeing one's own address makes the
  point. There is no map, as that would tell its maker the place. A serial number and the text of
  captions aren't shown, only that they are there.
- What the page doesn't know by name counts as **Other technical details**, and goes too.

### Removing

- **Remove hidden details** works on all photos of the list. Each then says what was taken out and what
  is left in the file.
- The picture isn't saved anew: its data is copied bit for bit, so nothing is lost. The new file has
  the parts that draw the picture, and nothing else that was in the old one.
- What stays, and why:
  - **Which way up it is**, for a photo that was taken with the device on its side. Without it, it
    would lie on its side afterwards. It is the only thing left of the EXIF.
  - **The color profile**, without which colors would change. It is written anew with only the numbers
    for the colors. The name of a screen, its serial number, the date and the maker are taken out. The
    name of a common color space, such as Display P3, stays.
  - **The resolution**, which some programs use to choose a size, in JPG and PNG.
- The new file is read again before it is handed over. If anything were left, it would fail instead.
- An animated PNG or WebP still moves.
- Results can be downloaded one by one, or all in one ZIP. `photo.jpg` becomes `photo-clean.jpg`.
- Adding or removing a photo keeps what is done for the others.
- The page points out file names that seem to contain a date, as names stay.

### Privacy

- Photos, and what is found in them, never leave the device. They are gone from the page once it is
  closed or reloaded. The page asks the server for the same files whatever the photo.
- There is no account, no watermark, and no limit on how many photos or how often.

## Limits

- What can be seen in the picture stays: a street sign, a face, a printed date. So does a watermark
  hidden in the pixels, and data that somebody hid among them on purpose.
- The way a picture is packed differs a little from one maker to another, so an expert may still tell
  what kind of device or program saved it.
- The profile of a screen that was measured keeps its numbers, which are its own, although its name is
  gone.
- A second picture in the same file goes too. That includes the extra brightness for HDR screens, and
  the page says so when it happens. The depth map of a portrait goes as well, so its blur can't be
  changed later.
- Some cameras note only in the EXIF that a photo is in Adobe RGB. Programs that go by that show it a
  little duller afterwards. Browsers never did.
- A WebP or PNG that only says how to turn it is shown on its side by some browsers. That is the same
  before and after.
- A file that is cut short is refused, even if some programs still show a part of it.

## Out of Scope

- **Choosing what goes**, such as keeping the date. Taking out everything is easy to understand and to
  check.
- **Changing details**, such as the date or the place.
- **AVIF, TIFF, GIF and raw photos.** AVIF is built like HEIC and could follow.
- **Videos and PDFs.** They have such details too, but need tools of their own.
- **Making photos smaller.** Compress Image does that, and also leaves the details out.
