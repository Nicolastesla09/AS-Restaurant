// Name labels above the staff: "<name> · <role>", an owner badge, and a "swap soon" chip. Pure data so the text and the
// tier caps are testable without a browser; the feedback layer draws them. Names and roles only come from content JSON.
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
