// Palette swaps and face swaps for the character atlas (tools/blender/char_atlas.py contract, chars_layout.json).
// Every character vertex sits on the centre of a swatch cell. Parts are authored on "channel" cells (CH_SKIN, CH_TOP, ...);
// a look maps each channel colour to a palette swatch by moving the vertex UV to that swatch's cell. No textures are
// created per character: one atlas, one material, so all characters batch into one state.
// UVs here are glTF UVs: u = x / width, v = y / height with y measured from the top of the image.

export interface CharLayout {
  atlas: { w: number; h: number };
  swatch: { cellPx: number; cols: number; rows: number; paletteRows: string[]; skinRow0: number; hairRow0: number };
  skins: Record<string, number>;
  hairs: Record<string, number>;
  channels: Record<string, { row: number; cols: Record<string, number> }>;
  faces: {
    originPx: [number, number];
    cellPx: number;
    cols: number;
    rows: number;
    cells: Record<string, [number, number]>;
    default: string;
    blinkSec: [number, number];
    /** Blender convention (v from the bottom): [u0, v0, u1, v1]. */
    uvRects: Record<string, [number, number, number, number]>;
  };
}

export type ChannelMap = Record<string, Record<string, string>>;

/** [row, col] of a swatch spec: `jade:3` (palette), `skin_tan:3`, `hair_black:3`. */
export function swatchCell(spec: string, layout: CharLayout): [number, number] {
  const [name, stepText] = spec.split(':');
  const step = stepText === undefined ? 3 : Number(stepText);
  if (!Number.isInteger(step) || step < 0 || step >= layout.swatch.cols) throw new Error(`bad swatch step in "${spec}"`);
  if (name in layout.skins) return [layout.skins[name], step];
  if (name in layout.hairs) return [layout.hairs[name], step];
  const row = layout.swatch.paletteRows.indexOf(name);
  if (row < 0) throw new Error(`unknown swatch "${spec}"`);
  return [row, step];
}

export interface CharacterLook {
  skin: string;
  hair: { style: string; color: string };
  top: { style: string; [slot: string]: string };
  bottom: { style: string; [slot: string]: string };
  shoes: Record<string, string>;
  acc?: Array<{ name: string; [slot: string]: string }>;
  apron?: { kind: string; main: string; trim: string; ties: string };
  scale?: number;
  wide?: number;
  role?: string;
  props?: string[];
  /** Hat fit for this look (v6 9): `scale` about the hat base, `lift` in metres. Written by tools/blender/looks.py. */
  hatFit?: { scale: number; lift: number; [hat: string]: { scale: number; lift: number } | number };
}

const without = (o: Record<string, string>, ...keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

/** Channel colour assignments for one look (port of look_maps in tools/blender/preview_chars.py). */
export function lookChannels(look: CharacterLook): ChannelMap {
  const s = look.skin;
  const h = look.hair.color;
  const map: ChannelMap = {
    CH_SKIN: { base: `${s}:3`, shade: `${s}:1`, blush: `${s}:7`, lip: 'red:4', ear: `${s}:2` },
    CH_SHOE: { ...look.shoes },
    CH_HAIR: { base: `${h}:3`, light: `${h}:5`, dark: `${h}:1` },
    CH_TOP: without(look.top, 'style') as Record<string, string>,
    CH_BOT: without(look.bottom, 'style') as Record<string, string>,
  };
  for (const a of look.acc ?? []) {
    map.CH_ACC = { ...(map.CH_ACC ?? {}), ...without(a as Record<string, string>, 'name') };
    // accessories reuse the top channel for their own main/accent colours (see the Blender preview)
    map.CH_TOP = { ...map.CH_TOP, main: a.main ?? map.CH_TOP.main, accent: a.second ?? map.CH_TOP.accent };
  }
  if (look.apron) map.CH_APRON = { main: look.apron.main, trim: look.apron.trim, ties: look.apron.ties };
  return map;
}

/** Source cell key (row * cols + col) to target cell, for the channel colours that a map overrides. */
export function buildRemap(layout: CharLayout, map: ChannelMap): Map<number, [number, number]> {
  const out = new Map<number, [number, number]>();
  const cols = layout.swatch.cols;
  for (const [channel, slots] of Object.entries(map)) {
    const ch = layout.channels[channel];
    if (!ch) continue;
    for (const [slot, spec] of Object.entries(slots)) {
      const col = ch.cols[slot];
      if (col === undefined) continue;
      out.set(ch.row * cols + col, swatchCell(spec, layout));
    }
  }
  return out;
}

/** Rewrites the UV pairs of `uv` (interleaved u, v) between vertex `from` and `to` according to `remap`. Returns how many moved. */
export function applyRemap(uv: { getX(i: number): number; getY(i: number): number; setXY(i: number, x: number, y: number): unknown }, from: number, to: number, remap: Map<number, [number, number]>, layout: CharLayout): number {
  const { cellPx, cols } = layout.swatch;
  const { w, h } = layout.atlas;
  let moved = 0;
  for (let i = from; i < to; i++) {
    const col = Math.floor((uv.getX(i) * w) / cellPx);
    const row = Math.floor((uv.getY(i) * h) / cellPx);
    if (col < 0 || col >= cols || row < 0) continue;
    const target = remap.get(row * cols + col);
    if (!target) continue;
    uv.setXY(i, ((target[1] + 0.5) * cellPx) / w, ((target[0] + 0.5) * cellPx) / h);
    moved++;
  }
  return moved;
}

/** glTF-convention UV rectangle [u0, v0, u1, v1] (v from the top) of a face state. */
export function faceRect(layout: CharLayout, state: string): [number, number, number, number] {
  const r = layout.faces.uvRects[state] ?? layout.faces.uvRects[layout.faces.default];
  return [r[0], 1 - r[3], r[2], 1 - r[1]];
}

/** Maps a UV from the neutral face rectangle into the rectangle of `state`. */
export function faceUv(layout: CharLayout, state: string, u: number, v: number): [number, number] {
  const a = faceRect(layout, layout.faces.default);
  const b = faceRect(layout, state);
  return [b[0] + ((u - a[0]) / (a[2] - a[0])) * (b[2] - b[0]), b[1] + ((v - a[1]) / (a[3] - a[1])) * (b[3] - b[1])];
}
