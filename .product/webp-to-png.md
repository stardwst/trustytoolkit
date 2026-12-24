# WebP to PNG

Turns WebP images into PNGs without changing a pixel, in the browser, at `/webp-to-png`.

## Problem

Images saved from a website are often WebP, which some editors, office programs and forms don't take.
People who go on working with an image, such as a logo or a screenshot, want one that opens
everywhere, is still see-through where it was, and doesn't get worse.

## Behavior

### Adding Images

- People drop WebP files on **Choose WebP images**, or pick several at once. **Add more images** takes
  more of them later.
- Each image is converted as soon as it is added, one after another, in the order of the list. The
  page shows progress and stays responsive. Screen readers are told which one is being converted.
- An image that is removed is no longer converted, and its PNG is gone. The others stay.
- A file that can't be converted is named, with the reason, and the others stay. The reasons are
  that the file:
  - isn't a WebP
  - has the same name and size as one in the list
  - is animated
  - is damaged
  - is too big for the device
  - can't be read, or the converter didn't load
  - needs something that the browser lacks, as an old one or one in Lockdown Mode may
- What is in a file decides what it is, not its name. A WebP is taken whatever its ending. For any
  other picture, a PDF or text, the page says what it is and what its ending should be. It links to
  JPG to PNG, HEIC to PNG or PDF to JPG for what those take. Links open a new tab, so that the list
  stays.

### The PNGs

- One image has a **Download PNG** button. With several, each has a link in its row, and **Download
  all as ZIP** puts them in one file, `png-images.zip`.
- A PNG is called like its image: `logo.webp` becomes `logo.png`. Two that would have the same name are
  told apart by a number.
- In the ZIP, a PNG is dated when the ZIP is made, so it doesn't say when the image was saved.
- Every pixel is exactly as in the WebP, with its transparency, also where it is only partly
  see-through. A color profile is kept.

### Privacy

- Images never leave the device. They are gone from the page once it is closed or reloaded.
- With the first image that it takes, the page loads all that it needs. What it asks the server for
  is the same whichever image that is, and whether it can be used.
- There is no account, no watermark and no limit on how many images are converted.

## Limits

- A PNG is usually much larger than its WebP. It can't bring back what the WebP had already lost.
- Animated WebPs aren't converted, as a PNG holds one still image. The page says so rather than give
  the first one without a word.
- Hidden details, such as a date or location, aren't copied. The page says so when an image has them.
- An image that only its hidden details turn upright stays as browsers show it.
- There is no set limit on size, but a device with little memory may not manage very large images.

## Out of Scope

- **WebP to JPG**, which is a tool of its own, for smaller files without transparency.
- **WebP to GIF**, which would suit animated ones, and other formats.
- **Making images smaller**, by quality or size. Tools of their own do that.
