// Canvas pointer math for the CSS-rotated phone layout (v6 11.3). The root is rotated with a CSS transform, so the canvas'
// getBoundingClientRect() is the axis-aligned box of the rotated canvas. `toLocal` maps a client point back to canvas-local
// CSS pixels (the unrotated element's own x right, y down) and `toLocalDelta` does the same for pointer deltas.
// Every canvas pointer handler (tap, pick, drag, pinch, tap to move) goes through these two. Pure: no DOM access.
export type Rotation = 0 | 90 | 270;

export interface RectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

/**
 * Rotation 90 is `rotate(90deg)` (clockwise: local x runs down the screen, local y runs left), 270 is `rotate(-90deg)`.
 * `rect` is the bounding box of the rotated element in client coordinates.
 */
export function toLocal(clientX: number, clientY: number, rect: RectLike, rotation: Rotation = 0): { x: number; y: number } {
  if (rotation === 90) return { x: clientY - rect.top, y: rect.right - clientX };
  if (rotation === 270) return { x: rect.bottom - clientY, y: clientX - rect.left };
  return { x: clientX - rect.left, y: clientY - rect.top };
}

/** A pointer movement on the screen as a movement in canvas-local axes. */
export function toLocalDelta(dx: number, dy: number, rotation: Rotation = 0): { x: number; y: number } {
  if (rotation === 90) return { x: dy, y: -dx };
  if (rotation === 270) return { x: -dy, y: dx };
  return { x: dx, y: dy };
}

/** The canvas-local size (width, height) of an element whose bounding box is `rect` under `rotation`. */
export function localSize(rect: Pick<RectLike, 'width' | 'height'>, rotation: Rotation = 0): { width: number; height: number } {
  return rotation === 0 ? { width: rect.width, height: rect.height } : { width: rect.height, height: rect.width };
}

/** The rotation the root asks for: `data-phone="rotated"` on an ancestor is a 90 degree CSS rotation. */
export function rotationOf(el: Element | null): Rotation {
  return el?.closest('[data-phone]')?.getAttribute('data-phone') === 'rotated' ? 90 : 0;
}
