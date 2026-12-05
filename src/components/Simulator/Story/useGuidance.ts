// Story guidance for the role the player plays (v6 6): feeds sim events and snapshots to the objective tracker and the hint
// ladder and exposes what the overlay shows. UI only: nothing here sends a command.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import storyJson from '../../../content/story.json' with { type: 'json' };
import { createHintEngine, type GuidanceMode } from '../../../story/hints.ts';
import { createObjectiveTracker, parseStory, type L2, type Objective } from '../../../story/objectives.ts';
import type { RoleId, SimEvent, SimSnapshot } from '../../../sim/types.ts';

export const STORY = parseStory(storyJson);

export interface GuidanceView {
  objective: Objective | null;
  /** True once the whole required chain is done (free time). */
  chapterDone: boolean;
  toast: { key: number; text: L2 } | null;
  /** The prompt kind or HUD id to pulse, or null. */
  glow: string | null;
  note: L2 | null;
  assisted: boolean;
}
const MOMENT_UI: ReadonlySet<string> = new Set(['moment_open']);
const NO_UI: ReadonlySet<string> = new Set();
const EMPTY: GuidanceView = { objective: null, chapterDone: false, toast: null, glow: null, note: null, assisted: false };

export interface GuidanceArgs {
  snapshot: SimSnapshot | null;
  role: RoleId | null;
  /** Identity of the played character (a change starts the chapter again). */
  who: string | null;
  mode: GuidanceMode;
  speed: number;
  /** A dialog, the bench or the drawer is open. */
  quiet: boolean;
  guestId: string | null;
  /** Objective ids finished in earlier sessions (Hud/prefs.ts storyDone); the chapter resumes after them. */
  saved?: Partial<Record<RoleId, string[]>>;
  /** Called with the finished ids of the role whenever an objective completes. */
  onProgress?: (role: RoleId, ids: string[]) => void;
  /** Every new objective and every toast, for the activity log (screen readers); throttled to one line per 2 s, objectives always. */
  say?: (kind: 'goal' | 'hint', text: L2) => void;
}

export function useGuidance(a: GuidanceArgs) {
  const chapter = a.role ? STORY.roles[a.role] ?? null : null;
  const who = a.who;
  const tracker = useMemo(() => {
    if (who === undefined || !chapter) return null;
    const t = createObjectiveTracker(chapter);
    const known = new Set(chapter.objectives.map((o) => o.id));
    for (const id of (a.role ? a.saved?.[a.role] : undefined) ?? []) if (known.has(id)) t.done.set(id, { assist: false });
    return t;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the saved ids are read once when the chapter starts
  }, [chapter, who]);
  const engine = useMemo(() => (who !== undefined ? createHintEngine(STORY.hints) : createHintEngine(STORY.hints)), [who]);
  const [owned, setOwned] = useState<{ owner: unknown; view: GuidanceView }>({ owner: null, view: EMPTY });
  const view = owned.owner === tracker ? owned.view : EMPTY;
  const setView = useCallback(
    (f: GuidanceView | ((v: GuidanceView) => GuidanceView)) => setOwned((o) => ({ owner: tracker, view: typeof f === 'function' ? f(o.owner === tracker ? o.view : EMPTY) : f })),
    [tracker],
  );
  const pending = useRef<SimEvent[]>([]);
  const rejects = useRef<{ at: number; reason: string }[]>([]);
  const dismissed = useRef<Set<string>>(new Set());
  const argsRef = useRef(a);
  const viewRef = useRef(view);
  const toastKey = useRef(0);
  const toastShownAt = useRef(new Map<number, number>());
  const lastSayAt = useRef(0);
  useEffect(() => {
    argsRef.current = a;
    viewRef.current = view;
  });
  useEffect(() => {
    pending.current = [];
    rejects.current = [];
    dismissed.current = new Set();
  }, [tracker]);

  const onEvents = useCallback((events: SimEvent[]) => {
    for (const e of events) {
      pending.current.push(e);
      if (e.type === 'player_action_rejected') rejects.current.push({ at: performance.now(), reason: e.reason });
    }
  }, []);

  useEffect(() => {
    if (!tracker || !chapter) return;
    const id = window.setInterval(() => {
      const c = argsRef.current;
      const snap = c.snapshot;
      if (!snap || !snap.player) return;
      const guest = c.guestId ? snap.guests.find((g) => g.id === c.guestId) : null;
      const step = tracker.feed(pending.current.splice(0), { prompts: snap.player.prompts, guestPhase: guest?.phase ?? null, zone: null, ui: snap.couple?.open?.awaitPlayer ? MOMENT_UI : NO_UI }, snap.now);
      if (step.completed.length > 0 && c.role) c.onProgress?.(c.role, [...tracker.done.keys()]);
      const now = performance.now();
      const cfg = STORY.hints;
      rejects.current = rejects.current.filter((r) => now - r.at <= cfg.rejectBurst.withinMs);
      const burst = rejects.current.length >= cfg.rejectBurst.count ? rejects.current[rejects.current.length - 1].reason : null;
      if (burst) rejects.current = [];
      const active = step.active && !dismissed.current.has(step.active.id) ? step.active : step.active;
      const wantsPrompt = active?.target?.kind === 'prompt' ? active.target : null;
      const hasPrompt = !!wantsPrompt && snap.player.prompts.some((p) => p.kind === wantsPrompt.prompt);
      const windowMs = hasPrompt && c.speed > 0 ? (snap.player.assistAfterSec / c.speed) * 1000 : null;
      const idleReal = snap.player.idleSince !== null && c.speed > 0 ? ((snap.now - snap.player.idleSince) / c.speed) * 1000 : 0;
      const rejectText = burst ? STORY.texts.reject[burst] ?? STORY.texts.reject.default : null;
      const out = engine.tick({ nowMs: now, speed: c.speed, mode: c.mode, active, windowMs, quiet: c.quiet, stuck: idleReal >= 12000, reject: rejectText, assistNote: STORY.texts.assistNote });
      const prev = viewRef.current;
      let next: GuidanceView = { ...prev, objective: active, chapterDone: chapter.objectives.filter((o) => !o.optional).every((o) => tracker.done.has(o.id)) };
      if (active?.id !== prev.objective?.id) next = { ...next, glow: null, note: null, toast: step.beat ? { key: ++toastKey.current, text: step.beat.text } : null, assisted: false };
      if (step.completed.some((x) => x.assist)) next = { ...next, assisted: true };
      for (const e of out) {
        if (e.kind === 'glow') next = { ...next, glow: active?.target ? (active.target.kind === 'prompt' ? active.target.prompt : active.target.kind === 'hud' ? active.target.id : 'spot') : null };
        if (e.kind === 'toast') next = { ...next, toast: { key: ++toastKey.current, text: e.text } };
        if (e.kind === 'note') next = { ...next, note: e.text };
      }
      if (prev.toast && next.toast === prev.toast && now - (toastShownAt.current.get(prev.toast.key) ?? (toastShownAt.current.set(prev.toast.key, now), now)) > cfg.toastShowMs) next = { ...next, toast: null };
      if (next.objective && next.objective.id !== prev.objective?.id) {
        c.say?.('goal', next.objective.text);
        lastSayAt.current = now;
      }
      if (next.toast && next.toast !== prev.toast && now - lastSayAt.current >= 2000) {
        c.say?.('hint', next.toast.text);
        lastSayAt.current = now;
      }
      if (next.objective !== prev.objective || next.toast !== prev.toast || next.glow !== prev.glow || next.note !== prev.note || next.assisted !== prev.assisted || next.chapterDone !== prev.chapterDone) setView(next);
    }, 400);
    return () => window.clearInterval(id);
  }, [tracker, chapter, engine, setView]);

  const dismiss = useCallback(() => setView((v) => ({ ...v, toast: null, glow: null, note: null })), [setView]);
  const repeat = useCallback(() => {
    const out = engine.repeat({ nowMs: performance.now(), active: viewRef.current.objective, mode: argsRef.current.mode });
    for (const e of out) {
      if (e.kind !== 'toast') continue;
      setView((v) => ({ ...v, toast: { key: ++toastKey.current, text: e.text } }));
      argsRef.current.say?.('hint', e.text);
    }
  }, [engine, setView]);
  const restart = useCallback(() => {
    tracker?.reset();
    setView(EMPTY);
  }, [tracker, setView]);
  return { view: chapter && a.mode !== 'off' ? view : EMPTY, chapter, onEvents, dismiss, repeat, restart };
}
