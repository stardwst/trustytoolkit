# GIF Maker

Turns JPG, PNG and WebP pictures into one animated GIF, in the browser, at `/gif-maker`.

## Problem

Someone has a few pictures and wants them to play one after another where only a picture fits: in a chat, an
email, a README or a listing. A video doesn't start by itself there, and a GIF does. Free sites want the pictures
uploaded first, and some put their name on the result.

## Behavior

### Adding Pictures

- People drop pictures on **Choose pictures** or pick several at once, and add more with **Add more pictures**.
- New pictures come after the others, sorted by name, so that `shot-9` is before `shot-10`.
- Each is listed with a small copy, its name, its size in bytes and in pixels. People can move it up or down and
  remove it, with a mouse, by touch or with a keyboard. Screen readers say its new place.
- A file that can't be used is named, with the reason, and the others stay. The reasons are that it isn't a JPG,
  PNG or WebP image, is animated, is damaged or too big for the device, can't be read, or has the same name and
  size as one in the list, or that the browser blocks pages from reading images or is too old to work on them.
  For a HEIC photo, the page names the tool that turns it into a JPG.
- If the tool itself can't be loaded, as without a connection, the page says that, keeps the list and offers to
  try again.

### Setting It Up

- All pictures show for the same time, half a second at first, or each for its own. A time is 0.02 to 600 seconds,
  in steps of a hundredth. Browsers show anything shorter for longer, so it isn't offered.
- The GIF repeats without an end, or runs 1 to 1,000 times.
- It has the shape of the first picture and its size, but starts out no longer than 800 pixels. People can type
  another width or height, up to 4,096, and the other side follows. They can also set both.
- A picture is never stretched, and one that has the GIF's shape always fills it. If some have another shape,
  people choose whether these show whole, with space beside them, or fill the GIF, with their edges cut off.
- If something is see-through or has space beside it, people choose the background: a color, white at first, or
  see-through. The page says that a GIF has nothing half see-through. What is at least half solid becomes solid,
  and the rest vanishes.
- The page says that each picture gets at most 255 colors before the GIF is made. People can have dots of two
  colors stand in for missing ones, and read by how much that changes the size of these pictures.
- The page says about how large the GIF gets and how long one run takes, anew after each change. For up to 13
  pictures of a usual size, or 7 large ones, the size is exact. For more, it is a rough guess from that many of
  them, and the page says so.
- The page says when a picture is smaller than the GIF, as it gets blurry.

### Making It

- **Create GIF** works with two pictures or more. The page shows how far it is and stays usable, and **Stop** ends
  it. So does any change.
- All pictures together can have 250 million pixels, which are 120 of 1920 × 1080, and one can have 8.3 million.
  For more, the page says which size would work, before any work starts. That size can be typed on either side.
- The result plays on the page, with its size, and is saved as `animation.gif`. People can stop and restart it. If
  they have asked their device for less motion, it doesn't play by itself.

### The GIF

- It follows the format to the letter. Chromium, Firefox, WebKit, Pillow, giflib, libvips and ffmpeg show the
  same pictures for the same times.
- Pictures are upright, also if the phone was held on its side.
- If all pictures together have at most 255 colors, each pixel keeps its color. Otherwise it gets the one of up to
  255 that looks most like it. One more is kept for what is see-through.
- All pictures share one set of colors if nobody can see the difference in the parts that lose colors, as that
  makes the file smaller. Otherwise each gets its own. With dots, each also does if sharing would make the file
  larger and the colors worse.
- If something is see-through, all pictures share one set, as colors would flicker otherwise.
- Only the part of a picture that changes is stored, and what stays the same keeps its color, with dots too.
- It holds pictures, times and the number of runs, and nothing else. Where and with which camera a photo was taken
  isn't in it.

### Privacy

- Pictures never leave the device. They are gone from the page once it is closed or reloaded.
- What the page asks the server for is the same for every picture.
- There is no account, and nothing is added to the picture.

## Limits

- A GIF of photos is large, often several megabytes, and photos lose colors. Skies and shadows can show steps.
- The guess at the size can be far off if some pictures change much more than others. In tests with 8 to 40
  pictures it was mostly within a quarter, and off by 45% at worst. With large pictures, of which fewer are tried,
  it was off by 71% at worst.
- See-through GIFs of very different photos lose more colors than others, as these share one set.
- A GIF that runs once shows only its last picture in the WebKit that tests use, no matter which program made it.
  Whether Safari does the same isn't known.
- Firefox shows what is there of a JPG that was cut short, and the page can't tell. Other browsers name it as
  damaged.
- A picture can be in the list only once. To show it twice, people add a copy with another name.
- Pictures move one step at a time, which is slow in a long list.
- A hundred pictures of 1920 × 1080 take a minute or more.
- **Stop** frees the page at once, but the picture at hand is finished first, which takes seconds for a huge one.
- The progress is uneven if large photos go into a small GIF, as reading them counts as a
  fixed share of the work.
- The browser gives memory back slowly, as the tool keeps some of the pictures for the next GIF.
- Colors that only newer screens show become the closest ones that every screen has.
- If the screen has a color profile, Firefox turns the colors of a picture into those of the screen. The
  page gets around that, and reads them at most 2 of 255 off where nothing shows through. It can't if a
  picture was made for HDR screens, or has a profile with tables, as some scanners write. Then it says that
  the colors may be a little off.

## Out of Scope

- **Video to GIF.** It needs a decoder for videos and a way to pick a part, and suits a page of its own.
- **Changing a GIF that exists,** such as taking it apart, making it smaller or slower.
- **Text, stickers, filters and blending from one picture to the next.** They are for a picture editor.
- **Animated WebP, PNG or AVIF.** They are smaller, but don't play everywhere that a GIF does.
