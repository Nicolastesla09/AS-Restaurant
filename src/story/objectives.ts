// Story objectives (v6 6). Pure and UI only: reads sim events and the player's prompts, never sends a command and never
// imports the bridge. `story.json` is data; the predicate set below is closed (unknown keys fail parseStory).
import type { PlayerPrompt, RoleId, SimEvent } from '../sim/types.ts';

export type L2 = { vi: string; en: string };
export type Cmp = { ne?: unknown; gte?: number; lte?: number };
export type Pred =
  | { event: string; where?: Record<string, unknown>; by?: 'player' }
  | { count: number; of: Pred }
  | { has: 'prompt'; kind: string; step?: string; urgent?: boolean }
  | { has: 'guest_phase'; phase: string }
  | { zone: string }
  | { ui: string }
  | { all: Pred[] }
  | { any: Pred[] }
  | { not: Pred };

export type Target =
  | { kind: 'spot'; marker: string }
  | { kind: 'prompt'; prompt: string; step?: string; urgent?: boolean }
  | { kind: 'hud'; id: string }
  | null;

export interface Objective {
  id: string;
  optional?: boolean;
  after: string[];
  availableWhen?: Pred;
  text: L2;
  beat?: L2;
  hints: L2[];
  target: Target;
  done: Pred;
}
export interface Chapter {
  title: L2;
  intro: L2;
  objectives: Objective[];
}
export interface HintCfg {
  pulseMs: [number, number];
  toastMs: [number, number];
  pulseShare: number;
  toastShare: number;
  idleNoteMs: number;
  minToastGapMs: number;
  rejectBurst: { count: number; withinMs: number };
  maxPerObjective: number;
  toastShowMs: number;
}
export interface Story {
  version: number;
  hints: HintCfg;
  texts: Record<string, unknown> & { reject: Record<string, L2>; assistNote: L2; nextTime: L2; quiet: L2; waiting: L2; urgent: L2; benchDwell: L2; cantGo: L2; backToWork: L2; skip: L2; chapterDone: L2 };
  places: { id: string; marker: string; roles: RoleId[]; vi: string; en: string }[];
  roles: Partial<Record<RoleId, Chapter>>;
}

const KEYS: Record<string, string[]> = {
  event: ['event', 'where', 'by'],
  count: ['count', 'of'],
  prompt: ['has', 'kind', 'step', 'urgent'],
  phase: ['has', 'phase'],
  zone: ['zone'],
  ui: ['ui'],
  all: ['all'],
  any: ['any'],
  not: ['not'],
};
function predShape(p: unknown, path: string): string {
  if (!p || typeof p !== 'object') throw new Error(`${path}: predicate must be an object`);
  const o = p as Record<string, unknown>;
  const name = 'event' in o ? 'event' : 'count' in o ? 'count' : o.has === 'prompt' ? 'prompt' : o.has === 'guest_phase' ? 'phase' : 'zone' in o ? 'zone' : 'ui' in o ? 'ui' : 'all' in o ? 'all' : 'any' in o ? 'any' : 'not' in o ? 'not' : '';
  if (!name) throw new Error(`${path}: unknown predicate ${JSON.stringify(Object.keys(o))}`);
  for (const k of Object.keys(o)) if (!KEYS[name].includes(k)) throw new Error(`${path}: unknown key "${k}" in ${name}`);
  return name;
}
function checkPred(p: unknown, path: string): void {
  const name = predShape(p, path);
  const o = p as Record<string, unknown>;
  if (name === 'count') checkPred(o.of, `${path}.of`);
  if (name === 'all' || name === 'any') {
    if (!Array.isArray(o[name])) throw new Error(`${path}.${name} must be a list`);
    (o[name] as unknown[]).forEach((c, i) => checkPred(c, `${path}.${name}[${i}]`));
  }
  if (name === 'not') checkPred(o.not, `${path}.not`);
}

/** Validates story.json (closed predicate registry, known `after` ids, bilingual text). Throws with the path on the first problem. */
export function parseStory(raw: unknown): Story {
  const s = raw as Story;
  if (!s || typeof s !== 'object' || !s.roles || !s.hints) throw new Error('story: roles and hints are required');
  const l2 = (t: unknown, path: string) => {
    const x = t as L2;
    if (!x || typeof x.vi !== 'string' || typeof x.en !== 'string' || !x.vi || !x.en) throw new Error(`${path}: needs vi and en`);
  };
  for (const [role, ch] of Object.entries(s.roles)) {
    l2(ch!.title, `${role}.title`);
    const ids = new Set<string>();
    for (const o of ch!.objectives) {
      const at = `${role}.${o.id}`;
      l2(o.text, `${at}.text`);
      o.hints.forEach((h, i) => l2(h, `${at}.hints[${i}]`));
      o.after.forEach((a) => {
        if (!ids.has(a)) throw new Error(`${at}: after "${a}" is not an earlier objective`);
      });
      if (o.availableWhen) checkPred(o.availableWhen, `${at}.availableWhen`);
      checkPred(o.done, `${at}.done`);
      ids.add(o.id);
    }
  }
  return s;
}

// ---------- evaluation ----------

export interface StoryCtx {
  prompts: PlayerPrompt[];
  /** Phase of the guest the player plays, when playing a guest. */
  guestPhase: string | null;
  zone: string | null;
  ui: ReadonlySet<string>;
}
interface Opts {
  /** Ignore `by: player` (used to tell "done by the AI" from "not done"). */
  anyone: boolean;
}

function pick(e: unknown, path: string): unknown {
  let cur = e;
  for (const k of path.split('.')) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[k];
  }
  return cur;
}
function matches(e: SimEvent, where: Record<string, unknown> | undefined): boolean {
  if (!where) return true;
  for (const [path, want] of Object.entries(where)) {
    const got = pick(e, path);
    if (want && typeof want === 'object') {
      const c = want as Cmp;
      if ('ne' in c && (got ?? null) === (c.ne ?? null)) return false;
      if (c.gte !== undefined && !(typeof got === 'number' && got >= c.gte)) return false;
      if (c.lte !== undefined && !(typeof got === 'number' && got <= c.lte)) return false;
    } else if (got !== want) return false;
  }
  return true;
}
/** An event is the player's own when it says so (`by`) or when a player_action came in the same game-second and the AI did not act then. */
function byPlayer(e: SimEvent, all: SimEvent[]): boolean {
  const by = (e as { by?: string }).by;
  if (by) return by === 'player';
  return all.some((x) => x.type === 'player_action' && x.t === e.t) && !all.some((x) => x.type === 'auto_assist' && x.t === e.t);
}
function countEvents(p: { event: string; where?: Record<string, unknown>; by?: 'player' }, events: SimEvent[], o: Opts): number {
  if (p.event === 'never') return 0;
  return events.filter((e) => e.type === p.event && matches(e, p.where) && (!p.by || o.anyone || byPlayer(e, events))).length;
}
export function evalPred(p: Pred, events: SimEvent[], ctx: StoryCtx, o: Opts = { anyone: false }): boolean {
  if ('event' in p) return countEvents(p, events, o) > 0;
  if ('count' in p) return 'event' in p.of ? countEvents(p.of, events, o) >= p.count : false;
  if ('has' in p) {
    if (p.has === 'guest_phase') return ctx.guestPhase === p.phase;
    return ctx.prompts.some((x) => x.kind === p.kind && (!p.step || x.step === p.step) && (!p.urgent || x.urgentUntil !== null));
  }
  if ('zone' in p) return ctx.zone === p.zone;
  if ('ui' in p) return ctx.ui.has(p.ui);
  if ('all' in p) return p.all.every((c) => evalPred(c, events, ctx, o));
  if ('any' in p) return p.any.some((c) => evalPred(c, events, ctx, o));
  return !evalPred(p.not, events, ctx, o);
}

// ---------- tracker ----------

export interface TrackerStep {
  completed: { id: string; assist: boolean }[];
  /** The text to show in the chip: first available, unfinished objective (required ones first). */
  active: Objective | null;
  /** The beat line of an objective that just became active (null when it has none). */
  beat: { id: string; text: L2 } | null;
}

export function createObjectiveTracker(chapter: Chapter) {
  const done = new Map<string, { assist: boolean }>();
  const since = new Map<string, number>();
  const buffer: SimEvent[] = [];
  let active: Objective | null = null;

  const available = (o: Objective, ctx: StoryCtx) => o.after.every((a) => done.has(a)) && (!o.availableWhen || evalPred(o.availableWhen, [], ctx));
  return {
    done,
    get active() {
      return active;
    },
    /** Feed the events of one snapshot step with the current context; returns what changed. */
    feed(events: SimEvent[], ctx: StoryCtx, now: number): TrackerStep {
      for (const e of events) buffer.push(e);
      if (buffer.length > 600) buffer.splice(0, buffer.length - 600);
      const completed: TrackerStep['completed'] = [];
      for (const o of chapter.objectives) {
        if (done.has(o.id) || !o.after.every((a) => done.has(a))) continue;
        if (!since.has(o.id)) since.set(o.id, now);
        const mine = buffer.filter((e) => e.t >= (since.get(o.id) ?? 0));
        if (evalPred(o.done, mine, ctx)) {
          done.set(o.id, { assist: false });
          completed.push({ id: o.id, assist: false });
        } else if (evalPred(o.done, mine, ctx, { anyone: true })) {
          done.set(o.id, { assist: true });
          completed.push({ id: o.id, assist: true });
        }
      }
      const prev = active;
      const open = chapter.objectives.filter((o) => !done.has(o.id) && available(o, ctx));
      active = open.find((o) => !o.optional) ?? open[0] ?? null;
      const beat = active && active !== prev && active.beat ? { id: active.id, text: active.beat } : null;
      return { completed, active, beat };
    },
    reset() {
      done.clear();
      since.clear();
      buffer.length = 0;
      active = null;
    },
  };
}
export type ObjectiveTracker = ReturnType<typeof createObjectiveTracker>;
