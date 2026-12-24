# WebP to JPG

Turns WebP images into JPGs, in the browser, at `/webp-to-jpg`.

## Problem

Photos saved from a website are often WebP. A form, a print shop or an older program then turns them
away, and asks for a JPG. People want one that is accepted, without uploading the image to a site
they don't know.

## Behavior

### Adding Images

- People drop WebP files on **Choose WebP images**, or pick several at once. **Add more images** takes
  more of them later.
- Each image is converted as soon as it is added, one after another, in the order of the list. The
  page shows progress and stays responsive. Screen readers are told which one is being converted.
- An image that is removed is no longer converted, and its JPG is gone. The others stay.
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
  PNG to JPG, HEIC to JPG or PDF to JPG for what those take. Links open a new tab, so that the list
  stays.

### The JPGs

- One image has a **Download JPG** button. With several, each has a link in its row, and **Download
  all as ZIP** puts them in one file, `jpg-images.zip`.
- A JPG is called like its image: `photo.webp` becomes `photo.jpg`. Two that would have the same name
  are told apart by a number.
- In the ZIP, a JPG is dated when the ZIP is made, so it doesn't say when the image was saved.
- The image keeps its size in pixels and its colors. The quality is high enough that a difference is
  hard to see. There is no setting for it.
- See-through areas turn white, as a JPG can't have them. The page says so when an image has any.

### Privacy

- Images never leave the device. They are gone from the page once it is closed or reloaded.
- With the first file that is added, the page loads all that it needs. What it asks the server for
  is the same whatever that file is, and whether it can be used.
- There is no account, no watermark and no limit on how many images are converted.

## Limits

- A JPG is often larger than its WebP, and slightly less exact, as it is compressed again.
- Animated WebPs aren't converted, as a JPG holds one still image. The page says so rather than give
  the first one without a word.
- Hidden details, such as a date or location, aren't copied. The page says so when an image has them.
  A color profile is kept without the name or serial number of the screen that it was made for.
  The page says so if one is damaged, as the image may then look different.
- An image that only its hidden details turn upright stays as browsers show it.
- Some browsers hide what a page draws, to stop fingerprinting, such as Firefox set to resist it.
  There the JPGs are made another way, which takes longer and more memory.
- There is no set limit on size. A device with little memory, or an iPhone with an older iOS, may not
  manage very large images.

## Out of Scope

- **WebP to PNG**, which is a tool of its own, for images that are see-through or worked on further.
- **Choosing a background color.** White fits documents and forms, where most JPGs go.
- **Making images smaller**, by quality or size. Tools of their own do that.
- **Other formats**, such as AVIF. Each suits a tool of its own.
