// Visual-only randomness (blink timers, idle variants, ambient traffic, passers-by looks).
// Deliberately NOT built on src/sim/rng.ts: nothing drawn here may influence the simulation, and the simulation's
// streams must never be consumed by the renderer. Same seed gives the same visuals, which keeps screenshots stable.

/** Distinct from every sim stream seed so an accidental mix-up is visible in tests. */
export const VISUAL_SEED_SALT = 0x5eed_0f_71;

export interface VisualRng {
  /** Uniform in [0, 1). */
  next(): number;
  range(min: number, max: number): number;
  int(maxExclusive: number): number;
  pick<T>(items: readonly T[]): T;
  /** Independent child generator, so one actor's draws never shift another's. */
  fork(label: string): VisualRng;
}

function hash(label: string): number {
  let h = 2166136261;
  for (let i = 0; i < label.length; i++) {
    h ^= label.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32. */
export function createVisualRng(seed: number): VisualRng {
  let a = (seed ^ VISUAL_SEED_SALT) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng: VisualRng = {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (n) => Math.floor(next() * n),
    pick: (items) => items[Math.floor(next() * items.length)],
    fork: (label) => createVisualRng((a ^ hash(label)) >>> 0),
  };
  return rng;
}
