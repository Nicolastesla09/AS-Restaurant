// Loan Anh & Sơn moments (v6 8, v6.1 2.2). Pure: the engine builds a `CoupleView` once per tick, this module keeps the small
// state (rate limits, detectors, busy history), proposes at most one moment per tick and picks lines from the `couple` stream.
// It never sends commands and never reads the clock; the engine applies the effects.
import type { Rng } from './rng.ts';
import type { CoupleContent, CoupleEffect, CoupleKind, CoupleLine, CouplePolicy, Lang, PostId, SimEvent, StaffId } from './types.ts';

export const COUPLE_STAFF: readonly StaffId[] = ['anh', 'son'];
export const partnerOf = (id: StaffId): StaffId => (id === 'anh' ? 'son' : 'anh');
const BUCKET_SEC = 60;

export interface OpenMoment {
  id: string;
  kind: CoupleKind;
  speaker: StaffId;
  to: StaffId;
  lineId: string;
  lang: Lang;
  effect: CoupleEffect;
  awaitPlayer: boolean;
  byPlayer: boolean;
  openedAt: number;
  /** Game-second the AI answers (null while it waits for the player). */
  replyAt: number | null;
  /** Game-second a player-addressed moment closes quietly (null for the closing). */
  until: number | null;
}

export interface CoupleState {
  count: number;
  nextId: number;
  dayKey: number;
  dayCount: number;
  lastAt: number;
  lastKindAt: Partial<Record<CoupleKind, number>>;
  open: OpenMoment | null;
  backlogSince: Record<PostId, number | null>;
  idleSince: Record<StaffId, number | null>;
  emptySince: number | null;
  /** Per person: hands-busy seconds per minute bucket, newest last, plus the running bucket. */
  buckets: Record<StaffId, number[]>;
  bucketAcc: Record<StaffId, number>;
  bucketStart: number;
  /** The day (see `dayOf`) whose closing has been accepted. */
  closingDay: number | null;
  /** After a declined closing: the earliest game-second of the next offer. */
  closingOfferAt: number;
  /** The played person said "stay": the partner waits, the player may still go home with a tap. */
  closingPending: boolean;
  /** Set while the walk home runs: the game-second `went_home` fires. */
  walkHomeAt: number | null;
  /** A rest granted by a moment (for the HUD): who and until when. */
  rest: { staff: StaffId; until: number } | null;
}

export function createCoupleState(): CoupleState {
  return {
    count: 0,
    nextId: 1,
    dayKey: -1,
    dayCount: 0,
    lastAt: -1e9,
    lastKindAt: {},
    open: null,
    backlogSince: { kitchen: null, front: null },
    idleSince: { anh: null, son: null },
    emptySince: null,
    buckets: { anh: [], son: [] },
    bucketAcc: { anh: 0, son: 0 },
    bucketStart: 0,
    closingDay: null,
    closingOfferAt: 0,
    closingPending: false,
    walkHomeAt: null,
    rest: null,
  };
}

export interface CoupleStaffView {
  present: boolean;
  onBreak: boolean;
  /** Hands busy right now. */
  busy: boolean;
  reserved: boolean;
  post: PostId;
  /** A scheduled break starts within the next two game-minutes. */
  breakSoon: boolean;
}

export interface CoupleView {
  now: number;
  /** The game day the shop calendar is in (`dayOf`). */
  day: number;
  open: boolean;
  /** The shop was closed (command) after it opened and has not opened again. */
  closed: boolean;
  /** Nobody in the shop, lane or patio and nothing running. */
  idle: boolean;
  guests: number;
  openTickets: number;
  swapping: boolean;
  staff: Record<StaffId, CoupleStaffView>;
  /** Eligible tasks nobody could start this tick, per post. */
  backlog: Record<PostId, number>;
  played: StaffId | null;
  events: readonly SimEvent[];
}

export const dayOf = (startLocalSec: number, now: number): number => Math.floor((startLocalSec + now) / 86400);

/** Which person holds each post. */
function holder(view: CoupleView, post: PostId): StaffId {
  return view.staff.anh.post === post ? 'anh' : 'son';
}

/** Updates the detectors' running counters; called every tick before `detect`. */
export function sample(state: CoupleState, view: CoupleView, policy: CouplePolicy): void {
  const { now } = view;
  for (const post of ['kitchen', 'front'] as const) {
    if (view.backlog[post] >= (policy.moments.help.backlog ?? 4)) state.backlogSince[post] ??= now;
    else state.backlogSince[post] = null;
  }
  for (const id of COUPLE_STAFF) {
    const s = view.staff[id];
    if (s.present && !s.onBreak && !s.busy) state.idleSince[id] ??= now;
    else state.idleSince[id] = null;
    if (s.present && s.busy) state.bucketAcc[id] += 1;
  }
  if (view.open && view.guests === 0 && view.openTickets === 0) state.emptySince ??= now;
  else state.emptySince = null;
  if (now - state.bucketStart >= BUCKET_SEC) {
    const keep = Math.ceil((policy.moments.rest.busyStretchSec ?? 1500) / BUCKET_SEC);
    for (const id of COUPLE_STAFF) {
      state.buckets[id].push(state.bucketAcc[id]);
      if (state.buckets[id].length > keep) state.buckets[id].shift();
      state.bucketAcc[id] = 0;
    }
    state.bucketStart = now;
  }
}

/** Share of the last `busyStretchSec` the person's hands were busy, or null before a full window has passed. */
export function busyShare(state: CoupleState, id: StaffId, policy: CouplePolicy): number | null {
  const keep = Math.ceil((policy.moments.rest.busyStretchSec ?? 1500) / BUCKET_SEC);
  const b = state.buckets[id];
  if (b.length < keep) return null;
  return b.reduce((a, x) => a + x, 0) / (keep * BUCKET_SEC);
}

export interface Proposal {
  kind: CoupleKind;
  speaker: StaffId;
  to: StaffId;
}

function gate(state: CoupleState, view: CoupleView, policy: CouplePolicy, kind: CoupleKind, speaker: StaffId): boolean {
  const cfg = policy.moments[kind];
  const to = partnerOf(speaker);
  if (state.open || view.swapping) return false;
  if (view.played === speaker) return false; // the played character never speaks without a tap
  for (const id of [speaker, to]) {
    const s = view.staff[id];
    if (!s.present || s.onBreak || s.breakSoon || s.reserved) return false;
  }
  if (view.staff[speaker].busy) return false;
  const last = state.lastKindAt[kind];
  if (last !== undefined && view.now - last < cfg.cooldownSec) return false;
  if (kind === 'closing') return true;
  if (view.now - state.lastAt < policy.minGapSec) return false;
  const today = state.dayKey === view.day ? state.dayCount : 0;
  return today < policy.maxPerDay;
}

/** The condition of the `help` moment for a post, ignoring who is played (the HUD offer uses it too). */
export function helpCondition(state: CoupleState, view: CoupleView, policy: CouplePolicy, helper: StaffId): boolean {
  const cfg = policy.moments.help;
  const to = partnerOf(helper);
  const post = view.staff[to].post;
  const since = state.backlogSince[post];
  const idle = state.idleSince[helper];
  return (
    since !== null &&
    view.now - since >= (cfg.busySec ?? 60) &&
    view.staff[to].busy &&
    idle !== null &&
    view.now - idle >= (cfg.idleSec ?? 20)
  );
}

/** The condition of the `rest` moment: `tired` has been hands-busy most of the last stretch and the shop quieted down. */
export function restCondition(state: CoupleState, view: CoupleView, policy: CouplePolicy, tired: StaffId): boolean {
  const cfg = policy.moments.rest;
  const share = busyShare(state, tired, policy);
  return share !== null && share >= (cfg.busyShare ?? 0.75) && view.backlog.kitchen + view.backlog.front <= (cfg.backlogMax ?? 1) && view.staff[tired].present && !view.staff[tired].onBreak;
}

/** At most one proposal per tick, in the order closing > help > rest > compliment > handoff > quiet (v6 8.6). */
export function detect(state: CoupleState, view: CoupleView, policy: CouplePolicy, rng: Rng): Proposal | null {
  if (!policy.enabled) return null;
  const { now } = view;
  if (state.dayKey !== view.day) {
    state.dayKey = view.day;
    state.dayCount = 0;
  }
  // closing: once per day after close_shop, when the shop is idle
  if (view.closed && view.idle && state.closingDay !== view.day && now >= state.closingOfferAt && !state.walkHomeAt) {
    const bothHere = COUPLE_STAFF.every((id) => view.staff[id].present && !view.staff[id].onBreak);
    if (bothHere) {
      let speaker: StaffId;
      if (view.played) speaker = partnerOf(view.played);
      else speaker = rng.next() < 0.5 ? 'anh' : 'son';
      if (gate(state, view, policy, 'closing', speaker)) return { kind: 'closing', speaker, to: partnerOf(speaker) };
    }
    return null;
  }
  if (!view.open) return null;
  // help: the idle one speaks to the busy one
  for (const helper of COUPLE_STAFF) {
    if (helpCondition(state, view, policy, helper) && gate(state, view, policy, 'help', helper)) return { kind: 'help', speaker: helper, to: partnerOf(helper) };
  }
  // rest: the less tired speaks to the more tired
  const shares = COUPLE_STAFF.map((id) => ({ id, share: busyShare(state, id, policy) ?? -1 })).sort((a, b) => b.share - a.share || (a.id < b.id ? -1 : 1));
  const tired = shares[0].id;
  if (restCondition(state, view, policy, tired) && gate(state, view, policy, 'rest', partnerOf(tired)) && !view.staff[partnerOf(tired)].busy) {
    return { kind: 'rest', speaker: partnerOf(tired), to: tired };
  }
  // compliment: the front person tells the cook
  for (const e of view.events) {
    if (e.type !== 'compliment') continue;
    const cook = holder(view, 'kitchen');
    const front = partnerOf(cook);
    const cfg = policy.moments.compliment;
    const roll = rng.next();
    if (roll < (cfg.chance ?? 0.5) && gate(state, view, policy, 'compliment', front)) return { kind: 'compliment', speaker: front, to: cook };
    break;
  }
  // handoff: right after a swap, the outgoing cook (now at the front) speaks to the incoming one
  for (const e of view.events) {
    if (e.type !== 'staff_rotated') continue;
    const cook = holder(view, 'kitchen');
    const outgoing = partnerOf(cook);
    const roll = rng.next();
    if (roll < (policy.moments.handoff.chance ?? 0.5) && gate(state, view, policy, 'handoff', outgoing)) return { kind: 'handoff', speaker: outgoing, to: cook };
    break;
  }
  // quiet: nobody here for a while, both idle
  const q = policy.moments.quiet;
  if (state.emptySince !== null && now - state.emptySince >= (q.emptySec ?? 300) && COUPLE_STAFF.every((id) => !view.staff[id].busy)) {
    const speaker: StaffId = rng.next() < 0.5 ? 'anh' : 'son';
    if (gate(state, view, policy, 'quiet', speaker)) return { kind: 'quiet', speaker, to: partnerOf(speaker) };
    const other = partnerOf(speaker);
    if (gate(state, view, policy, 'quiet', other)) return { kind: 'quiet', speaker: other, to: speaker };
  }
  return null;
}

export function pickLang(policy: CouplePolicy, rng: Rng): Lang {
  return rng.weighted([policy.langWeights.vi, policy.langWeights.mix]) === 0 ? 'vi' : 'mix';
}

export function linesFor(content: CoupleContent, kind: CoupleKind, part: CoupleLine['part'], speaker: StaffId): CoupleLine[] {
  return content.lines.filter((l) => l.moment === kind && l.part === part && l.speaker === speaker);
}

export function pickLine(content: CoupleContent, kind: CoupleKind, part: CoupleLine['part'], speaker: StaffId, rng: Rng): CoupleLine {
  const list = linesFor(content, kind, part, speaker);
  return list[rng.int(list.length)];
}

/** The text of a line in a language ('en' also covers the UI subtitle). */
export function lineText(line: CoupleLine, lang: Lang): string {
  return line[lang];
}

/** Records a new moment: counters and the open slot. The caller emits `couple_moment`. */
export function openMoment(state: CoupleState, view: CoupleView, policy: CouplePolicy, p: Proposal, lineId: string, lang: Lang, awaitPlayer: boolean, byPlayer: boolean): OpenMoment {
  const cfg = policy.moments[p.kind];
  const id = `M${String(state.nextId++).padStart(3, '0')}`;
  const now = view.now;
  const m: OpenMoment = {
    id,
    kind: p.kind,
    speaker: p.speaker,
    to: p.to,
    lineId,
    lang,
    effect: cfg.effect,
    awaitPlayer,
    byPlayer,
    openedAt: now,
    replyAt: awaitPlayer ? null : now + policy.replyDelaySec,
    until: awaitPlayer && !cfg.noReplyWindow ? now + policy.replyWindowSec : null,
  };
  state.open = m;
  state.count += 1;
  if (state.dayKey !== view.day) {
    state.dayKey = view.day;
    state.dayCount = 0;
  }
  if (p.kind !== 'closing') {
    state.dayCount += 1;
    state.lastAt = now;
  }
  state.lastKindAt[p.kind] = now;
  return m;
}
