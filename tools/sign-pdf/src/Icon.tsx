const icons = {
  left: "m15 5-7 7 7 7",
  right: "m9 5 7 7-7 7",
  up: "m5 15 7-7 7 7",
  down: "m5 9 7 7 7-7",
  smaller: "M5 12h14",
  larger: "M12 5v14M5 12h14",
  remove: "m6 6 12 12M18 6 6 18",
} as const

export type IconName = keyof typeof icons

export const Icon = ({ name }: { name: IconName }) => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none">
    <path d={icons[name]} stroke="currentColor" strokeWidth="1.7" />
  </svg>
)
