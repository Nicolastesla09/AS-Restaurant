// Names of real places over the city (v7): the level-of-detail and decluttering rules, pure (no three, no DOM) so they are unit-tested.
// The names come from OpenStreetMap exactly as written (tools/osm/place_names.mjs filtered them: civic, arts, historic, faith, school, park
// and tower names; no business or brand). Which of them show depends on how far the camera is pulled back:
//   * close (half view height under HIDE_BELOW metres: the default and the closer views): none, the game stays clean;
//   * tier 1 (big landmarks) from there on, up to the widest city view;
//   * tier 2 (the smaller names) only at mid zoom, where there is room for them;
// and whatever is left is thinned by priority so that no two labels overlap on screen.

export interface Place {
  /** The OSM name as written. */
  n: string;
  /** civic, arts, venue, faith, school, historic, park or tower. */
  k: string;
  /** 1 = big landmark, 2 = smaller. */
  t: 1 | 2;
  /** World metres (x east, z south). */
  x: number;
  z: number;
  /** Real height in metres (0 for a park). */
  h: number;
}

export interface PlaceView {
  /** Ground point under the middle of the screen (metres) and half of the view height in metres. */
  cx: number;
  cz: number;
  halfH: number;
  /** Width over height of the viewport. */
  aspect: number;
  /** Viewport height in CSS pixels (so a label stays readable on a phone). */
  viewHpx: number;
}

/** Half view height (m) under which no name shows: the default view is about 18 m, the player's closest 7 m. */
export const HIDE_BELOW = 42;
/** Half view height (m) above which only tier 1 stays (the widest city view is about 330 m). */
export const TIER2_UNTIL = 175;
/** Most labels at once per quality tier. */
export const MAX_SHOWN = { high: 16, medium: 12, low: 8, saver: 4 } as const;
export type PlaceTier = keyof typeof MAX_SHOWN;

const PITCH = (50 * Math.PI) / 180;

/** Height of a label in metres of ground: a fixed fraction of the view, never under 22 CSS pixels. */
export function labelHeightM(view: Pick<PlaceView, 'halfH' | 'viewHpx'>): number {
  return 2 * view.halfH * Math.max(0.034, 22 / Math.max(1, view.viewHpx));
}

/** Width over height of a label's box for a name (the atlas draws the same ratio). */
export function labelAspect(name: string): number {
  return Math.min(10, 0.6 * name.length + 1.8);
}

/** Which of `places` show now: indices, nearest to the priority order first. */
export function visiblePlaces(places: readonly Place[], view: PlaceView, tier: PlaceTier = 'high'): number[] {
  if (view.halfH < HIDE_BELOW) return [];
  const showT2 = view.halfH <= TIER2_UNTIL && tier !== 'saver';
  const hM = labelHeightM(view);
  const marginX = view.halfH * view.aspect + hM * 4;
  const marginZ = view.halfH / Math.sin(PITCH) + hM * 4;
  const chosen: Array<{ i: number; x0: number; x1: number; y0: number; y1: number }> = [];
  const cap = MAX_SHOWN[tier];
  for (let i = 0; i < places.length && chosen.length < cap; i++) {
    const p = places[i];
    if (p.t === 2 && !showT2) continue;
    if (Math.abs(p.x - view.cx) > marginX || Math.abs(p.z - view.cz) > marginZ) continue;
    // screen box in ground metres: x across, y up the screen (the roof line is higher on screen by cos(pitch) per metre of height)
    const w = hM * labelAspect(p.n);
    const sy = Math.max(0, p.h * 0.6) * Math.cos(PITCH) - p.z * Math.sin(PITCH);
    const box = { i, x0: p.x - w / 2, x1: p.x + w / 2, y0: sy, y1: sy + hM * 1.15 };
    if (chosen.some((c) => box.x0 < c.x1 + hM * 0.3 && box.x1 > c.x0 - hM * 0.3 && box.y0 < c.y1 + hM * 0.2 && box.y1 > c.y0 - hM * 0.2)) continue;
    chosen.push(box);
  }
  return chosen.map((c) => c.i);
}
