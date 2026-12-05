// What the moment card shows while a character is played (v6 8.5, v6.1 2.2). Pure: snapshot in, a card model out.
import type { CoupleContent, CoupleLine, SimSnapshot, StaffId } from '../../../sim/types.ts';

type Lang = 'vi' | 'en';

export interface CardButton {
  id: string;
  /** What the button sends: a line (couple_say), the help tap, or the go-home tap. */
  action: 'say' | 'say_new' | 'help';
  lineId?: string;
  label: string;
  tone: 'accept' | 'decline' | 'neutral';
}

export interface MomentCardModel {
  kind: 'moment' | 'closing' | 'help' | 'rest' | 'home';
  /** The open moment, or null for an offer the player may start. */
  momentId: string | null;
  title: string;
  /** The partner's open line in the chosen language; null for offers. */
  speech: string | null;
  buttons: CardButton[];
  /** Game-second the card closes quietly (null: no reply window) and the window length. */
  until: number | null;
  windowSec: number;
}

export interface MomentModel {
  card: MomentCardModel | null;
  /** Seconds of a rest left for the played person (the "Đang nghỉ xíu" status), or null. */
  restLeft: number | null;
}

const idNumber = (id: string): number => Number(id.replace(/\D/g, '')) || 0;
const text = (l: CoupleLine, lang: Lang): string => (lang === 'en' ? l.en : l.vi);
export const mmss = (sec: number): string => `${Math.floor(Math.max(0, sec) / 60)}:${String(Math.floor(Math.max(0, sec) % 60)).padStart(2, '0')}`;

export const COUPLE_TEXT = {
  closingTitle: { vi: 'Hết ca rồi', en: "Shift's over" },
  hug: { vi: 'Ôm & về nhà', en: 'Hug & go home' },
  stay: { vi: 'Ở lại thêm chút', en: 'Stay a bit' },
  goHome: { vi: 'Về nhà 🏠', en: 'Go home 🏠' },
  help: (name: string, lang: Lang) => (lang === 'vi' ? `${name} đang bận quá` : `${name} is swamped`),
  helpButton: { vi: 'Giúp một tay', en: 'Lend a hand' },
  rest: (name: string, lang: Lang) => (lang === 'vi' ? `${name} có vẻ mệt` : `${name} looks tired`),
  restButton: { vi: 'Mời nghỉ', en: 'Offer a rest' },
  resting: (left: string, lang: Lang) => (lang === 'vi' ? `Đang nghỉ xíu · ${left}` : `Taking a breather · ${left}`),
} as const;

export function momentModel(snap: SimSnapshot | null, played: StaffId | null, lang: Lang, content: CoupleContent, nameOf: (id: StaffId) => string, roleOf: (id: StaffId) => string): MomentModel {
  if (!snap || !played) return { card: null, restLeft: null };
  const partner: StaffId = played === 'anh' ? 'son' : 'anh';
  const me = snap.staff[played];
  const restLeft = me.resting && snap.couple.rest && snap.couple.rest.staff === played ? Math.max(0, snap.couple.rest.until - snap.now) : null;
  const open = snap.couple.open;
  const lines = (kind: CoupleLine['moment'], part: CoupleLine['part'], who: StaffId) => content.lines.filter((l) => l.moment === kind && l.part === part && l.speaker === who);
  const windowSec = content.policy.replyWindowSec;
  const partnerTitle = `${nameOf(partner)} · ${roleOf(partner)}`;
  if (open && open.awaitPlayer && open.to === played) {
    const speakerLine = content.lines.find((l) => l.id === open.lineId);
    const speech = speakerLine ? (open.lang === 'mix' && lang === 'vi' ? speakerLine.mix : text(speakerLine, lang)) : null;
    const n = idNumber(open.id);
    const replies = lines(open.kind, 'reply', played);
    const declines = lines(open.kind, 'decline', played);
    const pickAt = <T,>(list: T[], k: number): T | undefined => list[(n + k) % Math.max(1, list.length)];
    if (open.kind === 'closing') {
      const yes = pickAt(replies, 0)!;
      const no = pickAt(declines, 0)!;
      return {
        restLeft,
        card: {
          kind: 'closing',
          momentId: open.id,
          title: COUPLE_TEXT.closingTitle[lang],
          speech,
          buttons: [
            { id: 'closing-yes', action: 'say', lineId: yes.id, label: COUPLE_TEXT.hug[lang], tone: 'accept' },
            { id: 'closing-no', action: 'say', lineId: no.id, label: COUPLE_TEXT.stay[lang], tone: 'decline' },
          ],
          until: null,
          windowSec,
        },
      };
    }
    const buttons: CardButton[] = [];
    const first = pickAt(replies, 0);
    const second = replies.length > 1 ? pickAt(replies, 1) : undefined;
    if (first) buttons.push({ id: first.id, action: 'say', lineId: first.id, label: text(first, lang), tone: 'accept' });
    if (second && second.id !== first?.id) buttons.push({ id: second.id, action: 'say', lineId: second.id, label: text(second, lang), tone: 'accept' });
    const no = pickAt(declines, 0);
    if (no) buttons.push({ id: no.id, action: 'say', lineId: no.id, label: text(no, lang), tone: 'decline' });
    return { restLeft, card: { kind: 'moment', momentId: open.id, title: partnerTitle, speech, buttons: buttons.slice(0, 3), until: open.until, windowSec } };
  }
  if (open) return { card: null, restLeft };
  const offers = snap.couple.offers;
  if (offers.home) {
    const yes = lines('closing', 'reply', played)[0];
    return { restLeft, card: { kind: 'home', momentId: null, title: COUPLE_TEXT.closingTitle[lang], speech: null, buttons: [{ id: 'go-home', action: 'say_new', lineId: yes?.id, label: COUPLE_TEXT.goHome[lang], tone: 'accept' }], until: null, windowSec } };
  }
  if (restLeft !== null) return { card: null, restLeft };
  if (offers.help) {
    return { restLeft, card: { kind: 'help', momentId: null, title: COUPLE_TEXT.help(nameOf(partner), lang), speech: null, buttons: [{ id: 'help', action: 'help', label: COUPLE_TEXT.helpButton[lang], tone: 'accept' }], until: null, windowSec } };
  }
  if (offers.rest) {
    const open1 = lines('rest', 'open', played)[0];
    return { restLeft, card: { kind: 'rest', momentId: null, title: COUPLE_TEXT.rest(nameOf(partner), lang), speech: null, buttons: [{ id: 'offer-rest', action: 'say_new', lineId: open1?.id, label: COUPLE_TEXT.restButton[lang], tone: 'accept' }], until: null, windowSec } };
  }
  return { card: null, restLeft };
}
