// Staff scheduler (plan 6.6). Each tick, idle staff take the highest-priority eligible task:
//   1. steps whose station is about to finish (do not burn the rice)
//   2. customer-facing work: hand-offs and order taking
//   3. the oldest ticket's next step
//   4. bussing and restocking
import { canStartTask, POST_FOR_ROLE, unavailableReason, type StaffState } from './staff.ts';
import type { PostId, StaffId, StationId, StepRole } from './types.ts';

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
  /** Hands-time multiplier per person and post (1.0 = as written in recipes.json). Missing means 1.0. */
  skill?: Record<StaffId, Record<PostId, number>>;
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
  | { kind: 'staff_rotation'; staff: StaffId }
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

/** Hands time after the person's skill at the task's post (their own post for 'any' work), before any cross-cover penalty. */
export function skilledHands(handsSec: number, role: StepRole, person: StaffState, skill?: SchedOptions['skill']): number {
  const post = role === 'any' ? person.post : POST_FOR_ROLE[role];
  const mult = skill?.[person.id]?.[post] ?? 1;
  return mult === 1 ? handsSec : Math.ceil(handsSec * mult);
}

/**
 * Staff who may take a task of `role`: the holder of the matching post first, then cross-cover candidates.
 * `posts` overrides the posts stored on the staff records (tests). 'any' work goes to the front holder first.
 */
export function candidatesFor(
  role: StepRole,
  staff: Record<StaffId, StaffState>,
  options: Pick<SchedOptions, 'crossCover'> & { posts?: Record<StaffId, PostId> }
): Candidate[] {
  const postOf = (id: StaffId): PostId => options.posts?.[id] ?? staff[id].post;
  const holder = (post: PostId): StaffId => (postOf('anh') === post ? 'anh' : 'son');
  const out: Candidate[] = [];
  if (role === 'any') {
    // The front holder's spare capacity is used first, so the cook stays on the cooking work.
    for (const id of [holder('front'), holder('kitchen')]) {
      if (staff[id].present) out.push({ staff: staff[id], penalized: false });
    }
    return out;
  }
  const primary = staff[holder(POST_FOR_ROLE[role])];
  const other = staff[primary.id === 'anh' ? 'son' : 'anh'];
  if (primary.present) out.push({ staff: primary, penalized: false });
  // Without the post holder the other person always covers; otherwise cross-cover is a toggle.
  if (other.present && (options.crossCover || !primary.present)) out.push({ staff: other, penalized: true });
  return out;
}

export function schedule<T extends SchedTask>(
  tasks: readonly T[],
  staff: Record<StaffId, StaffState>,
  options: SchedOptions & {
    /** True when `task` must not go to `staff` (it waits for the player who controls that person). */
    skip?: (task: T, staff: StaffId) => boolean;
  },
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
      if (options.skip?.(task, cand.staff.id)) continue;
      const skilled = skilledHands(task.handsSec, task.role, cand.staff, options.skill);
      const hands = cand.penalized ? penalizedHands(skilled, options.penalty) : skilled;
      if (!taken.has(cand.staff.id) && canStartTask(cand.staff, options.now, hands)) {
        chosen = { cand, hands };
        break;
      }
      if (!reasonSet) {
        const why = taken.has(cand.staff.id) ? 'busy' : unavailableReason(cand.staff, options.now);
        reason =
          why === 'busy'
            ? { kind: 'staff_busy', staff: cand.staff.id }
            : why === 'rotation'
              ? { kind: 'staff_rotation', staff: cand.staff.id }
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
