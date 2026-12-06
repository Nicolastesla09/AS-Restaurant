// Street name plates (v7 fix): the level-of-detail, size, packing and decluttering rules, pure (no three, no DOM) so they are unit-tested.
// The names are the street names OpenStreetMap writes (tools/osm/extract_city.mjs merged the pieces of one street and chose where the plates
// sit: along the road, a few blocks apart). They are place names, not businesses.
//   * default view and closer (half view height under HIDE_BELOW metres): only the two small signs of the corner (rank 0);
//   * mid zoom: every street in view (ranks 1 and 2; the corner signs hand over to a plate on the carriageway of the same two streets);
//   * city view (half view height above MID_UNTIL): the main avenues and streets only (rank 1);
// the quality tier caps how many show at once (Battery saver: the corner signs only, nothing at mid zoom or the city view), and whatever is
// left is thinned by priority so that no two plates overlap on screen.

export interface StreetPlate {
  n: string;
  x: number;
  z: number;
  /** Rotation about the vertical axis (radians): the plate reads along the street. */
  rotY: number;
  /** 0 = corner sign, 1 = main avenue or street, 2 = other named street. */
  r: 0 | 1 | 2;
}

export interface PlateView {
  /** Ground point under the middle of the screen (metres) and half of the view height in metres. */
  cx: number;
  cz: number;
  halfH: number;
  /** Width over height of the viewport. */
  aspect: number;
  /** Viewport height in CSS pixels (so a plate stays readable on a phone). */
  viewHpx: number;
}

export type PlateTier = 'high' | 'medium' | 'low' | 'saver';
/** Most plates at once per quality tier. */
export const MAX_PLATES: Record<PlateTier, number> = { high: 40, medium: 30, low: 20, saver: 2 };
/** Half view height (m) under which only the corner signs show: the default view is about 18 m, the player's closest 7 m. */
export const HIDE_BELOW = 42;
/** Half view height (m) above which only the main streets stay (the widest city view is about 330 m). */
export const MID_UNTIL = 175;

const PITCH = (50 * Math.PI) / 180;
const CAP_H_MIN = 1.8;
const CAP_H_MAX = 26;

/** Height of a plate in metres of ground: a fixed share of the view, never under 22 CSS pixels (the ground is foreshortened by the pitch). */
export function plateHeightM(view: Pick<PlateView, 'halfH' | 'viewHpx'>): number {
  const h = 2 * view.halfH * Math.max(0.034, 22 / Math.max(1, view.viewHpx));
  return Math.max(CAP_H_MIN, Math.min(CAP_H_MAX, h));
}

/** Width over height of a plate for a name (the atlas draws the same ratio). */
export function plateAspect(name: string): number {
  return Math.min(12, 0.36 * name.length + 1.1);
}

/** The ranks that show at this view, or none (saver: the corner signs only). */
export function ranksAt(halfH: number, tier: PlateTier): readonly number[] {
  if (halfH < HIDE_BELOW) return [0];
  if (tier === 'saver') return [];
  return halfH <= MID_UNTIL ? [1, 2] : [1];
}

/** Which of `plates` show now: indices in drawing order. */
export function visiblePlates(plates: readonly StreetPlate[], view: PlateView, tier: PlateTier = 'high'): number[] {
  const ranks = ranksAt(view.halfH, tier);
  if (ranks.length === 0) return [];
  const h = plateHeightM(view);
  const marginX = view.halfH * view.aspect + h * 6;
  const marginZ = view.halfH / Math.sin(PITCH) + h * 6;
  const cand: Array<{ i: number; d: number; box: [number, number, number, number] }> = [];
  plates.forEach((p, i) => {
    if (!ranks.includes(p.r)) return;
    if (Math.abs(p.x - view.cx) > marginX || Math.abs(p.z - view.cz) > marginZ) return;
    const w = h * plateAspect(p.n);
    // axis-aligned box of the rotated plate
    const c = Math.abs(Math.cos(p.rotY));
    const s = Math.abs(Math.sin(p.rotY));
    const hx = (w * c + h * s) / 2;
    const hz = (w * s + h * c) / 2;
    cand.push({ i, d: Math.hypot(p.x - view.cx, p.z - view.cz), box: [p.x - hx, p.x + hx, p.z - hz, p.z + hz] });
  });
  // the corner signs first, then one plate per street (the nearest to the middle), then the rest; main streets before the others
  const seen = new Set<string>();
  const order = cand
    .map((c) => {
      const p = plates[c.i];
      return { ...c, first: p.r === 0 ? 0 : 1, rank: p.r };
    })
    .sort((a, b) => a.d - b.d);
  const firstOfName: typeof order = [];
  const rest: typeof order = [];
  for (const c of order) {
    const key = plates[c.i].n;
    if (c.rank === 0 || !seen.has(key)) {
      if (c.rank !== 0) seen.add(key);
      firstOfName.push(c);
    } else rest.push(c);
  }
  const sorted = [...firstOfName.sort((a, b) => a.rank - b.rank || a.d - b.d), ...rest.sort((a, b) => a.rank - b.rank || a.d - b.d)];
  const cap = MAX_PLATES[tier];
  const chosen: typeof order = [];
  const gap = h * 0.25;
  for (const c of sorted) {
    if (chosen.length >= cap) break;
    if (chosen.some((o) => c.box[0] < o.box[1] + gap && c.box[1] > o.box[0] - gap && c.box[2] < o.box[3] + gap && c.box[3] > o.box[2] - gap)) continue;
    chosen.push(c);
  }
  return chosen.map((c) => c.i);
}

export interface PackedCell {
  /** Pixel box in the atlas and the same as texture coordinates (v up). */
  x: number;
  y: number;
  w: number;
  h: number;
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

/** Row height of the atlas in pixels and the empty border around each cell (so the mipmaps do not bleed). */
export const CELL_H = 64;
export const GUTTER = 8;

/** Shelf packing of one cell per name: rows of CELL_H, filled left to right, a new row when the next does not fit. Pure. */
export function packNames(names: readonly string[], width = 2048): { cells: PackedCell[]; width: number; height: number } {
  const raw: Array<{ x: number; y: number; w: number }> = [];
  let x = GUTTER;
  let y = GUTTER;
  for (const n of names) {
    const w = Math.min(width - 2 * GUTTER, Math.round(CELL_H * plateAspect(n)));
    if (x + w + GUTTER > width) {
      x = GUTTER;
      y += CELL_H + GUTTER;
    }
    raw.push({ x, y, w });
    x += w + GUTTER;
  }
  const height = names.length === 0 ? CELL_H + 2 * GUTTER : y + CELL_H + GUTTER;
  const cells = raw.map((r) => ({ x: r.x, y: r.y, w: r.w, h: CELL_H, u0: r.x / width, u1: (r.x + r.w) / width, v0: 1 - (r.y + CELL_H) / height, v1: 1 - r.y / height }));
  return { cells, width, height };
}
