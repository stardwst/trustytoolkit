import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "image-color-picker",
  messages: {
    en: {
      title: "Image Color Picker",
      description:
        "Pick a color from an image and copy its HEX, RGB or HSL code. See single pixels up close, and the image's main colors.",
      activeDescription: "Press on the image, or drag, to pick a color.",
      privacy: {
        label: "Your image stays on this device.",
        explanation:
          "Your browser reads the colors on this device. Trusty Toolkit never receives your image or the colors you pick. Closing or reloading this page clears the image. Your original stays on your device.",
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
        animated: "{file} is animated. Only still images can be used here.",
        damaged: "{file} is damaged, or too big for this device.",
        blocked:
          "This browser blocks pages from reading images, so no color can be picked from {file}. Allow canvas access for this site, or use another browser.",
        unsupported:
          "This browser is too old to work on images, so no color can be picked from {file}. Update it, or use another one.",
        unread: "{file} can't be read. Try to add it again.",
      },
      now: "{dimensions} pixels",
      adjusted:
        "This browser fits the colors of this image to your screen, so the codes may be a little off.",
      opening: "Opening your image…",
      unloaded: "The tool couldn't be loaded. Check your connection and try again.",
      retry: "Try again",
      color: {
        label: "The picked color",
        names: { hex: "HEX", rgb: "RGB", hsl: "HSL" },
        copy: "Copy",
        copyCode: "Copy {code}",
        done: "Copied",
        copied: "Copied {code}",
        failed: "The browser didn't allow copying. Select the text and copy it yourself.",
      },
      picture: {
        label: "The image {file}",
        point: "Pick a color from the image",
        hint: "Arrow keys move by one pixel, and much further with Shift.",
        scroll: "This is only a part of the image. Scroll it to see the rest.",
        move: "Move by one pixel",
        steps: { left: "Left", up: "Up", down: "Down", right: "Right" },
        moved: "{color}, {left} from the left, {top} from the top",
        left: "Pixels from the left",
        top: "Pixels from the top",
        error: "Enter a whole number from 0 to {most}.",
      },
      palette: {
        label: "Main colors",
        copy: "Copy all",
        done: "Copied",
        copied: "Copied all main colors",
      },
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
