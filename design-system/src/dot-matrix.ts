type Point = { x: number; y: number }
type Dot = Point & { size: number; opacity: number; cross: boolean }
type Box = Pick<DOMRect, "left" | "right" | "top" | "bottom">

const smooth = (n: number) => {
  const x = Math.max(0, Math.min(n, 1))
  return x * x * (3 - 2 * x)
}

/** Cache the still drawing until the layout changes. Coordinates are CSS pixels. */
export const matrix = (width: number, height: number, boxes: Box[]): Dot[] => {
  const pitch = width < 600 ? 15 : 20
  const clearance = Math.max(55, Math.min(width * 0.14, 175))
  const dots: Dot[] = []
  for (let col = -Math.floor(width / 2 / pitch); col <= width / 2 / pitch; col++) {
    const x = Math.round(width / 2) + col * pitch
    const band = 0.5 + 0.29 * Math.sin((x / width) * 4.6 - 0.42)
    for (let row = 0; row * pitch < height; row++) {
      const y = row * pitch + pitch / 2
      let nearest = clearance ** 2
      for (const box of boxes) {
        const dx = Math.max(0, box.left - x, x - box.right)
        const dy = Math.max(0, box.top - y, y - box.bottom)
        nearest = Math.min(nearest, dx * dx + dy * dy)
      }
      const clear = smooth((Math.sqrt(nearest) - 5) / clearance)
      if (!clear) continue
      const wave = smooth(1 - Math.abs(y / height - band) / 0.24)
      dots.push({
        x,
        y,
        size: 1.6 + 0.9 * wave,
        opacity: clear * (0.19 + wave * 0.12),
        cross: (col + row * 4) % 19 === 0 && (row + col) % 3 === 0,
      })
    }
  }
  return dots
}

const draw = (ctx: CanvasRenderingContext2D, dots: Dot[], point: Point, strength: number) => {
  ctx.save()
  ctx.resetTransform()
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.restore()
  for (const dot of dots) {
    const dx = dot.x - point.x
    const dy = dot.y - point.y
    const heat = strength * smooth(1 - (dx * dx + dy * dy) / 100 ** 2)
    const x = dot.x + dx * heat * 0.17
    const y = dot.y + dy * heat * 0.17
    ctx.globalAlpha = dot.opacity * (1 + 2 * heat)
    if (dot.cross) {
      const r = 4 + heat * 2
      ctx.fillRect(x - r, y - 0.65, r * 2, 1.3)
      ctx.fillRect(x - 0.65, y - r, 1.3, r * 2)
    } else {
      const size = dot.size + heat * 3
      ctx.fillRect(x - size / 2, y - size / 2, size, size)
    }
  }
}

const approach = (from: number, to: number, threshold: number) =>
  Math.abs(to - from) < threshold ? to : from + (to - from) * 0.29

/** Mount once per surface. Observe stable containers so tool updates need no drawing code. */
export const mountDotMatrix = (canvas: HTMLCanvasElement, foreground: Iterable<Element>) => {
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  const elements = Array.from(foreground)
  const motion = matchMedia("(prefers-reduced-motion: no-preference) and (any-hover: hover)")
  let dots: Dot[] = []
  let point = { x: 0, y: 0 }
  let target = point
  let strength = 0
  let hovering = false
  let frame = 0
  let dirty = true

  const paint = () => {
    frame = 0
    if (dirty) {
      resize()
      dirty = false
    }
    const goal = hovering ? 0.4 : 0
    strength = approach(strength, goal, 0.01)
    point = {
      x: approach(point.x, target.x, 0.5),
      y: approach(point.y, target.y, 0.5),
    }
    draw(ctx, dots, point, strength)
    if (strength !== goal || point.x !== target.x || point.y !== target.y)
      frame = requestAnimationFrame(paint)
  }

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(paint)
  }

  const resize = () => {
    const { left, top, width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(6_000_000 / (width * height)))
    if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio)
    if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.fillStyle = getComputedStyle(canvas).color
    const boxes = elements
      .filter((el) => el.getClientRects().length)
      .map((el) => {
        const r = el.getBoundingClientRect()
        return {
          left: r.left - left,
          right: r.right - left,
          top: r.top - top,
          bottom: r.bottom - top,
        }
      })
    dots = matrix(width, height, boxes)
  }

  const invalidate = () => {
    dirty = true
    schedule()
  }

  const move = (event: PointerEvent) => {
    if (!motion.matches || event.pointerType === "touch") return
    const bounds = canvas.getBoundingClientRect()
    target = { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
    if (!strength) point = target
    hovering = true
    schedule()
  }
  const leave = () => {
    hovering = false
    if (!motion.matches) strength = 0
    schedule()
  }

  const observer = new ResizeObserver(invalidate)
  observer.observe(canvas)
  for (const element of elements) observer.observe(element)
  const events = new AbortController()
  const options = { passive: true, signal: events.signal }
  document.addEventListener("pointermove", move, options)
  document.addEventListener("pointerleave", leave, options)
  document.addEventListener("pointercancel", leave, options)
  window.addEventListener("blur", leave, options)
  window.addEventListener(
    "scroll",
    () => {
      hovering = false
      invalidate()
    },
    options,
  )
  motion.addEventListener("change", leave, options)
  return () => {
    events.abort()
    observer.disconnect()
    cancelAnimationFrame(frame)
  }
}
