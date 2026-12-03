// Staff as separate resources: Anh (cook) and Son (window), each with their own breaks.
import type { Break, StaffId, StepRole } from './types.ts';

export type BreakState = 'pending' | 'active' | 'done';

export interface ScheduledBreak extends Break {
  state: BreakState;
}

export interface StaffState {
  id: StaffId;
  /** False when the person is not in the scenario at all (for example "Son absent"). */
  present: boolean;
  onBreak: boolean;
  busyUntil: number;
  busySec: number;
  /** Abstract slot the person is standing at (mapped to a SPOT_ marker by the renderer). */
  at: string;
  breaks: ScheduledBreak[];
}

export const PRIMARY_ROLE: Record<StaffId, StepRole> = { anh: 'cook', son: 'window' };
export const HOME_SLOT: Record<StaffId, string> = { anh: 'SPOT_stove', son: 'SPOT_window' };
export const OFFSTAGE_SLOT = 'OFFSTAGE';

export function createStaff(id: StaffId, present: boolean, breaks: readonly Break[]): StaffState {
  return {
    id,
    present,
    onBreak: false,
    busyUntil: 0,
    busySec: 0,
    at: present ? HOME_SLOT[id] : OFFSTAGE_SLOT,
    breaks: breaks
      .filter((b) => b.staff === id && b.durationSec > 0)
      .map((b) => ({ ...b, state: 'pending' as const }))
      .sort((a, b) => a.startSec - b.startSec),
  };
}

export function isIdle(staff: StaffState, now: number): boolean {
  return staff.present && !staff.onBreak && staff.busyUntil <= now;
}

/** True when starting a task of `durationSec` now would run into a break that has not started yet. */
export function wouldCrossBreak(staff: StaffState, now: number, durationSec: number): boolean {
  return staff.breaks.some((b) => b.state === 'pending' && b.startSec < now + durationSec);
}

export function canStartTask(staff: StaffState, now: number, durationSec: number): boolean {
  return isIdle(staff, now) && !wouldCrossBreak(staff, now, durationSec);
}

/** Why a present staff member cannot start a task right now. */
export function unavailableReason(staff: StaffState, now: number): 'busy' | 'break' {
  if (staff.onBreak) return 'break';
  if (staff.busyUntil > now) return 'busy';
  return 'break';
}

export function addBreak(staff: StaffState, brk: Break): void {
  staff.breaks.push({ ...brk, state: 'pending' });
  staff.breaks.sort((a, b) => a.startSec - b.startSec);
}

export type BreakTransition = { staff: StaffId; kind: 'started' | 'ended' };

/** End finished breaks and start due ones (only when the person is idle). */
export function updateBreaks(staff: StaffState, now: number): BreakTransition[] {
  const out: BreakTransition[] = [];
  const active = staff.breaks.find((b) => b.state === 'active');
  if (active && now >= active.startSec + active.durationSec) {
    active.state = 'done';
    staff.onBreak = false;
    staff.at = HOME_SLOT[staff.id];
    out.push({ staff: staff.id, kind: 'ended' });
  }
  if (!staff.onBreak && staff.present && staff.busyUntil <= now) {
    const due = staff.breaks.find((b) => b.state === 'pending' && b.startSec <= now);
    if (due) {
      due.state = 'active';
      // A break that was delayed still lasts its full length from when it actually starts.
      due.startSec = now;
      staff.onBreak = true;
      staff.at = OFFSTAGE_SLOT;
      out.push({ staff: staff.id, kind: 'started' });
    }
  }
  return out;
}

/** End the active break early (command). Returns true when a break was ended. */
export function endActiveBreak(staff: StaffState, now: number): boolean {
  const active = staff.breaks.find((b) => b.state === 'active');
  if (!active) return false;
  active.durationSec = Math.max(0, now - active.startSec);
  return true;
}
