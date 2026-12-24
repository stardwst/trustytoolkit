import type { Size } from "@trustytoolkit/image/pixels"

/** How high or wide a long picture is on the page, in pixels. In full, nobody could press on it. */
export const short = 240

/** How many times longer than wide a picture has to be for that, or wider than high. */
const long = 2.5

/** Whether a picture has to be scrolled on the page, and which way. */
export const shapeOf = ({ width, height }: Size): "whole" | "tall" | "wide" => {
  if (height > width * long) return "tall"
  return width > height * long ? "wide" : "whole"
}
