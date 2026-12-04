// The one place a character's label text (the chip over the head) is built. Outside role play a staff label is the name alone
// ("Loan Anh", "Sơn") and a guest label is the role word ("Khách · đi bộ"). While the player plays a role every other character is
// labelled by role alone ("Đầu bếp", "Thu ngân", "Chủ quán", "Khách · ô tô") and the played one reads "Bạn · <role>". Lists where
// a person is chosen (Thử vai, the try-role dialog, the role chip) use `choiceLabel`: "<name> · <role>". Every word comes from
// roles.json / staff.json.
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

export interface LabelOptions {
  /** This is the character the player plays ("Bạn · <role>"). */
  played?: boolean;
  /** The player is playing some role: everybody else is labelled by role alone. */
  playing?: boolean;
}

export function labelFor(roles: RolesContent, subject: LabelSubject, lang: DisplayLang, opts: LabelOptions = {}): string {
  const role = subject.kind === 'staff' ? roleWord(roles, subject.role, lang) : roleWord(roles, guestRole(subject.channel), lang);
  if (opts.played) return `${pick(roles.ui.you, lang)} · ${role}`;
  if (subject.kind === 'staff') return opts.playing ? role : subject.name;
  return role;
}

/** "<name> · <role>" for the places where the player picks a person (Thử vai list, try-role dialog, role chip). */
export function choiceLabel(roles: RolesContent, name: string, role: RoleId, lang: DisplayLang): string {
  return `${name} · ${roleWord(roles, role, lang)}`;
}

/** Staff entry helper for callers that only have the staff.json record. */
export function staffSubject(entry: StaffContentEntry, role: RoleId): LabelSubject {
  return { kind: 'staff', name: entry.name, role };
}
