// Name labels above the staff: the name alone (the role alone while the player plays a role), an owner badge, and a "swap soon" chip. Pure data so the text and the
// tier caps are testable without a browser; the feedback layer draws them. Names and roles only come from content JSON.
import { labelFor } from '../content/roleLabels.ts';
import type { Lang, RolesContent, SimSnapshot, StaffContentEntry, StaffId } from '../sim/types.ts';

export interface ActorLabel {
  /** Actor id the label follows (a staff id). */
  id: string;
  name: string;
  /** Role word in the display language. */
  role: string;
  /** Small key icon next to the name (placeholder for Son's open question). */
  owner: boolean;
  /** A swap is requested or the two are walking to the hand-over spot. */
  soon: boolean;
  /** Plain-text form for screen readers and tests: "Name · Role". */
  text: string;
}

const ORDER: readonly StaffId[] = ['anh', 'son'];

/** Labels of the staff who are present (nobody offstage or on a break is labelled). */
export function staffLabels(
  snap: SimSnapshot | null,
  staff: Record<StaffId, StaffContentEntry>,
  roles: RolesContent,
  lang: Lang | 'vi' | 'en',
): ActorLabel[] {
  const out: ActorLabel[] = [];
  for (const id of ORDER) {
    const entry = staff[id];
    const s = snap?.staff[id];
    const roleKey = s?.role ?? (entry.owner ? 'owner' : 'cook');
    const roleText = roles.roles[roleKey];
    const role = lang === 'en' ? roleText.en : roleText.vi;
    if (snap && s && (!s.present || s.onBreak)) continue;
    const soon = !!s && (snap?.rotation.pending === true || s.rotating);
    out.push({ id, name: entry.name, role, owner: entry.owner, soon, text: `${entry.name} · ${role}` });
  }
  return out;
}

/** Keeps at most `max` labels, always the first ones (staff come before any guest label added later). */
export function capLabels<T>(labels: readonly T[], max: number): T[] {
  return max <= 0 ? [] : labels.slice(0, max);
}

// ---------- v5 8.4: labels for everyone ----------

export type NameMode = 'all' | 'staff' | 'off';

export interface LabelCandidate {
  id: string;
  text: string;
  priority: number;
  owner: boolean;
  soon: boolean;
  played: boolean;
  guest: boolean;
}

/** Priorities of the plan: played 100, focused 90, staff 80, interacting guests 50, everyone else 10. */
export const LABEL_PRIORITY = { played: 100, focused: 90, staff: 80, interacting: 50, other: 10 } as const;

const INTERACTING = new Set(['waiting_order', 'ordering', 'waiting_food', 'waiting_seat']);

/** Every label that could be shown, best first. `mode` filters (off keeps only the played and focused characters). */
export function labelCandidates(
  snap: SimSnapshot | null,
  staff: Record<StaffId, StaffContentEntry>,
  roles: RolesContent,
  lang: Lang | 'vi' | 'en',
  opts: { mode: NameMode; played: string | null; focused: string | null },
): LabelCandidate[] {
  const out: LabelCandidate[] = [];
  const keepAll = opts.mode === 'all';
  const playing = opts.played !== null;
  for (const l of staffLabels(snap, staff, roles, lang)) {
    const played = l.id === opts.played;
    const focused = l.id === opts.focused;
    if (opts.mode === 'off' && !played && !focused) continue;
    const role = snap?.staff[l.id as StaffId]?.role ?? (l.owner ? 'owner' : 'cook');
    const text = labelFor(roles, { kind: 'staff', name: l.name, role }, lang, { played, playing });
    out.push({
      id: l.id,
      text,
      priority: played ? LABEL_PRIORITY.played : focused ? LABEL_PRIORITY.focused : LABEL_PRIORITY.staff,
      owner: l.owner,
      soon: l.soon,
      played,
      guest: false,
    });
  }
  for (const g of snap?.guests ?? []) {
    const played = g.id === opts.played;
    const focused = g.id === opts.focused;
    if (!keepAll && !played && !focused) continue;
    out.push({
      id: g.id,
      text: labelFor(roles, { kind: 'guest', channel: g.channel }, lang, { played, playing }),
      priority: played
        ? LABEL_PRIORITY.played
        : focused
          ? LABEL_PRIORITY.focused
          : INTERACTING.has(g.phase)
            ? LABEL_PRIORITY.interacting
            : LABEL_PRIORITY.other,
      owner: false,
      soon: false,
      played,
      guest: true,
    });
  }
  return out.sort((a, b) => b.priority - a.priority);
}

export interface LabelBox {
  id: string;
  priority: number;
  /** Anchor in container pixels (centre x, bottom y just above the head) or null when off screen. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlacedLabel {
  id: string;
  x: number;
  y: number;
  /** Collapsed to a small dot because there was no free place. */
  dot: boolean;
}

/**
 * Greedy placement, best priority first. A label that overlaps a placed one moves up once; if it still overlaps it collapses to a
 * dot (dots never block anything). The tier cap counts full labels; the played and focused ones are always kept.
 */
export function placeLabels(
  boxes: readonly LabelBox[],
  width: number,
  cap: number,
  keep: ReadonlySet<string> = new Set(),
  /** Other overlay pieces a label must stay clear of (rings over stations): centre x/y and size. A label first tries to slide sideways past them. */
  blockers: readonly { x: number; y: number; w: number; h: number }[] = [],
): PlacedLabel[] {
  const placed: Array<{ x: number; y: number; w: number; h: number }> = [...blockers];
  const out: PlacedLabel[] = [];
  let full = 0;
  const hit = (x: number, y: number, w: number, h: number) =>
    placed.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 && Math.abs(q.y - y) < (q.h + h) / 2);
  const sorted = [...boxes].sort((a, b) => b.priority - a.priority);
  for (const b of sorted) {
    const half = b.w / 2 + 2;
    const x = width > half * 2 ? Math.min(width - half, Math.max(half, b.x)) : b.x;
    const forced = keep.has(b.id);
    if (full >= cap && !forced) {
      out.push({ id: b.id, x: b.x, y: b.y, dot: true });
      continue;
    }
    // y is the bottom of the label, so its centre is y - h / 2
    let y = b.y;
    let px = x;
    if (hit(px, y - b.h / 2, b.w, b.h)) y = b.y - b.h - 2;
    if (hit(px, y - b.h / 2, b.w, b.h)) {
      // slide sideways past a ring, back at the original height
      y = b.y;
      for (const q of blockers) {
        if (Math.abs(q.y - (y - b.h / 2)) >= (q.h + b.h) / 2) continue;
        for (const cx of [q.x + q.w / 2 + b.w / 2 + 3, q.x - q.w / 2 - b.w / 2 - 3]) {
          const cl = width > half * 2 ? Math.min(width - half, Math.max(half, cx)) : cx;
          if (!hit(cl, y - b.h / 2, b.w, b.h)) {
            px = cl;
            break;
          }
        }
        if (px !== x) break;
      }
    }
    if (hit(px, y - b.h / 2, b.w, b.h) && !forced) {
      out.push({ id: b.id, x: b.x, y: b.y, dot: true });
      continue;
    }
    placed.push({ x: px, y: y - b.h / 2, w: b.w, h: b.h });
    out.push({ id: b.id, x: px, y, dot: false });
    if (!forced) full++;
  }
  return out;
}
