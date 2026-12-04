import assert from 'node:assert/strict';
import test from 'node:test';
import { rolesContent } from '../../src/content/index.ts';
import { REJECT_REASONS, ROLE_UI_KEYS } from '../../src/sim/content.ts';
import { cardsFor, dockActions, describeRoleEvent, guestStatus, labelFor, newCardsSummary, panelEntries, rejectText, roleOf, stepLabel } from '../../src/components/Simulator/Roles/roleModel.ts';
import { createSim } from '../../src/sim/engine.ts';
import type { SimSnapshot } from '../../src/sim/types.ts';
import { actionFor, content, SEED, scripted } from '../sim/helpers.ts';
import { createRng } from '../../src/sim/rng.ts';

const ARRIVALS = [
  { atSec: 10, dishId: 'cn-thit-kho', channel: 'walk_up' as const },
  { atSec: 20, dishId: 'bm-bbq-pork', channel: 'walk_up' as const },
  { atSec: 40, dishId: 'fav-goi-cuon', channel: 'drive_thru' as const },
  { atSec: 60, dishId: 'cn-thit-kho', channel: 'dine_in' as const },
];
const run = (until: number, target: 'anh' | 'son') => {
  const sim = createSim(content, scripted(ARRIVALS), SEED);
  sim.command({ type: 'open_shop' });
  sim.command({ type: 'take_control', target: { kind: 'staff', id: target } });
  while (sim.now < until) sim.step(1);
  return sim;
};
const dishOf = () => undefined;

test('labelFor never returns a raw staff id, in both languages', () => {
  for (const lang of ['vi', 'en'] as const) {
    for (const id of ['anh', 'son'] as const) {
      for (const role of ['owner', 'cashier', 'cook'] as const) {
        const l = labelFor({ kind: 'staff', id, role }, lang);
        assert.ok(!/\banh\b|\bson\b/.test(l), l);
        assert.ok(l.includes(' · '));
      }
    }
  }
  assert.equal(labelFor({ kind: 'staff', id: 'anh', role: 'cook' }, 'vi', { played: true }), 'Bạn · Loan Anh · Đầu bếp');
  assert.equal(labelFor({ kind: 'guest', channel: 'drive_thru' }, 'en'), 'Guest · by car');
});

test('roles.json has vi and en text for every UI key and every reject reason', () => {
  for (const k of ROLE_UI_KEYS) assert.ok(rolesContent.ui[k].vi && rolesContent.ui[k].en, k);
  for (const r of REJECT_REASONS) {
    assert.ok(rejectText(r, 'vi').length > 2 && rejectText(r, 'en').length > 2, r);
  }
  assert.equal(rejectText('table_dirty', 'vi'), 'Bàn chưa dọn.');
});

test('the Thử vai list: both staff with live labels, the not-live front role, guests capped at 8 and ordered', () => {
  const sim = createSim(content, scripted(ARRIVALS), SEED);
  sim.command({ type: 'open_shop' });
  while (sim.now < 100) sim.step(1);
  const snap = sim.snapshot();
  const e = panelEntries(snap, 'vi');
  assert.deepEqual(e.staff.map((s) => s.label), ['Loan Anh · Đầu bếp', 'Sơn · Thu ngân']);
  assert.ok(e.guests.length <= 8);
  assert.ok(e.guests.every((g) => g.label.startsWith('Khách') && g.status.length > 0));
  assert.equal(roleOf(snap, { kind: 'staff', id: 'son' }), 'cashier');
  assert.equal(guestStatus({ channel: 'drive_thru', phase: 'waiting_order' }, 'vi'), 'ở loa gọi món');
});

test('cards of a played cook: one per cook step, urgent ones first, and step labels come from recipes.json', () => {
  const sim = run(200, 'anh');
  const snap = sim.snapshot();
  const cards = cardsFor(snap, 'vi', { dishOfGuest: dishOf });
  assert.ok(cards.length > 0, 'the cook has work');
  assert.ok(cards.every((c) => c.kind === 'cook_step' && c.action?.kind === 'cook_step'));
  assert.ok(cards.every((c) => c.title.length > 0 && c.title !== 'cook'));
  const urgent = cards.findIndex((c) => c.urgentLeftSec !== null);
  if (urgent >= 0) assert.ok(cards.slice(0, urgent).every((c) => c.urgentLeftSec !== null));
  assert.equal(stepLabel('crisp', 'cn-thit-kho', 'vi'), 'Nhấc nắp · cháy giòn');
  assert.equal(stepLabel('grill', 'bm-bbq-pork', 'en'), 'Grill the pork');
});

test('cards of a played cashier: greet first, then the menu; pack and hand-off sit on their own tab', () => {
  const sim = run(90, 'son');
  const snap = sim.snapshot();
  const cards = cardsFor(snap, 'vi', { dishOfGuest: dishOf });
  const order = cards.filter((c) => c.tab === 'order');
  assert.ok(order.length > 0, 'a guest is waiting to order');
  assert.ok(order.every((c) => c.needs === 'greet' || c.needs === 'menu'));
  // after the greeting of the first guest the card asks for the menu
  const first = order[0];
  const prompt = snap.player!.prompts.find((p) => p.guestId === first.guestId && p.kind === 'greet');
  if (prompt) {
    const act = actionFor(sim, prompt, createRng(1));
    sim.command({ type: 'player', action: act! });
    for (let i = 0; i < 30; i++) sim.step(1);
    const again = cardsFor(sim.snapshot(), 'vi', { dishOfGuest: (id) => (id === first.guestId ? 'fav-goi-cuon' : undefined) });
    const card = again.find((c) => c.guestId === first.guestId);
    assert.ok(!card || card.needs === 'menu', 'after the greeting the menu is unlocked');
  }
});

test('new cards are summarised for the screen reader, at most three titles', () => {
  const sim = run(200, 'anh');
  const cards = cardsFor(sim.snapshot(), 'vi', { dishOfGuest: dishOf });
  assert.equal(newCardsSummary(cards, cards, 'vi'), null);
  const line = newCardsSummary([], cards, 'vi');
  assert.ok(line && line.includes(`${cards.length} việc mới`));
});

test('log lines for role play exist in both languages and never show raw ids as names', () => {
  const sim = run(30, 'anh');
  const snap: SimSnapshot = sim.snapshot();
  const ctx = { snapshot: snap, archetypeOf: () => undefined, dishOfGuest: dishOf };
  for (const lang of ['vi', 'en'] as const) {
    const taken = describeRoleEvent({ t: 1, type: 'control_taken', target: { kind: 'staff', id: 'anh' }, role: 'cook' }, lang, ctx);
    assert.ok(taken && taken.includes('Loan Anh') && !/\banh\b/.test(taken));
    const rej = describeRoleEvent({ t: 2, type: 'player_action_rejected', action: { kind: 'cook_step', ticketId: 'T001' }, reason: 'station_busy' }, lang, ctx);
    assert.ok(rej && rej.includes(rejectText('station_busy', lang)));
    const assist = describeRoleEvent({ t: 3, type: 'auto_assist', target: { kind: 'staff', id: 'anh' }, task: 'grill', ticketId: 'T002', guestId: null, tableId: null }, lang, ctx);
    assert.ok(assist && assist.includes('T002'));
  }
});

test('dockActions: at most three, urgent first, labels in both languages, cook steps carry their action', () => {
  const sim = run(200, 'anh');
  const cards = cardsFor(sim.snapshot(), 'vi', { dishOfGuest: dishOf });
  const dock = dockActions(cards, 'cook');
  assert.ok(dock.length > 0 && dock.length <= 3);
  assert.ok(dock.every((d) => d.action?.kind === 'cook_step' && d.short.vi.length > 0 && d.short.en.length > 0));
  const urgent = dock.findIndex((d) => d.urgent);
  if (urgent >= 0) assert.ok(dock.slice(0, urgent).every((d) => d.urgent), 'urgent actions lead');
  const fake = (id: string, urgentLeftSec: number | null) => ({ ...cards[0], id, urgentLeftSec });
  const mixed = dockActions([fake('a', null), fake('b', 12), fake('c', null), fake('d', null)], 'cook');
  assert.deepEqual(mixed.map((d) => d.id), ['b', 'a', 'c']);
  assert.equal(mixed[0].short.vi, 'Nhấc nắp!');
  assert.deepEqual(dockActions([], 'owner'), []);
});

test('dockActions for the cashier: greet and order open the drawer, hand-off is one tap', () => {
  const sim = run(90, 'son');
  const cards = cardsFor(sim.snapshot(), 'vi', { dishOfGuest: dishOf });
  const dock = dockActions(cards, 'cashier');
  assert.ok(dock.length > 0 && dock.length <= 3);
  for (const d of dock) {
    const c = cards.find((x) => x.id === d.id)!;
    assert.equal(d.action, c.action);
    if (c.needs === 'greet' || c.needs === 'menu') assert.equal(d.action, null);
  }
});
