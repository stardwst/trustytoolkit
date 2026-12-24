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
- A photo is also refused if the tool can't account for all of it, as it could keep something hidden
  then. The page never calls such a file ready. It says that a tool that draws the picture anew, such
  as Compress Image or HEIC to JPG, gives a clean file.
- A file that takes long to read can be removed from the list, and the others go on right away.
- If the tool itself can't be loaded, the page says so, keeps the list and offers to try again.

### What Was Found

- Each photo lists what it says besides its picture, before anything is changed: the location, date,
  time zone, camera or phone, the device it was saved on, lens, serial number, the photo's ID, names,
  captions, software, editing history, Content Credentials, camera settings, the camera maker's own
  notes, and further pictures, videos or data. Details of a small or second picture inside of the
  photo are listed too.
- The camera maker's own notes are written in a secret way, so the page only says that they can hold a
  serial number and the owner's name.
- The location is shown as two numbers, as maps take them, because seeing one's own address makes the
  point. There is no map, as that would tell its maker the place. If only a part of it is there, such
  as the height, the page says that there is a location. Zeros are shown with the note that they
  usually stand for none. A serial number and the text of captions aren't shown, only that they are
  there.
- What the page doesn't know by name counts as **Other technical details**, and goes too. The page says
  **No hidden details found** only if nothing is taken out.

### Removing

- **Remove hidden details** works on all photos of the list. Each then says what was taken out and what
  is left in the file.
- The picture isn't saved anew: its compressed pixels are copied bit for bit, so nothing is lost.
  Everything around them is written anew from the values that the picture needs, and nothing else is
  taken over. So nothing depends on knowing where details can be. What is copied, and how far it is
  checked, is in this table:

  | Part of the new file                             | Where it comes from                                                                                                                                             |
  | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Everything around the pixels, in all formats     | Written anew. Only values that make sense are taken over, each once, and only if the picture needs them.                                                        |
  | Color profile                                    | Written anew from the numbers for the colors that some browser reads.                                                                                           |
  | Pixels of a JPG                                  | Copied up to their last code. All codes are read for that, and have to give as many pixels as there are.                                                        |
  | Pixels of a PNG                                  | Copied, unless something is hidden in them. They are unpacked, and have to give as many rows as there are, with the right sum. What is behind them is left out. |
  | Pixels of a WebP or HEIC                         | Copied. Their start is checked, and everything that isn't a part of the picture is left out. Their end isn't checked.                                           |
  | What a HEIC says about how its pixels are packed | Copied, as the pixels can't be read without it.                                                                                                                 |

- What stays, and why:
  - **Which way up it is**, for a photo that was taken with the device on its side. Without it, it
    would lie on its side afterwards. Little else is left of the EXIF.
  - **The color profile**, without which colors would change. It is written anew with only the numbers
    for the colors. The name of a screen, its serial number, the date and the maker are taken out. The
    name of a common color space, such as Display P3, stays.
  - **The resolution for printing**, which some programs use to choose a size, in JPG and PNG. It becomes
    the closest of 17 usual ones, from 72 to 1,200 pixels to the inch, as an odd number could point to
    somebody. If pixels aren't square, there is none.
- **Colors under see-through parts** of a PNG are taken out, as nobody sees them there. Programs that
  erase a background often leave the old picture under it, where anybody can bring it back. The page
  says so. All pixels that can be seen stay the same. Only a PNG that has such colors is written anew,
  a few rows at a time. If it is too big for the device, that is said, and nothing is handed back.
  - Where all of a pixel is see-through, its color becomes zero. If a list of colors has several that
    are see-through, or one twice, pixels get the first of them.
  - A PNG can also name one color that is see-through. It becomes the first that no other pixel has.
  - If browsers don't agree on what is see-through, all colors stay, as one of them shows them.
- They aren't taken out of a **WebP or HEIC**. The page says that they can still be there if the file has
  see-through parts, and links to WebP to PNG or HEIC to JPG, which do that. A WebP would have to be
  written anew. That is possible without a loss, but every visitor would load 200 KB more for it, and a
  file that was compressed with a loss would get about three times as large.
- A value that some browser reads to decide how the picture looks is kept in the smallest form that
  keeps every browser's look. Browsers don't agree on values that are wrong or in the wrong place: one
  goes by them, and another passes over them. This is what stays of each:

  | Value                                                                              | What stays                                                                                                                                  |
  | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
  | Unused bits next to the see-through color of a gray PNG                            | Whether any is set                                                                                                                          |
  | A see-through color or list in a PNG that is too long                              | That it is, and the next one that isn't                                                                                                     |
  | The brightness (gamma) of a PNG                                                    | The number. If it is zero, the next one too                                                                                                 |
  | The basic colors of a PNG                                                          | The numbers next to a brightness alone. Next to a profile, only that they can't be, or differ from a standard in between. Otherwise nothing |
  | How bright an HDR PNG gets, and the screen that it was made on                     | One number for the brightest spot                                                                                                           |
  | Colors in the list of a PNG that no pixel has                                      | That there are so many, in black                                                                                                            |
  | The name of a PNG's color profile, and the sum behind it                           | That the name has 80 letters, or that the sum is wrong, as some browsers mind that                                                          |
  | A color profile in a PNG that no browser goes by                                   | That there is one, if it changes how WebKit takes the brightness                                                                            |
  | A color profile for another kind of numbers than the picture has                   | That there is one, if some browser minds, with the colors of a common screen                                                                |
  | A standard for colors in a PNG that doesn't exist                                  | That it doesn't                                                                                                                             |
  | The order of what a PNG says about its colors                                      | The order of its profile, standard, brightness and basic colors, and what is in front of the list of colors                                 |
  | EXIF in a JPG or PNG that is wrong, there twice, or behind other data              | Which way up each browser shows the photo                                                                                                   |
  | More pixels to the inch in the EXIF of a JPG                                       | The size that it is shown at, if browsers go by it                                                                                          |
  | A color profile in a JPG that is there twice, or in parts that are miscounted      | Which browsers find it                                                                                                                      |
  | A color profile in a WebP                                                          | Whether it is in front of the pixels                                                                                                        |
  | Wrong values at the start of a color profile                                       | That the length, version, mark, use, white, or kind is wrong                                                                                |
  | A part of a color profile that can't be read, has a wrong size, or is out of reach | That it can't be read, and whether the size is too small or too big                                                                         |
  | A part of a color profile that is there twice                                      | That one is                                                                                                                                 |
  | A table of a color profile for more or fewer numbers than a color has              | For how many it is, if browsers don't read it                                                                                               |

  What is said about colors behind the pixels of a PNG counts in no browser, so it goes. These are
  refused, as browsers show them in different ways, and no clean file could look the same in each: a
  WebP that sets bits without a meaning next to its see-through parts, a PNG that has a color
  profile or standard and says something about its colors twice, one with a brightness next to basic
  colors that can't be or are there twice, one with a wrong checksum behind its pixels or none, one whose
  list of colors ends within a color, and a JPG with EXIF that ends within the way up and more EXIF
  behind it. So is a photo whose color profile says that it ends within a part that is read, has a
  table that is cut short, is wrong in two ways that browsers take differently, or has more than 100
  parts. Real ones have about 40 at most. The specs have a table of such files, and an E2E test
  compares each in Chromium, Firefox and WebKit before and after.

- A cropped HEIC can still have the part outside the crop. As the pixels are copied, that part stays,
  and the page says so. HEIC to JPG drops it for good. The page can tell by any of the three places in
  which a HEIC says what shows. A few rows and columns that only fill up the last blocks don't count.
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
- Something that a program put right behind the pixels of a WebP or HEIC, inside of their compressed
  data, isn't noticed. Neither is what is hidden in values that a picture needs, such as its colors. We
  know of no camera or phone that writes details in either place.
- Two clean files with the same picture can still differ, which could tell one from the other. Apart
  from what is right behind the pixels of a WebP or HEIC, this is all that can:

  | Changes what some browser shows                                                                          | Room for                                                    |
  | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
  | The brightness (gamma) of a PNG                                                                          | 32 bits, and 32 more if the first is zero                   |
  | The basic colors of a PNG next to a brightness                                                           | 8 numbers of 17 bits                                        |
  | The standard for the colors of a PNG                                                                     | 10 bits                                                     |
  | How bright an HDR PNG gets                                                                               | 32 bits                                                     |
  | The size that a JPG is shown at by its EXIF                                                              | 2 numbers of up to 32 bits                                  |
  | The see-through color of a PNG, if browsers don't agree on it                                            | 3 numbers of up to 16 bits. If they agree, it holds nothing |
  | How see-through each color in a list is, if browsers don't agree on it                                   | 8 bits for each                                             |
  | An animation: how often it plays, how long and where each picture shows                                  | 32 bits, and up to 22 bytes for each picture                |
  | What a HEIC says about its picture: size, crop, shape of a pixel, colors, and how bright an HDR one gets | Up to 125 bytes for each picture in it                      |
  | The numbers for the colors in a color profile, and the pixels                                            | No limit. They are the picture                              |

  | Doesn't show in a photo that isn't broken                                                                               | Room for                                                      |
  | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
  | The resolution, and all choices in the table above about values that are wrong                                          | 71 bits in all, most of it in broken parts of a color profile |
  | How pixels are packed: how rows are saved, how tightly, the order of a list, and the settings and tables to unpack them | No limit. It stays as it came, or comes from that             |
  | Colors under see-through parts of a WebP or HEIC                                                                        | No limit. The page says that they can be there                |

  Somebody who makes a file on purpose could mark a photo in any of these ways. Cameras and phones
  don't, as far as we know.

- A JPG whose EXIF says that it has more pixels to the inch than 72 is shown smaller by Chromium, and in
  part by Firefox. The size stays only if it does that: the resolution has to be in inches, has to fit
  the size that is noted in pixels, and that size has to differ from the one of the picture.
- A photo that browsers turned in different ways, because its EXIF is wrong or there twice, is still
  turned that way in each of them. Another program can take it either way.
- Some broken files that a browser doesn't open can be seen in it once they are clean. In a PNG, that is
  a code for its colors that can't be, which only Chromium minds. In a WebP, it is a header with bits
  set that have to be zero.
- Of a tiled HEIC, up to one row and column of tiles can be bigger than the picture. What is in there
  stays. In the photos that we could look at, the edge of the picture was repeated there.
- The one cropped iPhone photo that we could look at no longer had the part outside the crop. Current
  iPhones are untested.
- A HEIC repeats what its picture asks of a decoder. That part is written from the picture itself. It
  works in libheif. How it does on Apple devices is untested.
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
- A file that is cut short or damaged is refused, even if some programs still show a part of it. A
  damaged photo can still go through if its pixels make up a whole picture. It looks the same before
  and after.
- PNGs with more than about 2 GB of unpacked pixels, and files with far more parts than any photo has,
  are refused, as they could keep the device busy for minutes.

## Out of Scope

- **Choosing what goes**, such as keeping the date. Taking out everything is easy to understand and to
  check.
- **Changing details**, such as the date or the place.
- **AVIF, TIFF, GIF and raw photos.** AVIF is built like HEIC and could follow.
- **Videos and PDFs.** They have such details too, but need tools of their own.
- **Making photos smaller.** Compress Image does that, and also leaves the details out.
