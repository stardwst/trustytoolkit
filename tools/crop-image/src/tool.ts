import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "crop-image",
  messages: {
    en: {
      title: "Crop Image",
      description:
        "Crop JPG, PNG and WebP images to the part you want, freely, to exact pixels or to a square.",
      activeDescription: "Set the frame around the part to keep.",
      privacy: {
        label: "Your image stays on this device.",
        explanation:
          "Your browser crops the image on this device. Trusty Toolkit never receives it. The new file leaves out notes such as where and when a photo was taken. Closing or reloading this page clears the image. Your original and anything you downloaded stay on your device.",
      },
      files: {
        label: "Image",
        choose: "Choose an image",
        prompt: "or drop a JPG, PNG or WebP file here",
        add: "Choose another image",
        many: "Add one image at a time.",
        remove: "Remove",
        removeFile: "Remove {file}",
        rejected: "{file} can't be used.",
      },
      problems: {
        format: "{file} isn't a JPG, PNG or WebP image.",
        heic: "{file} is a HEIC photo. Turn it into a JPG with HEIC to JPG first.",
        animated: "{file} is animated. Only still images can be cropped here.",
        damaged: "{file} is damaged, or too big for this device.",
        blocked:
          "This browser blocks pages from reading images, so {file} can't be cropped. Allow canvas access for this site, or use another browser.",
        unsupported:
          "This browser is too old to work on images, so {file} can't be cropped. Update it, or use another one.",
        unread: "{file} can't be read. Try to add it again.",
      },
      now: "{dimensions} pixels",
      frame: {
        label: "Frame around the part to keep",
        picture: "The image {file}",
        move: "Move the frame",
        edges: {
          left: "Left edge",
          right: "Right edge",
          top: "Top edge",
          bottom: "Bottom edge",
        },
        position: "{value} of {most} pixels",
        moved: "{left} pixels from the left, {top} from the top",
        hint: "Drag the frame, its edges or its corners. The arrow keys move the part that has focus, and further with Shift. On a large photo that is several pixels at once, and the numbers below set single ones.",
        stop: "It can't go any further that way.",
      },
      proportions: {
        label: "Proportions",
        items: {
          free: "Free",
          "1:1": "1:1, square",
          "4:3": "4:3",
          "3:2": "3:2",
          "16:9": "16:9",
          "3:4": "3:4, upright",
          "2:3": "2:3, upright",
          "9:16": "9:16, upright",
        },
      },
      sides: {
        label: "Frame in pixels",
        width: "Width",
        height: "Height",
        left: "From the left",
        top: "From the top",
        error: "Enter a whole number from {least} to {most}.",
      },
      lossy:
        "This kind of image is compressed again when it is saved. The quality is high enough that a difference is hard to see.",
      rich: "This image has more colors than usual. What you crop is saved with the colors that all screens can show (sRGB, 8 bits each). If the frame holds the whole image, it keeps its own, unless the file is damaged.",
      adjusted:
        "This browser fits the colors of this image to your screen, so they may be a little off in what you crop.",
      crop: "Crop image",
      opening: "Opening your image…",
      cropping: "Cropping",
      unloaded: "The tool couldn't be loaded. Check your connection and try again.",
      retry: "Try again",
      done: "Your image is ready: {dimensions} pixels, {size}.",
      renewed:
        "The file was damaged, so the picture was saved anew, with the colors that all screens can show.",
      quality: "It is saved at quality {quality} of 100.",
      larger: "The file is larger than the one you added, which was compressed more tightly.",
      dimmed:
        "The photo had extra brightness for HDR screens. It can look less bright on those screens now.",
      veiled:
        "This WebP has see-through parts. Colors can still be under them, such as a background that was erased. This tool doesn't take them out of a WebP, but <link>WebP to PNG</link> does.",
      newTab: "opens in a new tab",
      failures: {
        unread: "The image couldn't be cropped, as the file can't be read. Add it again.",
        changed: "The image couldn't be cropped, as the file has changed. Add it again.",
        blocked:
          "The image couldn't be cropped, as this browser blocks pages from reading images. Allow canvas access for this site, or use another browser.",
        metadata:
          "The image couldn't be cropped, as the notes in the file, such as where it was taken, can't be taken out.",
        load: "The image couldn't be cropped, as part of the page didn't load. Check your connection and try again.",
        unsupported:
          "The image couldn't be cropped, as this browser lacks something the page needs. Update it, or use another one. In Lockdown Mode, you can also turn that off for this site.",
        device: "The image couldn't be cropped. It may be too big for this device.",
      },
      download: "Download",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
