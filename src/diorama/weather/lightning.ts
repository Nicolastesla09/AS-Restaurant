// Lightning with a safe flash policy (v6.1 5.5, A64). Pure: the caller supplies real milliseconds and a random number.
// Soft (default) is a short, dim, cool-white lift; full is brighter; off never flashes. At most one flash every 4 seconds,
// no flash faster than 3 per second (a flash is one pulse plus a softer second), never red, nothing at all when off.
import type { FlashMode } from './look.ts';

export const MIN_GAP_MS = 4000;
export const FLASH_COLOR = '#F2F6FF';
/** Peak overlay opacity per mode. */
export const PEAK: Record<FlashMode, number> = { off: 0, soft: 0.16, full: 0.34 };

export interface LightningState {
  /** Real ms of the last flash start (or -Infinity). */
  lastAt: number;
  /** Real ms the next flash may be considered (set after each roll). */
  nextRollAt: number;
}

export const newLightning = (): LightningState => ({ lastAt: -Infinity, nextRollAt: 0 });

/** A flash is a main pulse at 0 to 90 ms and a softer echo at 160 to 260 ms. Returns the opacity at `ms` after the flash began. */
export function flashEnvelope(ms: number, mode: FlashMode): number {
  const peak = PEAK[mode];
  if (peak === 0 || ms < 0 || ms > 260) return 0;
  const pulse = (a: number, b: number, k: number) => (ms < a || ms > b ? 0 : k * Math.sin(((ms - a) / (b - a)) * Math.PI));
  return Math.max(pulse(0, 90, peak), pulse(160, 260, peak * 0.5));
}

/**
 * Decides whether a flash starts now. `intensity` is the storm's strength (0..1): a stronger storm rolls more often, but the gap
 * never goes below MIN_GAP_MS. Returns the new state and whether to flash (thunder follows the flash in the caller).
 */
export function stepLightning(s: LightningState, nowMs: number, mode: FlashMode, intensity: number, random: number): { state: LightningState; flash: boolean } {
  if (mode === 'off' || intensity <= 0) return { state: s, flash: false };
  if (nowMs < s.nextRollAt || nowMs - s.lastAt < MIN_GAP_MS) return { state: s, flash: false };
  // a roll every 2 seconds; the chance grows with the storm's strength
  const chance = 0.15 + 0.4 * Math.min(1, intensity);
  const next = { ...s, nextRollAt: nowMs + 2000 };
  if (random < chance) return { state: { lastAt: nowMs, nextRollAt: nowMs + MIN_GAP_MS }, flash: true };
  return { state: next, flash: false };
}
