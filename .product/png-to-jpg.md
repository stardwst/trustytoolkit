# PNG to JPG

Turns PNG images into JPGs, in the browser, at `/png-to-jpg`.

## Problem

A form wants a JPG and the image is a PNG, as screenshots, exported designs and pictures from chat apps
often are. Or a photo was saved as PNG and is ten times larger than it need be. People want a JPG of it
now, and most sites that make one want the image uploaded.

## Behavior

### Adding Images

- Before a file is added, the page says what a JPG is good for, and links to Compress PNG for when
  that suits better.
- People drop PNGs on **Choose PNG images**, or pick several at once. **Add more images** takes more of
  them later.
- Each image is converted as soon as it is added, one after another, in the order of the list. The
  page shows progress and stays responsive. Screen readers are told which one is being converted.
- An image that is removed is no longer converted, and its JPG is gone. The others stay.
- A file that can't be converted is named, with the reason, and the others stay. The reasons are
  that the file:
  - isn't a PNG
  - has the same name and size as one in the list
  - is animated
  - is damaged, or only partly there
  - is too big
  - can't be read, or the converter didn't load
  - needs something that the browser lacks, as an old one or one in Lockdown Mode may
- What is in a file decides what it is, not its name. A PNG is taken whatever its ending. For any
  other picture, a PDF or text, the page says what it is and what its ending should be. It links to
  WebP to JPG, HEIC to JPG or PDF to JPG for what those take. Links open a new tab, so that the list
  stays.

### The JPGs

- One image has a **Download JPG** button. With several, each has a link in its row, and **Download
  all as ZIP** puts them in one file, `jpg-images.zip`.
- A JPG is called like its image: `scan.png` becomes `scan.jpg`. Two that would have the same name are
  told apart by a number.
- See-through areas turn white, as a JPG can't have them. Half see-through ones, such as shadows, are
  mixed with white. The page says so when an image has any.
- The image keeps its size in pixels, and is upright if the PNG says how to turn it. A PNG of any kind
  works, also interlaced, with a list of colors, in gray or with 16 bits.
- Its colors look the same as before in a browser, however the PNG states them: as a profile, in numbers
  or as a brightness curve. A profile is kept without the name or serial number of the screen that it
  was made for.
- The quality is high enough that a difference is hard to see in a photo. There is no setting for it.
- Every pixel keeps its own color, where many programs share one between four. So red letters on blue
  stay readable. This makes a JPG larger, by a third for screenshots and more for photos.
- The same image gives the same JPG in every browser.
- Notes saved in the PNG, such as a date or the program it was made with, aren't copied. The page says
  so when an image has them. In the ZIP, a JPG is dated when the ZIP is made.

### Privacy

- Images never leave the device. They are gone from the page once it is closed or reloaded.
- With the first file that is added, the page loads all that it needs. What it asks the server for
  is the same whatever that file is, and whether it can be used.
- There is no account, no watermark and no limit on how many images are converted.

## Limits

- A white logo on a see-through ground can't be seen on white. The page warns of light drawings.
- A JPG disturbs sharp edges a little, which can show around small text in a screenshot. Where PNG is
  accepted, it is the better choice for those.
- Photos get much smaller. Screenshots and plain graphics may not, and can even grow. The page says so.
- An HDR image, as some screenshots are, can look duller, as a JPG is for ordinary screens. When a color
  profile is damaged or for print, the JPG may look different. The page says either, by name.
- A PNG that changed since it was written, by a bad download or drive, is refused, also where a browser
  would still show it. So is one that says it is far larger than its data can be.
- A PNG whose pixels point past the end of its list of colors is refused as damaged, though browsers
  show it.
- Images with more than 100 million pixels are refused, and so are those with a side of more than 65,500,
  which few programs would open as a JPG. A device with little memory may not manage somewhat smaller
  ones either.

## Out of Scope

- **Choosing a background color.** White fits documents and forms, where most JPGs go. Every image is
  converted as it is added, so a choice would mean doing all of them again.
- **JPG to PNG**, which is a tool of its own.
- **Choosing the quality or a file size.** Compress JPG does that.
- **Animated PNGs.** A JPG holds one still image, and the page says so rather than give the first one
  without a word.
