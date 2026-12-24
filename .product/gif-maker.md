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
- A picture is never stretched. If some have another shape than the GIF, people choose whether these show whole,
  with space beside them, or fill the GIF, with their edges cut off.
- If something is see-through or has space beside it, people choose the background: a color, white at first, or
  see-through. The page says that a GIF has nothing half see-through. What is at least half solid becomes solid,
  and the rest vanishes.
- The page says that a GIF has at most 256 colors in each picture before it is made. People can have dots of two
  colors stand in for missing ones, and read by how much that changes the size of these pictures.
- The page says about how large the GIF gets and how long one run takes, anew after each change. For up to four
  pictures the size is exact. For more, it comes from up to six of them.
- The page says when a picture is smaller than the GIF, as it gets blurry.

### Making It

- **Create GIF** works with two pictures or more. The page shows how far it is and stays usable, and **Stop** ends
  it. So does any change.
- All pictures together can have 250 million pixels, which are 120 of 1920 × 1080, and one can have 8.3 million.
  For more, the page says which size would work, before any work starts.
- The result plays on the page, with its size, and is saved as `animation.gif`. People can stop and restart it. If
  they have asked their device for less motion, it doesn't play by itself.

### The GIF

- Every program shows the same pictures, times and number of runs.
- Pictures are upright, also if the phone was held on its side.
- If all pictures together have at most 255 colors, each pixel keeps its color. Otherwise it gets the one of up to
  255 that looks most like it. One more is kept for what is see-through.
- All pictures share one set of colors if nobody can see the difference, as that makes the file smaller. Otherwise
  each gets its own.
- Only the part of a picture that changes is stored, and what stays the same doesn't flicker.
- It holds pictures, times and the number of runs, and nothing else. Where and with which camera a photo was taken
  isn't in it.

### Privacy

- Pictures never leave the device. They are gone from the page once it is closed or reloaded.
- What the page asks the server for is the same for every picture.
- There is no account, and nothing is added to the picture.

## Limits

- A GIF of photos is large, often several megabytes, and photos lose colors. Skies and shadows can show steps.
- The guess at the size can be far off if some pictures change much more than others.
- A picture can be in the list only once. To show it twice, people add a copy with another name.
- Pictures move one step at a time, which is slow in a long list.
- A hundred pictures of 1920 × 1080 take a minute or more.
- Colors that only newer screens show become the closest ones that every screen has.
- If the screen has a color profile, Firefox turns the colors of a picture into those of the screen. The page gets
  the picture's own, but only for sRGB. For another profile it says that the colors may be a little off.

## Out of Scope

- **Video to GIF.** It needs a decoder for videos and a way to pick a part, and suits a page of its own.
- **Changing a GIF that exists,** such as taking it apart, making it smaller or slower.
- **Text, stickers, filters and blending from one picture to the next.** They are for a picture editor.
- **Animated WebP, PNG or AVIF.** They are smaller, but don't play everywhere that a GIF does.
