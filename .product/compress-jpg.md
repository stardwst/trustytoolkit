# Compress JPG

Makes JPG photos smaller in file size, in the browser, at `/compress-jpg`.

## Problem

A form takes photos up to 200 KB, an email comes back because of its attachments, a phone's photos are
5 MB each. People have a JPG and need the same photo in a smaller file, often below a number that
somebody else has set. Many sites that do this ask them to upload private photos, or limit how many
they can do.

## Behavior

### Adding Photos

- Before a file is added, the page says what each setting is good for, and links to Compress PNG for
  when that suits better.
- People drop JPGs on **Choose JPG photos** or pick several at once, and can add more or remove
  some.
- A file that can't be used is named, with the reason, and the others stay. The reasons are that it
  isn't a JPG, is damaged or too big for the device, or is already in the list, or that the browser
  blocks pages from reading images or is too old to work on them.
- If the tool itself can't be loaded, as without a connection, the page says that, keeps the list and
  offers to try again.
- What is in a file decides what it is, not its name. A JPG is taken whatever its ending. For any
  other picture, a PDF or text, the page says what it is and what its ending should be. It links to
  Compress PNG, Compress Image for a WebP, HEIC to JPG, or Compress PDF. Links open a new tab, so
  that the list stays.

### Compressing

- People choose how strongly to compress, for all photos at once. What goes is fine detail:
  - **Light** looks the same. Where each pixel of a photo has a color of its own, it keeps it.
  - **Balanced**, the default, is hard to tell from the original. Colored edges get softer, such as those
    of red letters.
  - **Strong** gives the smallest file. Blur and blocks may show, around letters first.
  - **Size limit** takes a number in KB, 200 to start with. The page finds the best quality that fits.
    If that would look bad, the photo gets fewer pixels instead, and the page says how many are left.
- Each photo shows its size before and after, and how much smaller it is.
- A file never comes back larger. When compressing would save less than 5%, the picture is left as it
  is, and the page says so if nothing could be saved.
- A stronger setting never gives a larger file than a lighter one.
- Results can be downloaded one by one, or all in one ZIP, `compressed-jpgs.zip`. `photo.jpg`
  becomes `photo-compressed.jpg`. Two that would have the same name are told apart by a number.
- The page shows progress and stays responsive. Changing the setting ends the work and takes old
  results away. Adding or removing photos also ends it, but finished ones stay.
- If a photo fails, the page says which one and why, the others are still there, and people can try
  again.

### The Compressed Photo

- It is upright in every browser, also when the phone was held on its side.
- Its colors stay, also the strong ones that iPhones save and only some screens show, but not the name
  or serial number of the screen that they were made for.
- What is noted in the file is left out: where and when a photo was taken, with which device, and a
  video or second picture that a phone put in the same file.
- A damaged file that still opens may be one whose notes can't be taken out, so it isn't handed back as
  it is. Any smaller file is taken, if need be with a stronger setting than the one chosen. If there is
  none, or if browsers show it in different ways, it fails, and the page says why.

### Privacy

- Photos never leave the device. They are gone from the page once it is closed or reloaded.
- With the first file that is added, the page loads all that it needs. What it asks the server for
  is the same whatever that file is or which setting is chosen, and whether it can be used.
- There is no account, no watermark, and no limit on how many photos or how often.

## Limits

- A JPG gets a little worse each time it is saved, so it is best to start from the original. The
  original on the device isn't changed.
- A photo that was compressed well before hardly gets smaller. The page says when that is so.
- Screenshots and drawings saved as JPG show the loss sooner than photos do.
- The extra brightness that phones store for HDR screens is lost, and the page says so when a photo had
  it. So are strong colors where a color profile can't be read, which the page says too.
- A very large photo can take a minute, longer with a size limit, and may be too much for a phone
  with little memory. The page then says that it couldn't be compressed.
- If the screen has a color profile, Firefox turns the colors of an image into those of the screen. The page
  gets around that, and reads them at most 2 of 255 off where nothing shows through. It can't if an image
  was made for HDR screens, or has a profile with tables, as some scanners write. Then it says that the
  colors may be a little off.

## Out of Scope

- **PNG and WebP.** Compress PNG and Compress Image take them.
- **Making a JPG smaller without any loss.** It saves a few percent, which isn't what people come for.
- **Choosing the new width and height.** Resize Image does that.
- **A quality slider and a preview.** Four settings are easier to choose from than a hundred, and the
  original is kept, so trying another one costs nothing.
- **Keeping metadata.** Most people don't know that it is there, and it can give away their home.
