import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "gif-maker",
  messages: {
    en: {
      title: "GIF Maker",
      description:
        "Turn JPG, PNG and WebP pictures into one animated GIF. Set the order, the time for each picture and the size.",
      activeDescription: "Put the pictures in order, and say how long each one shows.",
      privacy: {
        label: "Your pictures stay on this device.",
        explanation:
          "Your browser reads the pictures and makes the GIF on this device. Trusty Toolkit never receives them. The place and camera details that a phone saves in a photo are left out of the GIF. Closing or reloading this page clears the list. Your originals and any GIFs you downloaded stay on your device.",
      },
      files: {
        label: "Pictures",
        choose: "Choose pictures",
        prompt: "or drop JPG, PNG or WebP files here",
        add: "Add more pictures",
        single: "1 picture",
        multiple: "{count} pictures",
        remove: "Remove",
        removeFile: "Remove {file}",
        rejected: "{file} can't be used.",
        exists:
          "The list already has a picture with the same name and size as {file}. To show it twice, add a renamed copy.",
        order: {
          up: "Move {file} up",
          down: "Move {file} down",
          moved: "{file} is now number {position} of {count}.",
        },
      },
      problems: {
        format: "{file} isn't a JPG, PNG or WebP image.",
        formatOrHeic:
          "{file} isn't a JPG, PNG or WebP image. Turn HEIC photos into JPGs with HEIC to JPG first.",
        heic: "{file} is a HEIC photo. Turn it into a JPG with HEIC to JPG first.",
        animated: "{file} is animated. Only still pictures can be used here.",
        damaged: "{file} is damaged, or too big for this device.",
        blocked:
          "This browser blocks pages from reading images, so {file} can't be put into a GIF. Allow canvas access for this site, or use another browser.",
        unsupported:
          "This browser is too old to work on images, so {file} can't be put into a GIF. Update it, or use another one.",
        unread: "{file} can't be read. Try to add it again.",
      },
      now: "{dimensions} pixels",
      timing: {
        label: "Time",
        same: "The same for all",
        own: "Each its own",
        seconds: "Seconds per picture",
        row: "Seconds",
        rowFor: "Seconds for {file}",
        error: "Enter {least} to {most} seconds.",
        hint: "At least {least}, as browsers slow down anything faster.",
      },
      loop: {
        label: "Repeat",
        endless: "Forever",
        counted: "Set number",
        plays: "Times it runs",
        error: "Enter a whole number from 1 to {most}.",
      },
      size: {
        width: "Width",
        height: "Height",
        locked: "Keep the shape of the first picture",
        error: "Enter a whole number from 1 to {most}.",
      },
      fitting: {
        label: "Pictures of another shape",
        fit: "Show them whole",
        fitHint: "With space beside them.",
        fill: "Fill the GIF",
        fillHint: "Cuts off their edges.",
      },
      background: {
        label: "Background",
        color: "A color",
        colorHint: "Shows wherever a picture is see-through or has space beside it.",
        clear: "See-through",
        clearHint: "A GIF has nothing half see-through, so soft edges and shadows turn hard.",
        pick: "Background color",
      },
      mixed: {
        label: "Smooth out colors with fine dots",
        hint: "Each picture gets at most 255 colors. Dots of two colors hide steps in skies and shadows, and look grainy up close.",
        larger: "Here, they make the GIF about {percent} larger.",
        smaller: "Here, they make the GIF about {percent} smaller.",
        none: "Here, they hardly change the size of the GIF.",
      },
      adjusted:
        "This browser fits the colors of some of these pictures to your screen, so they may be a little off in the GIF.",
      enlarged: "Some pictures are smaller than the GIF, so they get blurry.",
      looking: "Looking at your pictures…",
      few: "Add at least two pictures.",
      limit:
        "That is too much for a GIF with {count} pictures. Make it {dimensions} pixels or smaller, or remove some pictures.",
      guessing: "Working out how large the GIF gets…",
      guess: "The GIF will have about {size} and take {seconds} seconds.",
      rough:
        "The GIF will take {seconds} seconds and have roughly {size}. That is a guess from some of the pictures, and can be off by half or more.",
      make: "Create GIF",
      making: "Creating the GIF",
      stop: "Stop",
      stopped: "Stopped.",
      done: "Your GIF is ready: {size}, {dimensions} pixels.",
      preview: "Your GIF",
      play: "Play",
      pause: "Stop playing",
      download: "Download",
      retry: "Try again",
      unloaded: "The tool couldn't be loaded. Check your connection and try again.",
      failures: {
        unread: "The GIF couldn't be made, as a file can't be read. Add the pictures again.",
        changed: "The GIF couldn't be made, as a file has changed. Add the pictures again.",
        blocked:
          "The GIF couldn't be made, as this browser blocks pages from reading images. Allow canvas access for this site, or use another browser.",
        load: "The GIF couldn't be made, as part of the page didn't load. Check your connection and try again.",
        unsupported:
          "The GIF couldn't be made, as this browser lacks something the page needs. Update it, or use another one.",
        device:
          "The GIF couldn't be made. It may be too much for this device. Try a smaller size or fewer pictures.",
      },
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
