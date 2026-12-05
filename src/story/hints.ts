// The hint ladder (v6 6.3). Pure, with the clock passed in: glow, then a toast, then a note, every one strictly before the AI
// assist would act (windowMs), at most 3 toasts per objective, one at a time, 12 s apart, quiet while a dialog/bench/drawer is
// open, and paused at speed 0. UI only: it returns emissions and sends nothing.
import type { HintCfg, L2, Objective } from './objectives.ts';

export type GuidanceMode = 'auto' | 'story' | 'stuck' | 'off';
export type Emission =
  | { kind: 'glow'; objectiveId: string }
  | { kind: 'toast'; objectiveId: string; text: L2; why: 'ladder' | 'reject' | 'stuck' }
  | { kind: 'note'; objectiveId: string; text: L2 };

export interface HintInput {
  nowMs: number;
  speed: number;
  mode: GuidanceMode;
  active: Objective | null;
  /** Real milliseconds the AI waits before it acts on this objective (assist seconds / speed). Null: the AI will not act. */
  windowMs: number | null;
  /** A dialog, the bench or the drawer is open: nothing new is shown. */
  quiet: boolean;
  /** The player has done nothing for a while (idle input). */
  stuck: boolean;
  /** Reject text to show now (a burst of rejected actions), or null. */
  reject: L2 | null;
  assistNote: L2;
}

const clamp = (v: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, v));

export function createHintEngine(cfg: HintCfg) {
  let lastMs: number | null = null;
  let objId: string | null = null;
  let activeMs = 0;
  let glowDone = false;
  let toastDone = false;
  let noteDone = false;
  let toasts = 0;
  let lastToastAt = -Infinity;
  let hintIx = 0;

  return {
    /** One call per frame or per snapshot. Returns what to show now (usually nothing). */
    tick(i: HintInput): Emission[] {
      const dt = lastMs === null ? 0 : Math.max(0, i.nowMs - lastMs);
      lastMs = i.nowMs;
      const out: Emission[] = [];
      const id = i.active?.id ?? null;
      if (id !== objId) {
        objId = id;
        activeMs = 0;
        glowDone = toastDone = noteDone = false;
        toasts = 0;
        hintIx = 0;
      }
      if (i.speed <= 0 || i.mode === 'off' || !i.active) return out; // paused: the clock of the ladder stands still too
      const obj = i.active;
      activeMs += dt;
      const canToast = !i.quiet && i.nowMs - lastToastAt >= cfg.minToastGapMs && toasts < cfg.maxPerObjective;
      const toast = (text: L2, why: 'ladder' | 'reject' | 'stuck') => {
        toasts++;
        lastToastAt = i.nowMs;
        out.push({ kind: 'toast', objectiveId: obj.id, text, why });
      };
      const nextHint = () => obj.hints[hintIx++ % obj.hints.length];
      // a burst of rejects: say what is wrong right away (the strongest sign that the player does not know what to do)
      if (i.reject && canToast) {
        toast(i.reject, 'reject');
        return out;
      }
      const story = i.mode === 'auto' || i.mode === 'story';
      const stuck = (i.mode === 'auto' || i.mode === 'stuck') && i.stuck;
      const on = story || stuck;
      const A = i.windowMs;
      if (A === null) {
        // nothing will be done for the player: only the stuck signal shows a hint
        if (stuck && canToast && obj.hints.length) toast(nextHint(), 'stuck');
        return out;
      }
      const glowAt = clamp(cfg.pulseShare * A, cfg.pulseMs);
      const toastAt = clamp(cfg.toastShare * A, cfg.toastMs);
      const noteAt = A - 1500;
      const fits = (t: number) => t < A - 500; // always strictly before the assist
      if (!fits(glowAt)) glowDone = true;
      if (!fits(toastAt)) toastDone = true;
      if (!glowDone && on && activeMs >= glowAt) {
        glowDone = true;
        out.push({ kind: 'glow', objectiveId: obj.id });
      }
      if (!toastDone && on && activeMs >= toastAt) {
        if (canToast && obj.hints.length) {
          toastDone = true;
          toast(nextHint(), 'ladder');
        }
      }
      if (!noteDone && on && !i.quiet && glowDone && toastDone && noteAt > 0 && activeMs >= noteAt && activeMs < A - 100) {
        noteDone = true;
        out.push({ kind: 'note', objectiveId: obj.id, text: i.assistNote });
      }
      return out;
    },
    /** Repeat the current hint now (the H key); ignores the gap but not "off". */
    repeat(i: Pick<HintInput, 'nowMs' | 'active' | 'mode'>): Emission[] {
      if (i.mode === 'off' || !i.active || !i.active.hints.length) return [];
      lastToastAt = i.nowMs;
      return [{ kind: 'toast', objectiveId: i.active.id, text: i.active.hints[hintIx++ % i.active.hints.length], why: 'stuck' }];
    },
    reset() {
      lastMs = null;
      objId = null;
      activeMs = 0;
    },
  };
}
export type HintEngine = ReturnType<typeof createHintEngine>;
