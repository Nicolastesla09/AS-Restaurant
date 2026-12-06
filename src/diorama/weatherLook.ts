// The look of each weather (v6.1 5): pure functions from the sim's snapshot weather to what the scene draws. No three.js here.
import type { SnapshotWeather } from '../sim/types.ts';
import type { WeatherId } from '../sim/weather.ts';
import type { SkyTint } from './sky.ts';

/** What the sky does at full strength for each state; `clear` does nothing at all. */
export const SKY_TINT: Record<WeatherId, SkyTint | null> = {
  clear: null,
  hot: { color: '#FFF0C8', amount: 0.3, sun: 1.05 },
  cloudy: { color: '#B9BEC6', amount: 0.55, sun: 0.65 },
  light_rain: { color: '#9AA3B0', amount: 0.6, sun: 0.55 },
  monsoon: { color: '#4A4F66', amount: 0.75, sun: 0.35 },
  dust: { color: '#C99A5B', amount: 0.7, sun: 0.6 },
  cool: { color: '#BFD3E6', amount: 0.3, sun: 0.85 },
  snow: { color: '#D6E2F0', amount: 0.55, sun: 0.7 },
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mixHex = (a: string, b: string, t: number) => `#${hex(a).map((v, i) => Math.round(lerp(v, hex(b)[i], t)).toString(16).padStart(2, '0')).join('')}`;

/** Tint at full strength scaled by the state's intensity (0 = clear, 1 = the full look). */
function scaled(id: WeatherId, intensity: number): SkyTint | null {
  const base = SKY_TINT[id];
  if (!base) return null;
  const k = Math.min(1, Math.max(0, intensity));
  return { color: base.color, amount: base.amount * k, sun: lerp(1, base.sun, k) };
}

/** The sky tint now: the state's look, or the blend from the previous state during a ramp. Null means the clear look exactly. */
export function skyTintFor(w: Pick<SnapshotWeather, 'id' | 'from' | 't' | 'intensity'>): SkyTint | null {
  const to = scaled(w.id, w.intensity);
  if (!w.from || w.t >= 1) return to;
  const from = scaled(w.from, 0.8); // the old state's own strength is not in the snapshot; a typical one
  if (!from && !to) return null;
  const a = from ?? { color: to!.color, amount: 0, sun: 1 };
  const b = to ?? { color: from!.color, amount: 0, sun: 1 };
  const t = Math.min(1, Math.max(0, w.t));
  return { color: mixHex(a.color, b.color, t), amount: lerp(a.amount, b.amount, t), sun: lerp(a.sun, b.sun, t) };
}

/**
 * What the player picked, as the display sees it: the destination at its own strength, no ramp. The sim ramps the real weather over
 * game time (a frozen clock never finishes a ramp), but the chip, the panel and the scene must show a pick at once.
 */
export function settledWeather<T extends Pick<SnapshotWeather, 'from' | 't' | 'intensity' | 'tempF'> & { target?: { intensity: number; tempF: number } }>(w: T): T {
  if (!w.target) return w;
  return { ...w, from: null, t: 1, intensity: w.target.intensity, tempF: w.target.tempF };
}

/** A tint partway between two (null is the clear look): the colour follows the one that is there; amount and sun blend. */
export function blendTint(a: SkyTint | null, b: SkyTint | null, t: number): SkyTint | null {
  if (!a && !b) return null;
  const k = Math.min(1, Math.max(0, t));
  if (k >= 1) return b;
  if (k <= 0) return a;
  const x = a ?? { color: b!.color, amount: 0, sun: 1 };
  const y = b ?? { color: a!.color, amount: 0, sun: 1 };
  return { color: mixHex(x.color, y.color, k), amount: lerp(x.amount, y.amount, k), sun: lerp(x.sun, y.sun, k) };
}
