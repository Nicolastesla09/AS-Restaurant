// Director: turns sim events and snapshots into bubbles, emotes, shop effects and staff reactions (spec/tasks/M6.md steps 1-4, 6).
// It only reads the sim; all randomness is the visual RNG, so nothing it draws can change the simulation.
import type { BanhMiContent, BanhMiSpec, CoupleContent, DialogueContent, Lang, PostId, SimEvent, SimSnapshot, StaffId } from '../sim/types.ts';
import { fillLine, fillTo, formatPrice, pickLine, type BubbleSpec } from './feedback/bubbles.ts';
import { reactionEmote, REACTION_MS, showsWaitEmote, waitEmote } from './feedback/emotes.ts';
import type { FeedbackLayer } from './feedback/layer.ts';
import { fillOrderLine, missPhrase, orderTrigger, partPhrase, prefsText } from './feedback/orderPhrase.ts';
import { dishNameFor, dishPriceFor } from './feedback/text.ts';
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
  /** Bánh mì options and phrases (banhmi.json): what a guest says about their sandwich. */
  banhmi: BanhMiContent;
  rng: VisualRng;
  nowMs(): number;
  reduced(): boolean;
  /** Which session the events belong to right now. */
  session(): SessionKind;
  mistOn(): boolean;
  /** Loan Anh & Sơn lines (couple.json); without it moments only show their emotes. */
  couple?: CoupleContent;
  /** UI language, for the English subtitle of a couple line. */
  uiLang?(): 'vi' | 'en';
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
  const guests = new Map<string, { archetype: string; dishId: string; lang: Lang; channel: string; spec?: BanhMiSpec | null; drinkId?: string | null }>();
  const burnerUnitOfTicket = new Map<string, number>();
  const reassured = new Set<string>();
  const waitingEmote = new Set<string>();
  const onBreak = new Set<string>();
  let seq = 0;
  /** Real time of the last couple bubble: a moment that comes sooner than 45 s later shows only its emote (v6 8.2). */
  let lastCoupleMs = -1e9;
  const COUPLE_GUARD_MS = 45_000;
  const coupleLine = (id: string) => o.couple?.lines.find((l) => l.id === id);
  const coupleBubble = (who: StaffId, lineId: string, lang: Lang, kind: string, emote: 'heart' | 'cup' | null) => {
    const line = coupleLine(lineId);
    if (!line) return;
    const now = o.nowMs();
    if (emote) o.feedback.reaction(who, emote, 2600, now);
    const guarded = kind !== 'closing' && now - lastCoupleMs < COUPLE_GUARD_MS;
    if (guarded) return;
    lastCoupleMs = now;
    say({ anchor: who, text: line[lang], lang, kind: 'couple', speaker: who, sub: (o.uiLang?.() ?? 'vi') === 'en' && lang !== 'en' ? line.en : undefined });
  };
  let firstSnapshot = true;
  /** Who stands at each post right now (updated from snapshots; the opening layout until the first one). */
  const holders: Record<PostId, StaffId> = { kitchen: 'anh', front: 'son' };
  let wasRotating = false;
  let replyAt: { atMs: number; speaker: StaffId; lang: Lang } | null = null;
  const REPLY_DELAY_MS = 1600;
  /** Lines that follow another a moment later (the cashier answers the order). Drained on every snapshot. */
  let pending: { atMs: number; run(): void }[] = [];
  const later = (ms: number, run: () => void) => {
    if (o.reduced() || ms <= 0) run();
    else pending.push({ atMs: o.nowMs() + ms, run });
  };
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
      pending = [];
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
          case 'couple_moment': {
            const emote = e.kind === 'quiet' ? 'cup' : e.kind === 'closing' || e.kind === 'compliment' || e.kind === 'handoff' ? null : 'heart';
            coupleBubble(e.speaker, e.lineId, e.lang, e.kind, emote);
            if (e.kind === 'compliment') o.feedback.reaction(e.to, 'heart', 2600, o.nowMs());
            break;
          }
          case 'couple_reply': {
            const emote = e.kind === 'quiet' ? 'cup' : e.kind === 'closing' ? null : e.accept ? 'heart' : null;
            const wait = e.kind === 'closing' ? 1300 : 900;
            later(wait, () => coupleBubble(e.staff, e.lineId, e.lang, e.kind, emote));
            break;
          }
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
            g.dishId = e.dishId; // a player guest chose it just now
            g.spec = e.spec ?? null;
            g.drinkId = e.drinkId ?? null;
            const dish = dishNameFor(e.dishId, g.lang);
            const prefs = prefsText(g.spec, g.lang, o.banhmi);
            const trigger = orderTrigger(g.channel === 'drive_thru' ? 'drive_thru' : g.channel === 'dine_in' ? 'dine_in' : 'walk_up', prefs !== null);
            const base = g.channel === 'drive_thru' ? 'order_speaker' : 'order_counter';
            const line = pickLine(o.dialogue.lines, trigger, g.lang, o.rng.next()) ?? pickLine(o.dialogue.lines, base, g.lang, o.rng.next()) ?? pickLine(o.dialogue.lines, 'order', g.lang, o.rng.next());
            if (!line) break;
            say({ anchor: e.guestId, text: fillOrderLine(line.text, { dish, prefs }), lang: line.lang, kind: 'order', dishId: e.dishId, speaker: e.guestId });
            // a drink add-on is a second short line from the same guest
            const guestId = e.guestId;
            if (g.drinkId) {
              const withDrink = pickLine(o.dialogue.lines, 'order_with_drink', g.lang, o.rng.next());
              const drinkText = dishNameFor(g.drinkId, g.lang);
              if (withDrink) later(1300, () => say({ anchor: guestId, text: fillOrderLine(withDrink.text, { drink: drinkText }), lang: withDrink.lang, kind: 'order', speaker: guestId }));
            }
            // the cashier repeats the order with the price; sometimes a guest corrects it; on foot, then asks how they pay
            const price = e.priceUsd ?? dishPriceFor(e.dishId);
            const confirm = pickLine(o.dialogue.lines, 'cashier_confirm', g.lang, o.rng.next());
            const priceText = price === null ? '' : formatPrice(price);
            const front = holders.front;
            if (confirm) later(700, () => say({ anchor: front, text: fillLine(confirm.text, dish, priceText), lang: confirm.lang, kind: 'greet', speaker: front }));
            if (o.rng.next() < 0.12) {
              const fix = pickLine(o.dialogue.lines, 'order_correction', g.lang, o.rng.next());
              if (fix) later(2400, () => say({ anchor: guestId, text: fillLine(fix.text, dish), lang: fix.lang, kind: 'order', speaker: guestId }));
            } else if (g.channel !== 'drive_thru' && o.rng.next() < 0.5) {
              const pay = pickLine(o.dialogue.lines, 'pay_prompt', g.lang, o.rng.next());
              if (pay) later(2400, () => say({ anchor: front, text: pay.text, lang: pay.lang, kind: 'greet', speaker: front }));
            }
            break;
          }
          case 'id_checked': {
            const g = guests.get(e.guestId);
            if (!g) break;
            const ask = pickLine(o.dialogue.lines, 'id_check_ask', g.lang, o.rng.next());
            if (ask) say({ anchor: e.staff, text: ask.text, lang: ask.lang, kind: 'greet', speaker: e.staff });
            const guestId = e.guestId;
            const reply = pickLine(o.dialogue.lines, e.ok ? 'id_check_show' : 'id_forgot', g.lang, o.rng.next());
            const drinkText = e.drinkId ? dishNameFor(e.drinkId, g.lang) : '';
            if (reply) later(900, () => say({ anchor: guestId, text: fillOrderLine(reply.text, { drink: drinkText }), lang: reply.lang, kind: 'order', speaker: guestId }));
            break;
          }
          case 'order_mistake': {
            // an option that did not match: the guest corrects the first wrong part ("Dạ không pate nha em")
            const g = guests.get(e.guestId);
            if (!g || !e.part) break;
            const fixText = e.part === 'drink' ? (g.drinkId ? dishNameFor(g.drinkId, g.lang) : (g.lang === 'en' ? 'no drink' : 'không uống gì')) : g.spec ? partPhrase(e.part, g.spec, g.lang, o.banhmi) : null;
            const fix = fixText ? pickLine(o.dialogue.lines, 'order_option_correction', g.lang, o.rng.next()) : null;
            if (fix && fixText) say({ anchor: e.guestId, text: fillOrderLine(fix.text, { fix: fixText }), lang: fix.lang, kind: 'order', speaker: e.guestId });
            break;
          }
          case 'guest_reacted': {
            const g = guests.get(e.guestId);
            if (!g) break;
            // a perfect AI build only sometimes gets a bubble (1 in 4), so the shop does not chatter
            if (e.verdict === 'perfect' && o.rng.next() >= 0.25) break;
            const trigger = e.verdict === 'perfect' ? 'banhmi_perfect' : e.verdict === 'minor' ? 'banhmi_minor' : 'banhmi_wrong';
            const line = pickLine(o.dialogue.lines, trigger, g.lang, o.rng.next());
            const miss = g.spec ? missPhrase(g.spec, e.mismatches, g.lang, o.banhmi) : null;
            const guestId = e.guestId;
            if (line) later(1400, () => say({ anchor: guestId, text: fillOrderLine(line.text, { miss }), lang: line.lang, kind: e.verdict === 'perfect' ? 'compliment' : 'order', speaker: guestId }));
            break;
          }
          case 'guest_seated': {
            const g = guests.get(e.guestId);
            const line = g && pickLine(o.dialogue.lines, 'seat_offer', g.lang, o.rng.next());
            if (line) say({ anchor: holders.front, text: line.text, lang: line.lang, kind: 'greet', speaker: holders.front });
            break;
          }
          case 'table_checked': {
            const g = guests.get(e.guestId);
            if (!g) break;
            const who = e.staff ?? holders.front;
            const ask = pickLine(o.dialogue.lines, 'check_table', g.lang, o.rng.next());
            if (ask) say({ anchor: who, text: ask.text, lang: ask.lang, kind: 'greet', speaker: who });
            const reply = pickLine(o.dialogue.lines, 'check_reply', g.lang, o.rng.next());
            const guestId = e.guestId;
            if (reply) later(1800, () => say({ anchor: guestId, text: reply.text, lang: reply.lang, kind: 'farewell', speaker: guestId }));
            break;
          }
          case 'guest_acknowledged': {
            const g = guests.get(e.guestId);
            if (!g || !e.withinWindow) break;
            const trigger = g.channel === 'drive_thru' ? 'greet_window' : 'greet_counter';
            const line = pickLine(o.dialogue.lines, trigger, g.lang, o.rng.next()) ?? pickLine(o.dialogue.lines, 'greet_window', g.lang, o.rng.next());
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
            if (!g) break;
            const who = e.staff ?? holders.front;
            if (g.drinkId) {
              const served = pickLine(o.dialogue.lines, 'drink_served', g.lang, o.rng.next());
              const drinkText = dishNameFor(g.drinkId, g.lang);
              if (served) later(900, () => say({ anchor: who, text: fillOrderLine(served.text, { drink: drinkText }), lang: served.lang, kind: 'greet', speaker: who }));
            }
            if (g.channel === 'dine_in') {
              const line = pickLine(o.dialogue.lines, 'food_delivered', g.lang, o.rng.next());
              if (line) say({ anchor: who, text: line.text, lang: line.lang, kind: 'greet', speaker: who });
              break;
            }
            const price = dishPriceFor(g.dishId);
            const pay = pickLine(o.dialogue.lines, 'window_pay', g.lang, o.rng.next());
            if (pay) say({ anchor: who, text: fillLine(pay.text, dishNameFor(g.dishId, g.lang), price === null ? '' : formatPrice(price)), lang: pay.lang, kind: 'greet', speaker: who });
            if (o.rng.next() < 0.5) break;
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
          case 'guest_said': {
            // the player's own words: a bubble and a log line, never the Lời khen journal
            const line = o.dialogue.lines.find((l) => l.id === e.lineId);
            if (line) say({ anchor: e.guestId, text: line.text, lang: line.lang, kind: line.trigger === 'compliment' ? 'compliment' : 'farewell', aimAt: line.trigger === 'compliment' ? holders.kitchen : undefined, speaker: e.guestId });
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
      if (pending.length > 0) {
        const now = o.nowMs();
        const due = pending.filter((p) => p.atMs <= now);
        pending = pending.filter((p) => p.atMs > now);
        for (const p of due) p.run();
      }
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
