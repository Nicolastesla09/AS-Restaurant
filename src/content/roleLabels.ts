// The one place a character's label text is built: "<name> · <role>" for staff, "Khách · đi bộ" / "Khách · ô tô" for guests,
// with "Bạn · " in front of the character the player is playing. Every word comes from roles.json / staff.json.
import type { Channel, Lang, RoleId, RolesContent, StaffContentEntry } from '../sim/types.ts';

export type LabelSubject =
  | { kind: 'staff'; name: string; role: RoleId }
  | { kind: 'guest'; channel: Channel };

type DisplayLang = Lang | 'vi' | 'en';

const pick = (t: { vi: string; en: string }, lang: DisplayLang) => (lang === 'en' ? t.en : t.vi);

export function roleWord(roles: RolesContent, role: RoleId, lang: DisplayLang): string {
  return pick(roles.roles[role], lang);
}

export function guestRole(channel: Channel): RoleId {
  return channel === 'drive_thru' ? 'guest_car' : 'guest_walk';
}

export function labelFor(roles: RolesContent, subject: LabelSubject, lang: DisplayLang, opts: { played?: boolean } = {}): string {
  const base =
    subject.kind === 'staff'
      ? `${subject.name} · ${roleWord(roles, subject.role, lang)}`
      : roleWord(roles, guestRole(subject.channel), lang);
  return opts.played ? `${pick(roles.ui.you, lang)} · ${base}` : base;
}

/** Staff entry helper for callers that only have the staff.json record. */
export function staffSubject(entry: StaffContentEntry, role: RoleId): LabelSubject {
  return { kind: 'staff', name: entry.name, role };
}
