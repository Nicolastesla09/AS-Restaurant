// Quality tiers (plan 9.4, perf pass): Battery saver / Low / Medium / High with caps, an adaptive controller that keeps
// watching the frame time for the whole session (steps down fast, up slowly, never flaps) and an override hook for the
// settings screen. Pure logic so it can be tested without a browser.

export type QualityTier = 'saver' | 'low' | 'medium' | 'high';

/** Lightest first. */
export const TIER_ORDER: readonly QualityTier[] = ['saver', 'low', 'medium', 'high'];

export type ShadowMode = 'off' | 'static' | 'dynamic';
export type AaMode = 'none' | 'fxaa' | 'smaa';

export interface QualitySettings {
  tier: QualityTier;
  maxPixelRatio: number;
  /** Render scale applied on top of the device pixel ratio on very sharp screens (dpr >= 2.5, i.e. most phones); 1 = none. */
  hiDpiScale: number;
  /** Draw through the post-processing composer (false: the scene goes straight to the screen with the browser's MSAA). */
  post: boolean;
  ao: 'off' | 'low' | 'medium';
  bloomAtNight: boolean;
  tiltShift: boolean;
  /** Anti-aliasing inside the composer (the direct path uses the context's MSAA). */
  aa: AaMode;
  shadowMapSize: number;
  /**
   * off: no shadows. static: the map is rendered once for the static scenery and again only when the sun has moved noticeably
   * (people and cars cast nothing). dynamic: refreshed at most every `shadowEveryMs`, people and cars cast.
   */
  shadows: ShadowMode;
  shadowEveryMs: number;
  /** Frame cap (0 = the display's rate). */
  fpsCap: number;
  maxGuests: number;
  maxCars: number;
  /** Extra ambient street vehicles on top of the lane cars (still within maxCars on low and medium). */
  ambientCars: number;
  maxPassers: number;
  /** Most name labels drawn at once (the two staff first). */
  maxLabels: number;
  /** Labels over the cap collapse to dots (false: they are not drawn at all; the played and focused one always stay). */
  labelDots: boolean;
  /** Weather effects (v6.1 10): min = sky tint and haze only, low / full = rain and wet ground too. */
  weatherFx: 'min' | 'low' | 'full';
  /** Rain streaks at a full storm (0 = none). */
  rainDrops: number;
  /** The east and west blocks (v6.1 8): drawn on Medium and High only. */
  cityDetail: boolean;
}

export const QUALITY: Record<QualityTier, QualitySettings> = {
  saver: {
    tier: 'saver', maxPixelRatio: 1, hiDpiScale: 0.75, post: false, ao: 'off', bloomAtNight: false, tiltShift: false, aa: 'none',
    shadowMapSize: 1024, shadows: 'static', shadowEveryMs: 0, fpsCap: 30,
    maxGuests: 8, maxCars: 4, ambientCars: 0, maxPassers: 0, maxLabels: 4, labelDots: false, weatherFx: 'min', rainDrops: 0, cityDetail: false
  },
  low: {
    tier: 'low', maxPixelRatio: 1, hiDpiScale: 1, post: false, ao: 'off', bloomAtNight: false, tiltShift: false, aa: 'none',
    shadowMapSize: 1024, shadows: 'dynamic', shadowEveryMs: 60, fpsCap: 0,
    maxGuests: 15, maxCars: 8, ambientCars: 2, maxPassers: 2, maxLabels: 8, labelDots: true, weatherFx: 'low', rainDrops: 500, cityDetail: false
  },
  medium: {
    tier: 'medium', maxPixelRatio: 1.5, hiDpiScale: 1, post: true, ao: 'low', bloomAtNight: true, tiltShift: false, aa: 'fxaa',
    shadowMapSize: 2048, shadows: 'dynamic', shadowEveryMs: 30, fpsCap: 0,
    maxGuests: 25, maxCars: 12, ambientCars: 4, maxPassers: 4, maxLabels: 12, labelDots: true, weatherFx: 'full', rainDrops: 1000, cityDetail: true
  },
  high: {
    tier: 'high', maxPixelRatio: 2, hiDpiScale: 1, post: true, ao: 'medium', bloomAtNight: true, tiltShift: true, aa: 'smaa',
    shadowMapSize: 2048, shadows: 'dynamic', shadowEveryMs: 30, fpsCap: 0,
    maxGuests: 30, maxCars: 12, ambientCars: 8, maxPassers: 6, maxLabels: 16, labelDots: true, weatherFx: 'full', rainDrops: 1800, cityDetail: true
  },
};

/** Pixel ratio the renderer uses for a tier on a screen with this device pixel ratio. */
export function pixelRatioFor(q: Pick<QualitySettings, 'maxPixelRatio' | 'hiDpiScale'>, dpr: number): number {
  const d = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const capped = Math.min(d, q.maxPixelRatio);
  return d >= 2.5 ? capped * q.hiDpiScale : capped;
}

// ---------------------------------------------------------------------------------------------- where to start

export interface DeviceHints {
  coarsePointer?: boolean;
  /** CSS pixels of the shorter screen side. */
  shortSide?: number;
  saveData?: boolean;
  /** navigator.deviceMemory in GB when the browser tells. */
  memoryGb?: number;
}

/** Phones and small touch screens: they start on Low and may climb to Medium, never High. */
export function isPhoneLike(h: DeviceHints): boolean {
  return h.coarsePointer === true || (h.shortSide !== undefined && h.shortSide < 600);
}

export function startTierFor(h: DeviceHints): QualityTier {
  if (h.saveData || (h.memoryGb !== undefined && h.memoryGb <= 2)) return 'saver';
  return isPhoneLike(h) ? 'low' : 'medium';
}

export function ceilingFor(h: DeviceHints): QualityTier {
  return isPhoneLike(h) ? 'medium' : 'high';
}

export function deviceHints(): DeviceHints {
  if (typeof window === 'undefined') return {};
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return {
    coarsePointer: typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)').matches : false,
    // the screen, not the window: a narrow desktop window is still a PC
    shortSide: Math.min(window.screen?.width || Infinity, window.screen?.height || Infinity),
    saveData: nav.connection?.saveData === true,
    memoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
  };
}

// ---------------------------------------------------------------------------------------------- adaptive controller

/** Step down when the average frame time stays above this for DOWN_WINDOW_MS (about 30 fps). */
export const DOWN_MS = 33;
export const DOWN_WINDOW_MS = 3000;
/** Step up only when the average over UP_WINDOW_MS is at or under UP_MS (UP_CAPPED_MS when the tier caps its frame rate). */
export const UP_MS = 22;
export const UP_CAPPED_MS = 35;
/** A capped loop (30 fps cap: frames come about 33 ms apart even when the device is idle) steps down only above this, about 25 fps. */
export const DOWN_CAPPED_MS = 40;
/** Phones draw at most this many frames a second whatever the tier: a 120 Hz screen gains nothing from more on this scene. */
export const PHONE_FPS_CAP = 30;
export const UP_WINDOW_MS = 20000;
/** Frames right after a tier change are ignored (shader compiles, buffer re-allocation). */
export const SETTLE_MS = 1800;
/** After stepping down from a tier it is off limits for this long; a probe that fails again doubles it (up to the maximum). */
export const BAN_MS = 60000;
export const BAN_MAX_MS = 15 * 60000;
/** A gap longer than this is a hidden tab or a debugger pause, not a slow frame. */
export const GAP_MS = 1500;
/** One slow frame counts at most this long. */
const FRAME_CLAMP_MS = 500;

export interface QualityOptions {
  start?: QualityTier;
  /** Highest tier the controller may climb to on its own (an override can go beyond). */
  ceiling?: QualityTier;
  /** Measuring windows; the defaults are the shipped constants (tests shorten them). */
  downMs?: number;
  downWindowMs?: number;
  upMs?: number;
  upCappedMs?: number;
  downCappedMs?: number;
  /** Frame cap of the device for every tier (phones); a tier's own cap wins when it is lower. 0 = none. */
  frameCap?: number;
  upWindowMs?: number;
  settleMs?: number;
  banMs?: number;
}

export interface QualityController {
  readonly settings: QualitySettings;
  /** True once the tier is known to be steady for now: an override is set or the first window completed without a change. */
  readonly settled: boolean;
  /** Feed one frame duration; returns the new settings when the tier changed. */
  frame(dtMs: number): QualitySettings | null;
  /** Forgets the running window (the loop was paused: hidden tab, offscreen canvas). */
  resetWindow(): void;
  /** Settings override ('auto' returns to watching from the current tier). */
  override(tier: QualityTier | 'auto'): QualitySettings;
  /** Frames a second the loop may draw right now (the tier's cap or the device's), 0 = the display's rate. */
  readonly fpsCap: number;
  readonly forced: QualityTier | null;
  /** Why the last automatic change happened. */
  readonly lastChange: { from: QualityTier; to: QualityTier; reason: 'slow' | 'fast'; avgMs: number } | null;
  onChange(fn: (s: QualitySettings) => void): () => void;
}

const idx = (t: QualityTier) => TIER_ORDER.indexOf(t);

export function createQuality(startOrOptions: QualityTier | QualityOptions = 'medium', legacyMeasureMs?: number): QualityController {
  const o: QualityOptions = typeof startOrOptions === 'string' ? { start: startOrOptions } : startOrOptions;
  void legacyMeasureMs;
  const downMs = o.downMs ?? DOWN_MS;
  const downWindow = o.downWindowMs ?? DOWN_WINDOW_MS;
  const upMs = o.upMs ?? UP_MS;
  const upCappedMs = o.upCappedMs ?? UP_CAPPED_MS;
  const downCappedMs = o.downCappedMs ?? DOWN_CAPPED_MS;
  const frameCap = o.frameCap ?? 0;
  const capOf = () => (settings.fpsCap > 0 && frameCap > 0 ? Math.min(settings.fpsCap, frameCap) : settings.fpsCap || frameCap);
  const upWindow = o.upWindowMs ?? UP_WINDOW_MS;
  const settleMs = o.settleMs ?? SETTLE_MS;
  const banBase = o.banMs ?? BAN_MS;
  const ceiling = o.ceiling ?? 'high';

  let tier: QualityTier = o.start ?? 'medium';
  let settings = QUALITY[tier];
  let forced: QualityTier | null = null;
  let clock = 0; // controller time: the sum of the frame times it was fed (a pause does not advance it)
  let settleLeft = settleMs;
  let lastChange: QualityController['lastChange'] = null;
  let settled = false;
  // one-second buckets of frame time: the last 3 decide a step down, the last 20 a step up
  type Bucket = { sum: number; n: number; max: number };
  let buckets: Bucket[] = [];
  let cur: Bucket = { sum: 0, n: 0, max: 0 };
  let curMs = 0;
  const bannedUntil = new Map<QualityTier, number>();
  const banLen = new Map<QualityTier, number>();
  const steppedUpAt = new Map<QualityTier, number>();
  const listeners = new Set<(s: QualitySettings) => void>();

  const clearWindow = () => {
    buckets = [];
    cur = { sum: 0, n: 0, max: 0 };
    curMs = 0;
  };
  const apply = (next: QualityTier) => {
    if (next === tier) return;
    tier = next;
    settings = QUALITY[next];
    settleLeft = settleMs;
    clearWindow();
    for (const fn of listeners) fn(settings);
  };
  const avgOf = (list: Bucket[]) => {
    let s = 0;
    let n = 0;
    for (const b of list) {
      s += b.sum;
      n += b.n;
    }
    return n ? s / n : 0;
  };

  const evaluate = (): boolean => {
    const downN = Math.max(1, Math.round(downWindow / 1000));
    const upN = Math.max(1, Math.round(upWindow / 1000));
    if (buckets.length >= downN) {
      const recent = buckets.slice(-downN);
      const avg = avgOf(recent);
      if (avg > (capOf() > 0 ? downCappedMs : downMs) && idx(tier) > 0) {
        const from = tier;
        // a step up that fails again soon doubles the ban on that tier
        const upAt = steppedUpAt.get(from);
        const prev = banLen.get(from) ?? banBase / 2;
        const len = upAt !== undefined && clock - upAt < 3 * banBase ? Math.min(BAN_MAX_MS, prev * 2) : banBase;
        banLen.set(from, len);
        bannedUntil.set(from, clock + len);
        lastChange = { from, to: TIER_ORDER[idx(tier) - 1], reason: 'slow', avgMs: avg };
        apply(TIER_ORDER[idx(tier) - 1]);
        return true;
      }
    }
    if (buckets.length >= upN && idx(tier) < idx(ceiling)) {
      const next = TIER_ORDER[idx(tier) + 1];
      if (clock >= (bannedUntil.get(next) ?? 0)) {
        const recent = buckets.slice(-upN);
        const limit = capOf() > 0 ? upCappedMs : upMs;
        const avg = avgOf(recent);
        const worst = Math.max(...recent.map((b) => (b.n ? b.sum / b.n : 0)));
        if (avg <= limit && worst <= limit * 1.3) {
          const from = tier;
          steppedUpAt.set(next, clock);
          lastChange = { from, to: next, reason: 'fast', avgMs: avg };
          apply(next);
          return true;
        }
      }
    }
    return false;
  };

  return {
    get settings() {
      return settings;
    },
    get settled() {
      return forced !== null || settled;
    },
    get fpsCap() {
      return capOf();
    },
    get forced() {
      return forced;
    },
    get lastChange() {
      return lastChange;
    },
    frame(dtMs) {
      if (forced || !(dtMs > 0)) return null;
      if (dtMs > GAP_MS) {
        clearWindow(); // a hidden tab or a debugger pause: start the window over
        return null;
      }
      const dt = Math.min(dtMs, FRAME_CLAMP_MS);
      clock += dt;
      if (settleLeft > 0) {
        settleLeft -= dt;
        return null;
      }
      cur.sum += dt;
      cur.n++;
      if (dt > cur.max) cur.max = dt;
      curMs += dt;
      if (curMs < 1000) return null;
      buckets.push(cur);
      const keep = Math.max(Math.round(upWindow / 1000), Math.round(downWindow / 1000));
      if (buckets.length > keep) buckets.shift();
      cur = { sum: 0, n: 0, max: 0 };
      curMs = 0;
      if (buckets.length >= Math.round(downWindow / 1000)) settled = true;
      return evaluate() ? settings : null;
    },
    resetWindow() {
      clearWindow();
      settleLeft = Math.max(settleLeft, 300);
    },
    override(tier2) {
      if (tier2 === 'auto') {
        forced = null;
        clearWindow();
        settleLeft = settleMs;
        return settings;
      }
      forced = tier2;
      apply(tier2);
      return settings;
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

// ---------------------------------------------------------------------------------------------- remembering the tier

export const AUTO_TIER_KEY = 'mini_phoenix_auto_tier_v1';

/** The tier the adaptive controller settled on last time (so the next visit starts there), or null. */
export function loadAutoTier(storage: Pick<Storage, 'getItem'> | null): QualityTier | null {
  try {
    const v = storage?.getItem(AUTO_TIER_KEY);
    return (TIER_ORDER as readonly string[]).includes(v ?? '') ? (v as QualityTier) : null;
  } catch {
    return null;
  }
}

export function saveAutoTier(tier: QualityTier, storage: Pick<Storage, 'setItem'> | null): void {
  try {
    storage?.setItem(AUTO_TIER_KEY, tier);
  } catch {
    // best effort
  }
}
