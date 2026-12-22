// jsdom has no layout, so it lacks these two, which Ark UI's select calls when it opens.
globalThis.ResizeObserver = class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
Element.prototype.scrollTo = (): void => {}
