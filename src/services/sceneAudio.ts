// Maps sim events to sound cues for the Mini Phoenix scene. Pure: the host plays the cue, so tests need no audio.
// Sound is decoration only: every event here is also a line in the aria-live activity log.
import type { SimEvent } from '../sim/types.ts';
import type { Cue } from './soundService.ts';

/** The cue for an event, or null. `stepStation` events from the burner and the grill sizzle, the drinks bar drips. */
export function cueFor(e: SimEvent): Cue | null {
  switch (e.type) {
    case 'shop_opened':
      return 'bell';
    case 'lid_lifted':
      return 'lidClink';
    case 'ticket_ready':
      return 'bell';
    case 'step_started':
      if (e.station === 'burner' || e.station === 'grill') return 'sizzle';
      if (e.station === 'drinks') return 'phinDrip';
      return null;
    case 'car_entered_lane':
    case 'car_balked':
      return 'carEngine';
    case 'guest_arrived':
      return e.channel === 'dine_in' ? 'carDoor' : null;
    case 'compliment':
      return 'ding';
    default:
      return null;
  }
}

/** Minimum real milliseconds between two plays of the same cue. */
export const CUE_GAP_MS: Record<Cue, number> = { sizzle: 900, lidClink: 300, phinDrip: 1500, bell: 600, carEngine: 2500, carDoor: 1200, ding: 500, chime: 200, thunder: 4000 };
/** Above this game speed the scene is a fast-forward and event sounds would become a buzz, so they are skipped. */
export const MAX_CUE_SPEED = 60;

/** Rate limiter for cues. */
export class CueGate {
  private last = new Map<Cue, number>();
  allow(cue: Cue, nowMs: number, speed: number): boolean {
    if (speed > MAX_CUE_SPEED) return false;
    const prev = this.last.get(cue);
    if (prev !== undefined && nowMs - prev < CUE_GAP_MS[cue]) return false;
    this.last.set(cue, nowMs);
    return true;
  }
  reset(): void {
    this.last.clear();
  }
}
