// Seeded PRNG (mulberry32) with named streams.
// A stream's sequence depends only on (master seed, stream name), never on how much
// any other stream has been consumed. That keeps arrivals, orders and patience
// independent of how the simulation reacts to staffing changes.

export type StreamName = 'arrivals' | 'orders' | 'patience' | 'dialogue' | 'seating' | 'player' | 'banhmi' | 'drinks' | 'couple' | 'weather';
export const STREAM_NAMES: readonly StreamName[] = ['arrivals', 'orders', 'patience', 'dialogue', 'seating', 'player', 'banhmi', 'drinks', 'couple', 'weather'];

export interface Rng {
  readonly seed: number;
  /** Uniform float in [0, 1). */
  next(): number;
  /** Uniform integer in [0, maxExclusive). */
  int(maxExclusive: number): number;
  /** Uniform float in [min, max). */
  range(min: number, max: number): number;
  /** Index chosen with probability proportional to its weight. */
  weighted(weights: readonly number[]): number;
  /** Derive an independent stream from this rng's seed and a name (does not consume this rng). */
  fork(name: string): Rng;
}

function hashString(text: string): number {
  // FNV-1a, 32-bit.
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mix32(x: number): number {
  let h = x >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export function createRng(seed: number): Rng {
  const base = seed >>> 0;
  let a = base;
  const rng: Rng = {
    seed: base,
    next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(maxExclusive) {
      if (!(maxExclusive >= 1)) return 0;
      return Math.min(maxExclusive - 1, Math.floor(rng.next() * maxExclusive));
    },
    range(min, max) {
      return min + rng.next() * (max - min);
    },
    weighted(weights) {
      let total = 0;
      for (const w of weights) total += Math.max(0, w);
      // Always consume exactly one draw so streams stay aligned.
      const u = rng.next();
      if (total <= 0) return 0;
      let acc = 0;
      const target = u * total;
      for (let i = 0; i < weights.length; i++) {
        acc += Math.max(0, weights[i]);
        if (target < acc) return i;
      }
      return weights.length - 1;
    },
    fork(name) {
      return createRng(mix32(base ^ hashString(name)));
    },
  };
  return rng;
}

export type Streams = Record<StreamName, Rng>;

/** The named streams every simulation run uses, all derived from the master seed. */
export function createStreams(masterSeed: number): Streams {
  const master = createRng(masterSeed);
  return {
    arrivals: master.fork('arrivals'),
    orders: master.fork('orders'),
    patience: master.fork('patience'),
    dialogue: master.fork('dialogue'),
    seating: master.fork('seating'),
    player: master.fork('player'),
    banhmi: master.fork('banhmi'),
    drinks: master.fork('drinks'),
    couple: master.fork('couple'),
    weather: master.fork('weather'),
  };
}
