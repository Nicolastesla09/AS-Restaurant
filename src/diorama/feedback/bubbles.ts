// Speech bubbles (plan 4.5, spec/tasks/M6.md step 1). This file is the pure part: choosing dialogue lines and keeping
// at most four bubbles visible. The DOM overlay that draws them is layer.ts.
import type { DialogueLine, Lang } from '../../sim/types.ts';

/** At most this many bubbles are visible at once; a new one makes the oldest fade. */
export const MAX_BUBBLES = 4;
export const BUBBLE_FADE_MS = 350;

export type BubbleKind = 'order' | 'greet' | 'compliment' | 'wait' | 'farewell' | 'story' | 'swap' | 'couple';

export interface BubbleSpec {
  /** Unique id (used for the DOM node and for tests). */
  id: string;
  /** Actor the bubble hangs above: a guest id, 'anh' or 'son'. */
  anchor: string;
  text: string;
  lang: Lang;
  kind: BubbleKind;
  dishId?: string;
  /** Compliments are aimed at the kitchen (the tail points toward Anh). */
  aimAt?: string;
  /** Who said it, for the activity log. */
  speaker: string;
  /** English subtitle under a couple line when the UI is English (phone: shown on tap). */
  sub?: string;
}

export interface ActiveBubble {
  spec: BubbleSpec;
  bornMs: number;
  /** Set when the bubble starts fading; it is removed BUBBLE_FADE_MS later. */
  fadingAtMs: number | null;
  ttlMs: number;
}

/** How long a bubble stays: long enough to read, never more than seven seconds. */
export function bubbleTtlMs(text: string): number {
  return Math.min(7000, 2200 + text.length * 70);
}

/** Replaces {to} in a swap line with the display name of the person taking over. */
export function fillTo(text: string, name: string): string {
  return text.replace(/\{to\}/g, name);
}

/** Replaces {dish} in a line with the dish name. */
export function fillLine(text: string, dishName: string, price?: string): string {
  const out = text.replace(/\{dish\}/g, dishName);
  return price === undefined ? out : out.replace(/\{price\}/g, price);
}

/** A dish price as the guests say it: `$12.50`. */
export function formatPrice(price: number): string {
  return `$${price.toFixed(2)}`;
}

/**
 * Picks a line for a trigger in the guest's language (any language when none matches). `roll` is a number in [0, 1)
 * from the visual RNG, so choices never touch the simulation's random streams.
 */
export function pickLine(lines: readonly DialogueLine[], trigger: string, lang: Lang, roll: number): DialogueLine | null {
  const all = lines.filter((l) => l.trigger === trigger);
  if (all.length === 0) return null;
  const same = all.filter((l) => l.lang === lang);
  const pool = same.length > 0 ? same : all;
  return pool[Math.min(pool.length - 1, Math.floor(roll * pool.length))];
}

/** Keeps the bubble list: add, expire, and fade the oldest when more than MAX_BUBBLES would be visible. */
export class BubbleQueue {
  private list: ActiveBubble[] = [];
  /** Bubbles visible at once (phone mode lowers it to 3, Battery saver 2). */
  max = MAX_BUBBLES;

  /** Adds a bubble; returns the ids of bubbles that started fading because of it. */
  add(spec: BubbleSpec, nowMs: number): string[] {
    const faded: string[] = [];
    // A guest or staff member speaks one bubble at a time: the older one makes room immediately.
    for (const b of this.list) {
      if (b.fadingAtMs === null && b.spec.anchor === spec.anchor) {
        b.fadingAtMs = nowMs;
        faded.push(b.spec.id);
      }
    }
    this.list.push({ spec, bornMs: nowMs, fadingAtMs: null, ttlMs: bubbleTtlMs(spec.text) });
    const visible = this.list.filter((b) => b.fadingAtMs === null);
    for (let i = 0; i < visible.length - this.max; i++) {
      visible[i].fadingAtMs = nowMs;
      faded.push(visible[i].spec.id);
    }
    return faded;
  }

  /** Starts fades for expired bubbles and drops finished ones. Returns the ids removed from the list. */
  tick(nowMs: number): { fading: string[]; removed: string[] } {
    const fading: string[] = [];
    const removed: string[] = [];
    for (const b of this.list) {
      if (b.fadingAtMs === null && nowMs - b.bornMs >= b.ttlMs) {
        b.fadingAtMs = nowMs;
        fading.push(b.spec.id);
      }
    }
    this.list = this.list.filter((b) => {
      const done = b.fadingAtMs !== null && nowMs - b.fadingAtMs >= BUBBLE_FADE_MS;
      if (done) removed.push(b.spec.id);
      return !done;
    });
    return { fading, removed };
  }

  /** Bubbles that are not fading. */
  get visible(): readonly ActiveBubble[] {
    return this.list.filter((b) => b.fadingAtMs === null);
  }

  get all(): readonly ActiveBubble[] {
    return this.list;
  }

  clear(): void {
    this.list = [];
  }
}
