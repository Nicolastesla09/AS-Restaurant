// The closing beat (v6.1 2.2): a small sequencer for "they hug, one kisses the other's cheek, the lights go off, they walk home
// side by side, the porch light comes on, the view fades, the day-end card appears". Pure: it only counts time and says which
// phase it is in; diorama/index.ts turns the phases into actor moves, clips, lights and the card. It never reads the clock.
export type BeatPhase = 'off' | 'gather' | 'talk' | 'hug' | 'kiss' | 'lights' | 'walk' | 'porch' | 'fade' | 'card';

/** Real seconds per phase; `walk` and `gather` end early when the walk is done or both have arrived. */
export const BEAT_SEC = {
  normal: { gather: 3.5, talk: 2.6, hug: 1.7, kiss: 1.0, lights: 1.5, walk: 8, fade: 1.5 },
  /** Reduced motion: four held poses (hug 1.2 s, cheek kiss 1 s, dark shop 1 s, lit porch 1.2 s), no walking, no easing. */
  reduced: { gather: 0, talk: 1.5, hug: 1.2, kiss: 1.0, lights: 1.0, porch: 1.2 },
} as const;
/** The walk ends and the porch light comes on after this share of the path (or the walk time above). */
export const PORCH_AT_FRACTION = 0.6;
export const BEAT_MAX_SEC = 20;

export interface BeatContext {
  /** Both stand at the hand-over spot. */
  arrived: boolean;
  /** Share of the walk home done (0..1). */
  pathFraction: number;
}

export interface ClosingBeat {
  readonly phase: BeatPhase;
  /** Seconds spent in the current phase. */
  readonly inPhase: number;
  /** Seconds since `start`. */
  readonly total: number;
  readonly skipped: boolean;
  readonly reduced: boolean;
  start(): BeatPhase[];
  /** Advances by `dtSec`; returns the phases entered (in order) during this step. */
  update(dtSec: number, ctx: BeatContext): BeatPhase[];
  skip(): BeatPhase[];
  reset(): void;
}

/** The order of phases for a motion setting. */
export function beatOrder(reduced: boolean): BeatPhase[] {
  return reduced ? ['gather', 'talk', 'hug', 'kiss', 'lights', 'porch', 'card'] : ['gather', 'talk', 'hug', 'kiss', 'lights', 'walk', 'fade', 'card'];
}

export function createClosingBeat(reduced: boolean): ClosingBeat {
  const order = beatOrder(reduced);
  const sec = (p: BeatPhase): number => {
    const t = (reduced ? BEAT_SEC.reduced : BEAT_SEC.normal) as Record<string, number>;
    return t[p] ?? Infinity;
  };
  let phase: BeatPhase = 'off';
  let inPhase = 0;
  let total = 0;
  let skipped = false;

  const enter = (p: BeatPhase, out: BeatPhase[]) => {
    phase = p;
    inPhase = 0;
    out.push(p);
  };
  const next = (out: BeatPhase[]) => {
    const i = order.indexOf(phase);
    if (i >= 0 && i < order.length - 1) enter(order[i + 1], out);
  };

  return {
    get phase() {
      return phase;
    },
    get inPhase() {
      return inPhase;
    },
    get total() {
      return total;
    },
    get skipped() {
      return skipped;
    },
    reduced,
    start() {
      const out: BeatPhase[] = [];
      total = 0;
      skipped = false;
      enter('gather', out);
      return out;
    },
    update(dtSec, ctx) {
      const out: BeatPhase[] = [];
      if (phase === 'off' || phase === 'card') return out;
      inPhase += dtSec;
      total += dtSec;
      // a phase can end more than once in one long step (a hidden tab), so loop; each pass consumes the phase's own time
      for (let guard = 0; guard < order.length && (phase as BeatPhase) !== 'card'; guard++) {
        const limit = sec(phase);
        let done = inPhase >= limit;
        if (phase === 'gather') done = ctx.arrived || inPhase >= limit;
        if (phase === 'walk') done = ctx.pathFraction >= PORCH_AT_FRACTION || inPhase >= limit;
        if (total >= BEAT_MAX_SEC - 0.001 && phase !== 'gather') done = true; // never longer than 20 s in all
        if (!done) break;
        const carry = Math.max(0, inPhase - limit);
        next(out);
        inPhase = Number.isFinite(carry) ? carry : 0;
      }
      return out;
    },
    skip() {
      const out: BeatPhase[] = [];
      if (phase === 'off' || phase === 'card') return out;
      skipped = true;
      enter('card', out);
      return out;
    },
    reset() {
      phase = 'off';
      inPhase = 0;
      total = 0;
      skipped = false;
    },
  };
}

/**
 * Where the overview camera is during the beat. `close` frames the pair warmly (hug and kiss), `follow` is a medium shot that
 * keeps them in view while they walk, `shop` is the dark shop from outside, `casita` the porch, `restore` gives the player's own
 * view back. Reduced motion uses the same shots as cuts (`cut: true`): no easing, no gliding.
 */
export type BeatShotKind = 'close' | 'follow' | 'shop' | 'casita' | 'restore';
export interface BeatShot {
  kind: BeatShotKind;
  cut: boolean;
}
/** Half of the view height in metres per shot, and the glide rate (1/s) of the normal version. */
export const SHOT_HALF_H = { close: 2.6, follow: 5.5, shop: 7, casita: 5 } as const;
export const SHOT_RATE = { close: 2.2, follow: 2.6 } as const;

/** The shot a phase starts (null: keep the current one). */
export function shotFor(phase: BeatPhase, reduced: boolean): BeatShot | null {
  if (reduced) {
    switch (phase) {
      case 'hug':
      case 'kiss':
        return { kind: 'close', cut: true };
      case 'lights':
        return { kind: 'shop', cut: true };
      case 'porch':
        return { kind: 'casita', cut: true };
      case 'card':
        return { kind: 'restore', cut: true };
      default:
        return null;
    }
  }
  switch (phase) {
    case 'talk':
    case 'hug':
    case 'kiss':
      return { kind: 'close', cut: false };
    case 'lights':
    case 'walk':
    case 'fade':
      return { kind: 'follow', cut: false };
    case 'card':
      return { kind: 'restore', cut: true };
    default:
      return null;
  }
}
