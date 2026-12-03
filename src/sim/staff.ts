// Staff as separate resources with their own breaks. Each present person holds one post (kitchen or front);
// the posts can be swapped by rotation.ts.
import type { Break, PostId, StaffId, StepRole } from './types.ts';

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
  /** The post the person holds right now. */
  post: PostId;
  /** Held back from new work because a swap is requested or running. */
  reserved: boolean;
  /** Name of the step or task in progress (null when idle) and its ticket. */
  task: string | null;
  taskTicket: string | null;
  /** Abstract slot the person is standing at (mapped to a SPOT_ marker by the renderer). */
  at: string;
  breaks: ScheduledBreak[];
}

/** The post a recipe step role belongs to ('any' belongs to whoever is free, front holder first). */
export const POST_FOR_ROLE: Record<Exclude<StepRole, 'any'>, PostId> = { cook: 'kitchen', 'window': 'front' };
const HOME_SLOT_FOR_POST: Record<PostId, string> = { kitchen: 'SPOT_stove', front: 'SPOT_window' };
/** Where the two meet to swap (M12 adds the real marker; until then the renderer maps it to a midpoint). */
export const HANDOFF_SLOT = 'SPOT_handoff';
export function homeSlotFor(post: PostId): string {
  return HOME_SLOT_FOR_POST[post];
}
export const OFFSTAGE_SLOT = 'OFFSTAGE';

export function createStaff(id: StaffId, present: boolean, breaks: readonly Break[], post: PostId): StaffState {
  return {
    id,
    present,
    onBreak: false,
    busyUntil: 0,
    busySec: 0,
    post,
    reserved: false,
    task: null,
    taskTicket: null,
    at: present ? homeSlotFor(post) : OFFSTAGE_SLOT,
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
  return isIdle(staff, now) && !staff.reserved && !wouldCrossBreak(staff, now, durationSec);
}

/** Why a present staff member cannot start a task right now. */
export function unavailableReason(staff: StaffState, now: number): 'busy' | 'break' | 'rotation' {
  if (staff.onBreak) return 'break';
  if (staff.busyUntil > now) return staff.task === 'rotate' ? 'rotation' : 'busy';
  if (staff.reserved) return 'rotation';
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
    staff.at = homeSlotFor(staff.post);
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
