// Staff rotation (v5 4.3): Loan Anh and Son swap posts on a schedule, early when the kitchen backs up, or on command.
// Pure functions. The engine feeds a context every tick and applies what comes back; nothing here reads a clock or an RNG.
import type { PostId, RotationPolicy, RotationReason, StaffId } from './types.ts';

export type RotationPhase = 'idle' | 'requested' | 'swapping';

export interface RotationState {
  phase: RotationPhase;
  reason: RotationReason | null;
  /** Game-second of the next scheduled swap; null while inert (shop closed, someone absent, mode off). */
  nextAtSec: number | null;
  /** When the current cook took the kitchen (or the shop opened). */
  stintStartSec: number;
  commandPending: boolean;
  requestedAt: number | null;
  /** First tick of the current deferral (a burner continuation was due), null when not deferring. */
  deferredSince: number | null;
  deferralAnnounced: boolean;
  /** True on a tick where the swap waits for the burner: the people are free to work. */
  deferring: boolean;
  swapEndsAt: number | null;
  count: number;
  skipped: number;
  deferred: number;
}

export interface RotationStaffView {
  present: boolean;
  onBreak: boolean;
  busyUntil: number;
  post: PostId;
}

export interface RotationContext {
  now: number;
  open: boolean;
  policy: RotationPolicy;
  staff: Record<StaffId, RotationStaffView>;
  /** Hands-time multiplier of each person in the kitchen (lower is faster). */
  kitchenSkill: Record<StaffId, number>;
  /** Cook steps that are eligible and not running. */
  kitchenBacklog: number;
  /** Seconds until a held burner continuation step is due (0 when it is waiting now), null when there is none. */
  continuationDueIn: number | null;
}

export interface RotationUpdate {
  state: RotationState;
  request?: RotationReason;
  skip?: 'break' | 'absent' | 'closed';
  defer?: { untilSec: number };
  /** Both people start the walk and hand-over now; the swap completes at `endsAt`. */
  start?: { endsAt: number };
  /** The hand-over is done: these are the new posts. */
  finish?: { posts: Record<StaffId, PostId>; reason: RotationReason };
}

export function createRotation(): RotationState {
  return {
    phase: 'idle',
    reason: null,
    nextAtSec: null,
    stintStartSec: 0,
    commandPending: false,
    requestedAt: null,
    deferredSince: null,
    deferralAnnounced: false,
    deferring: false,
    swapEndsAt: null,
    count: 0,
    skipped: 0,
    deferred: 0,
  };
}

const other = (id: StaffId): StaffId => (id === 'anh' ? 'son' : 'anh');
const holderOf = (staff: Record<StaffId, RotationStaffView>, post: PostId): StaffId => (staff.anh.post === post ? 'anh' : 'son');
const free = (s: RotationStaffView, now: number) => s.present && !s.onBreak && s.busyUntil <= now;

/** Who holds each post right now, after swapping the two. */
export function swappedPosts(staff: Record<StaffId, RotationStaffView>): Record<StaffId, PostId> {
  return { anh: staff.son.post, son: staff.anh.post };
}

/** True while the two people must not start new work (a swap is requested, running, or they are being held for it). */
export function isReserved(state: RotationState): boolean {
  return (state.phase === 'requested' && !state.deferring) || state.phase === 'swapping';
}

export function requestCommand(state: RotationState): RotationState {
  return state.phase === 'idle' ? { ...state, commandPending: true } : state;
}

/** The shop just opened: a new stint starts. */
export function noteOpened(state: RotationState, now: number): RotationState {
  return { ...state, stintStartSec: now, nextAtSec: null };
}

export function updateRotation(prev: RotationState, ctx: RotationContext): RotationUpdate {
  const { now, policy, staff } = ctx;
  const s: RotationState = { ...prev, deferring: false };
  const bothPresent = staff.anh.present && staff.son.present;

  if (s.phase === 'swapping') {
    if (s.swapEndsAt !== null && now >= s.swapEndsAt) {
      const reason = s.reason ?? 'interval';
      const posts = swappedPosts(staff);
      s.phase = 'idle';
      s.count += 1;
      s.nextAtSec = policy.mode === 'off' ? null : now + policy.everySec;
      s.stintStartSec = now;
      s.swapEndsAt = null;
      s.reason = null;
      s.requestedAt = null;
      return { state: s, finish: { posts, reason } };
    }
    return { state: s };
  }

  if (s.phase === 'idle') {
    if (!ctx.open) {
      s.nextAtSec = null;
      s.commandPending = false;
      return { state: s };
    }
    if (policy.mode !== 'off' && s.nextAtSec === null && bothPresent) s.nextAtSec = now + policy.everySec;
    if (policy.mode === 'off') s.nextAtSec = null;
    let reason: RotationReason | null = null;
    if (s.commandPending) reason = 'command';
    else if (policy.mode !== 'off' && s.nextAtSec !== null && now >= s.nextAtSec) reason = 'interval';
    else if (policy.mode === 'interval_or_queue' && bothPresent) {
      const cook = holderOf(staff, 'kitchen');
      if (
        now - s.stintStartSec >= policy.minStintSec &&
        ctx.kitchenBacklog >= policy.queueThreshold &&
        ctx.kitchenSkill[other(cook)] < ctx.kitchenSkill[cook]
      ) {
        reason = 'queue';
      }
    }
    s.commandPending = false;
    if (reason === null) return { state: s };
    s.phase = 'requested';
    s.reason = reason;
    s.requestedAt = now;
    s.deferredSince = null;
    s.deferralAnnounced = false;
    // the request and, when both people are free, the start of the walk happen in the same tick
    return { ...requested(s, ctx, bothPresent), request: reason };
  }

  return requested(s, ctx, bothPresent);
}

function requested(s: RotationState, ctx: RotationContext, bothPresent: boolean): RotationUpdate {
  const { now, policy, staff } = ctx;
  if (!bothPresent) return { state: reset(s, null), skip: 'absent' };
  if (!ctx.open) return { state: reset(s, null), skip: 'closed' };
  if (staff.anh.onBreak || staff.son.onBreak) return { state: reset(s, now + policy.everySec), skip: 'break' };

  if (!free(staff.anh, now) || !free(staff.son, now)) return { state: s };

  // both people are free: wait a little if a held burner needs one of them very soon
  const due = ctx.continuationDueIn;
  if (due !== null && due <= policy.walkSec + policy.handoffSec) {
    const since = s.deferredSince ?? now;
    if (now - since < policy.maxDeferSec) {
      s.deferredSince = since;
      s.deferring = true;
      const out: RotationUpdate = { state: s };
      if (!s.deferralAnnounced) {
        s.deferralAnnounced = true;
        s.deferred += 1;
        out.defer = { untilSec: since + policy.maxDeferSec };
      }
      return out;
    }
  }

  const endsAt = now + policy.walkSec + policy.handoffSec;
  s.phase = 'swapping';
  s.swapEndsAt = endsAt;
  return { state: s, start: { endsAt } };
}

function reset(s: RotationState, nextAtSec: number | null): RotationState {
  return { ...s, phase: 'idle', reason: null, requestedAt: null, deferredSince: null, deferralAnnounced: false, nextAtSec, skipped: s.skipped + 1 };
}
