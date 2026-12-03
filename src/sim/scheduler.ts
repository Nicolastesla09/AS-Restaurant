// Staff scheduler (plan 6.6). Each tick, idle staff take the highest-priority eligible task:
//   1. steps whose station is about to finish (do not burn the rice)
//   2. customer-facing work: hand-offs and order taking
//   3. the oldest ticket's next step
//   4. bussing and restocking
import { canStartTask, PRIMARY_ROLE, unavailableReason, type StaffState } from './staff.ts';
import type { StaffId, StationId, StepRole } from './types.ts';

export type Priority = 1 | 2 | 3 | 4;

export interface SchedTask {
  key: string;
  priority: Priority;
  /** Game-second the task became eligible; older tasks go first within a priority. */
  since: number;
  role: StepRole;
  handsSec: number;
  station: StationId | null;
}

export interface SchedOptions {
  now: number;
  crossCover: boolean;
  /** Hands-time multiplier when a staff member covers the other role. */
  penalty: number;
}

export interface StationGate<T extends SchedTask> {
  canClaim(task: T): boolean;
  claim(task: T, staff: StaffId, handsSec: number): void;
}

export interface Assignment<T extends SchedTask> {
  task: T;
  staff: StaffId;
  /** Hands time after any cross-cover penalty. */
  handsSec: number;
  penalized: boolean;
}

export type BlockReason =
  | { kind: 'staff_busy'; staff: StaffId }
  | { kind: 'staff_break'; staff: StaffId }
  | { kind: 'no_staff' }
  | { kind: 'station'; station: StationId };

export interface Blocked<T extends SchedTask> {
  task: T;
  reason: BlockReason;
}

export interface ScheduleResult<T extends SchedTask> {
  assignments: Assignment<T>[];
  blocked: Blocked<T>[];
}

export function compareTasks(a: SchedTask, b: SchedTask): number {
  if (a.priority !== b.priority) return a.priority - b.priority;
  if (a.since !== b.since) return a.since - b.since;
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

export function penalizedHands(handsSec: number, penalty: number): number {
  return Math.max(handsSec, Math.ceil(handsSec * penalty));
}

interface Candidate {
  staff: StaffState;
  penalized: boolean;
}

/** Staff who may take a task of `role`, primary people first, then cross-cover candidates. */
export function candidatesFor(
  role: StepRole,
  staff: Record<StaffId, StaffState>,
  options: Pick<SchedOptions, 'crossCover'>
): Candidate[] {
  const out: Candidate[] = [];
  if (role === 'any') {
    // Son's spare capacity is used first, so Anh stays on the cooking work.
    for (const id of ['son', 'anh'] as const) {
      if (staff[id].present) out.push({ staff: staff[id], penalized: false });
    }
    return out;
  }
  for (const id of ['anh', 'son'] as const) {
    if (PRIMARY_ROLE[id] === role && staff[id].present) out.push({ staff: staff[id], penalized: false });
  }
  const other = role === 'cook' ? staff.son : staff.anh;
  // Without Son, Anh always covers the window; otherwise cross-cover is a toggle.
  const soloWindow = role === 'window' && !staff.son.present;
  if (other.present && (options.crossCover || soloWindow)) out.push({ staff: other, penalized: true });
  return out;
}

export function schedule<T extends SchedTask>(
  tasks: readonly T[],
  staff: Record<StaffId, StaffState>,
  options: SchedOptions,
  gate?: StationGate<T>
): ScheduleResult<T> {
  const assignments: Assignment<T>[] = [];
  const blocked: Blocked<T>[] = [];
  const taken = new Set<StaffId>();
  const ordered = [...tasks].sort(compareTasks);

  for (const task of ordered) {
    const candidates = candidatesFor(task.role, staff, options);
    let chosen: { cand: Candidate; hands: number } | null = null;
    let reason: BlockReason = { kind: 'no_staff' };
    let reasonSet = false;

    for (const cand of candidates) {
      const hands = cand.penalized ? penalizedHands(task.handsSec, options.penalty) : task.handsSec;
      if (!taken.has(cand.staff.id) && canStartTask(cand.staff, options.now, hands)) {
        chosen = { cand, hands };
        break;
      }
      if (!reasonSet) {
        const why = taken.has(cand.staff.id) ? 'busy' : unavailableReason(cand.staff, options.now);
        reason =
          why === 'busy'
            ? { kind: 'staff_busy', staff: cand.staff.id }
            : { kind: 'staff_break', staff: cand.staff.id };
        reasonSet = true;
      }
    }

    if (!chosen) {
      blocked.push({ task, reason });
      continue;
    }
    if (gate && task.station !== null && !gate.canClaim(task)) {
      blocked.push({ task, reason: { kind: 'station', station: task.station } });
      continue;
    }
    gate?.claim(task, chosen.cand.staff.id, chosen.hands);
    taken.add(chosen.cand.staff.id);
    assignments.push({
      task,
      staff: chosen.cand.staff.id,
      handsSec: chosen.hands,
      penalized: chosen.cand.penalized,
    });
  }
  return { assignments, blocked };
}
