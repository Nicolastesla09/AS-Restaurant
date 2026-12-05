// Pure list model of Đi tới… (v6 7.4).
import type { RoleId } from '../../../sim/types.ts';
import { STORY } from '../Story/useGuidance.ts';
import type { Lang } from '../Hud/text.ts';
import { fmt, ROLE_TEXT } from './roleText.ts';

export interface Place {
  id: string;
  marker: string;
  label: string;
}

/** The named places the role can walk to (story.json `places`), plus the tables for the owner and the walk-in guest. */
export function placesFor(role: RoleId, lang: Lang, tables: readonly { id: string }[] = []): Place[] {
  const out: Place[] = STORY.places.filter((p) => p.roles.includes(role)).map((p) => ({ id: p.id, marker: p.marker, label: p[lang] }));
  if (role === 'owner' || role === 'guest_walk') {
    for (const t of tables) {
      const n = t.id.replace(/\D/g, '');
      out.push({ id: `table-${n}`, marker: `SPOT_table_${n}`, label: fmt(ROLE_TEXT[lang].placesTable, { n }) });
    }
  }
  return out;
}
