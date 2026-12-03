// Quality tiers (plan 9.4): Low / Medium / High with caps, auto-selected from the frame time over the first seconds,
// and an override hook for the settings screen. Pure logic so it can be tested without a browser.

export type QualityTier = 'low' | 'medium' | 'high';

export interface QualitySettings {
  tier: QualityTier;
  maxPixelRatio: number;
  ao: 'off' | 'low' | 'medium';
  bloomAtNight: boolean;
  tiltShift: boolean;
  shadowMapSize: number;
  maxGuests: number;
  maxCars: number;
  /** Extra ambient street vehicles on top of the lane cars (still within maxCars on low and medium). */
  ambientCars: number;
  maxPassers: number;
  /** Most name labels drawn at once (the two staff first). */
  maxLabels: number;
}

export const QUALITY: Record<QualityTier, QualitySettings> = {
  low: { tier: 'low', maxPixelRatio: 1, ao: 'off', bloomAtNight: false, tiltShift: false, shadowMapSize: 1024, maxGuests: 15, maxCars: 8, ambientCars: 2, maxPassers: 2, maxLabels: 8 },
  medium: { tier: 'medium', maxPixelRatio: 1.5, ao: 'low', bloomAtNight: true, tiltShift: false, shadowMapSize: 2048, maxGuests: 25, maxCars: 12, ambientCars: 4, maxPassers: 4, maxLabels: 12 },
  high: { tier: 'high', maxPixelRatio: 2, ao: 'medium', bloomAtNight: true, tiltShift: true, shadowMapSize: 2048, maxGuests: 30, maxCars: 12, ambientCars: 8, maxPassers: 6, maxLabels: 16 },
};

export const MEASURE_SECONDS = 5;
/** Average frame time (ms) thresholds: at or under HIGH_MS the device handles High, at or under MEDIUM_MS Medium. */
export const HIGH_MS = 20;
export const MEDIUM_MS = 28;

/** Tier from the average frame time of the measuring window. A device that cannot render at all gets Low. */
export function tierForFrameTime(avgMs: number): QualityTier {
  if (!Number.isFinite(avgMs) || avgMs <= 0) return 'medium';
  if (avgMs <= HIGH_MS) return 'high';
  if (avgMs <= MEDIUM_MS) return 'medium';
  return 'low';
}

export interface QualityController {
  readonly settings: QualitySettings;
  /** True once the automatic measurement has finished or an override is set. */
  readonly settled: boolean;
  /** Feed one frame duration while measuring; returns the new settings when the window completes. */
  frame(dtMs: number): QualitySettings | null;
  /** Settings override ('auto' returns to measuring). */
  override(tier: QualityTier | 'auto'): QualitySettings;
  onChange(fn: (s: QualitySettings) => void): () => void;
}

export function createQuality(start: QualityTier = 'medium', measureMs = MEASURE_SECONDS * 1000): QualityController {
  let settings = QUALITY[start];
  let forced: QualityTier | null = null;
  let elapsed = 0;
  let frames = 0;
  let settled = false;
  const listeners = new Set<(s: QualitySettings) => void>();
  const apply = (tier: QualityTier) => {
    const next = QUALITY[tier];
    if (next === settings) return;
    settings = next;
    for (const fn of listeners) fn(settings);
  };
  return {
    get settings() {
      return settings;
    },
    get settled() {
      return settled || forced !== null;
    },
    frame(dtMs) {
      if (forced || settled) return null;
      // Skip the first frames (shader compilation) and absurd gaps (tab switches).
      if (dtMs > 250) return null;
      elapsed += dtMs;
      frames++;
      if (frames < 8) return null;
      if (elapsed < measureMs) return null;
      settled = true;
      apply(tierForFrameTime(elapsed / frames));
      return settings;
    },
    override(tier) {
      if (tier === 'auto') {
        forced = null;
        settled = false;
        elapsed = 0;
        frames = 0;
        return settings;
      }
      forced = tier;
      apply(tier);
      return settings;
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
