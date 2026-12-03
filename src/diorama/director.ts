// Director: turns sim events and snapshots into bubbles, emotes, shop effects and staff reactions (spec/tasks/M6.md steps 1-4, 6).
// It only reads the sim; all randomness is the visual RNG, so nothing it draws can change the simulation.
import type { DialogueContent, Lang, PostId, SimEvent, SimSnapshot, StaffId } from '../sim/types.ts';
import { fillLine, fillTo, pickLine, type BubbleSpec } from './feedback/bubbles.ts';
import { reactionEmote, REACTION_MS, showsWaitEmote, waitEmote } from './feedback/emotes.ts';
import type { FeedbackLayer } from './feedback/layer.ts';
import { dishNameFor } from './feedback/text.ts';
import type { ShopFx } from './shopFx.ts';
import type { VisualRng } from './visualRng.ts';

export type SessionKind = 'story' | 'rehearsal';

export interface ComplimentInfo {
  session: SessionKind;
  guestId: string;
  lineId: string;
  text: string;
  lang: Lang;
  archetype: string;
  dishId: string | undefined;
  t: number;
}

export interface DirectorOptions {
  feedback: FeedbackLayer;
  fx: ShopFx;
  dialogue: DialogueContent;
  rng: VisualRng;
  nowMs(): number;
  reduced(): boolean;
  /** Which session the events belong to right now. */
  session(): SessionKind;
  mistOn(): boolean;
  /** Display name of a person (from staff.json). */
  staffName(id: StaffId): string;
  onBubble?(spec: BubbleSpec, session: SessionKind): void;
  onCompliment?(info: ComplimentInfo): void;
}

export interface Director {
  onEvents(events: readonly SimEvent[]): void;
  onSnapshot(snapshot: SimSnapshot): void;
  /** Forget guests and effects (session switch). */
  reset(): void;
  /** Burner (0 or 1) a ticket cooks on, from its step_started events. */
  burnerUnit(ticketId: string): number | undefined;
}

export function createDirector(o: DirectorOptions): Director {
  const guests = new Map<string, { archetype: string; dishId: string; lang: Lang; channel: string }>();
  const burnerUnitOfTicket = new Map<string, number>();
  const reassured = new Set<string>();
  const waitingEmote = new Set<string>();
  const onBreak = new Set<string>();
  let seq = 0;
  let firstSnapshot = true;
  /** Who stands at each post right now (updated from snapshots; the opening layout until the first one). */
  const holders: Record<PostId, StaffId> = { kitchen: 'anh', front: 'son' };
  let wasRotating = false;
  let replyAt: { atMs: number; speaker: StaffId; lang: Lang } | null = null;
  const REPLY_DELAY_MS = 1600;
  const BRB_SIGN = 'Quay lại ngay · Be right back';

  const say = (spec: Omit<BubbleSpec, 'id'>) => {
    seq += 1;
    const full: BubbleSpec = { ...spec, id: `b${seq}` };
    o.feedback.bubble(full, o.nowMs());
    o.onBubble?.(full, o.session());
  };

  return {
    burnerUnit: (ticketId) => burnerUnitOfTicket.get(ticketId),
    reset() {
      guests.clear();
      burnerUnitOfTicket.clear();
      reassured.clear();
      onBreak.clear();
      for (const id of waitingEmote) o.feedback.setWaitEmote(id, null);
      waitingEmote.clear();
      firstSnapshot = true;
      wasRotating = false;
      replyAt = null;
      holders.kitchen = 'anh';
      holders.front = 'son';
    },
    onEvents(events) {
      for (const e of events) {
        switch (e.type) {
          case 'shop_opened':
            o.fx.setOpen(true, !o.reduced());
            break;
          case 'shop_closed':
            o.fx.setOpen(false, !o.reduced());
            break;
          case 'staff_break_started':
            onBreak.add(e.staff);
            o.feedback.setSign(BRB_SIGN, o.fx.signPoint);
            break;
          case 'staff_break_ended':
            onBreak.delete(e.staff);
            if (onBreak.size === 0) o.feedback.setSign(null, null);
            break;
          case 'guest_arrived':
            guests.set(e.guestId, { archetype: e.archetype, dishId: e.dishId, lang: e.language, channel: e.channel });
            break;
          case 'order_placed': {
            const g = guests.get(e.guestId);
            if (!g) break;
            const line = pickLine(o.dialogue.lines, 'order', g.lang, o.rng.next());
            if (!line) break;
            say({ anchor: e.guestId, text: fillLine(line.text, dishNameFor(e.dishId, g.lang)), lang: line.lang, kind: 'order', dishId: e.dishId, speaker: e.guestId });
            break;
          }
          case 'guest_acknowledged': {
            const g = guests.get(e.guestId);
            if (!g || !e.withinWindow) break;
            const line = pickLine(o.dialogue.lines, 'greet_window', g.lang, o.rng.next());
            if (line) say({ anchor: holders.front, text: line.text, lang: line.lang, kind: 'greet', speaker: holders.front });
            break;
          }
          case 'step_started':
            if (e.station === 'burner' && e.ticketId && e.unit !== null) burnerUnitOfTicket.set(e.ticketId, e.unit);
            break;
          case 'lid_lifted':
            o.fx.liftLid(burnerUnitOfTicket.get(e.ticketId) ?? 0);
            break;
          case 'handed_off': {
            const g = guests.get(e.guestId);
            if (!g || o.rng.next() < 0.5) break;
            const line = pickLine(o.dialogue.lines, 'farewell', g.lang, o.rng.next());
            if (line) say({ anchor: e.guestId, text: line.text, lang: line.lang, kind: 'farewell', speaker: e.guestId });
            break;
          }
          case 'compliment': {
            const g = guests.get(e.guestId);
            const line = o.dialogue.lines.find((l) => l.id === e.lineId);
            if (!line) break;
            say({ anchor: e.guestId, text: line.text, lang: line.lang, kind: 'compliment', aimAt: holders.kitchen, speaker: e.guestId });
            o.onCompliment?.({ session: o.session(), guestId: e.guestId, lineId: e.lineId, text: line.text, lang: line.lang, archetype: g?.archetype ?? '', dishId: g?.dishId, t: e.t });
            break;
          }
          case 'guest_finished':
            o.feedback.reaction(e.guestId, reactionEmote(e.satisfaction), REACTION_MS, o.nowMs());
            waitingEmote.delete(e.guestId);
            break;
          case 'guest_abandoned':
            o.feedback.reaction(e.guestId, 'puff', REACTION_MS, o.nowMs());
            waitingEmote.delete(e.guestId);
            break;
          default:
            break;
        }
      }
    },
    onSnapshot(snap) {
      if (firstSnapshot) {
        o.fx.setOpen(snap.open, false);
        firstSnapshot = false;
      }
      for (const id of ['anh', 'son'] as const) holders[snap.staff[id].post] = id;
      // swap talk: the cook says "your turn" as they start toward the hand-over spot; the other answers a moment later
      const rotating = snap.staff.anh.rotating && snap.staff.son.rotating;
      if (rotating && !wasRotating) {
        const from = holders.kitchen;
        const to = holders.front;
        const lang: Lang = typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'vi';
        const line = pickLine(o.dialogue.lines, 'rotation_handoff', lang, o.rng.next());
        if (line) say({ anchor: from, text: fillTo(line.text, o.staffName(to)), lang: line.lang, kind: 'swap', speaker: from });
        // reduced motion has no walking to wait for: the reply follows at once
        replyAt = { atMs: o.nowMs() + (o.reduced() ? 0 : REPLY_DELAY_MS), speaker: to, lang };
      }
      wasRotating = rotating;
      if (replyAt && o.nowMs() >= replyAt.atMs) {
        const r = replyAt;
        replyAt = null;
        const line = pickLine(o.dialogue.lines, 'rotation_reply', r.lang, o.rng.next());
        if (line) say({ anchor: r.speaker, text: line.text, lang: line.lang, kind: 'swap', speaker: r.speaker });
      }
      const present = new Set<string>();
      for (const g of snap.guests) {
        present.add(g.id);
        if (showsWaitEmote(g.phase)) {
          o.feedback.setWaitEmote(g.id, waitEmote(g.patience));
          waitingEmote.add(g.id);
          if (g.patience < 0.4 && !reassured.has(g.id)) {
            reassured.add(g.id);
            const line = pickLine(o.dialogue.lines, 'wait_long', g.language, o.rng.next());
            if (line) say({ anchor: holders.front, text: line.text, lang: line.lang, kind: 'wait', speaker: holders.front });
          }
        } else if (waitingEmote.has(g.id)) {
          o.feedback.setWaitEmote(g.id, null);
          waitingEmote.delete(g.id);
        }
      }
      for (const id of [...waitingEmote]) {
        if (!present.has(id)) {
          o.feedback.setWaitEmote(id, null);
          waitingEmote.delete(id);
        }
      }
      o.fx.setActivity({
        burners: snap.burners.busy + snap.burners.held,
        grill: snap.tickets.some((t) => t.step === 'grill' && t.status === 'in_progress'),
        mist: o.mistOn() && snap.open,
      });
    },
  };
}
