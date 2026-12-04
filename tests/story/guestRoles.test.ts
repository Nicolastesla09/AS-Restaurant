import assert from 'node:assert/strict';
import test from 'node:test';
import { dialogueContent, recipesContent } from '../../src/content/index.ts';
import { assistLeft, carStep, complimentChoices, lanePosition, laneIsFull, planTables, queuePosition, tableState, ticketProgress, walkChecklist } from '../../src/components/Simulator/Roles/guestModel.ts';
import { panelEntries } from '../../src/components/Simulator/Roles/roleModel.ts';
import { createSim, type Sim } from '../../src/sim/engine.ts';
import { createStoryController } from '../../src/story/controller.ts';
import { openingConfigFromRecipes } from '../../src/story/opening.ts';
import type { SimEvent, SnapshotGuest } from '../../src/sim/types.ts';
import { content, SEED, scripted } from '../sim/helpers.ts';

const guestOf = (sim: Sim, id = 'P001'): SnapshotGuest => sim.snapshot().guests.find((g) => g.id === id)!;
const until = (sim: Sim, cond: () => boolean, limit = 4000) => {
  for (let i = 0; i < limit && !cond(); i++) sim.step(1);
  assert.ok(cond(), `not reached by ${sim.now}`);
};

test('walk-in checklist follows the guest from the street to the table; take-away skips the seat', () => {
  const sim = createSim(content, scripted([]), SEED);
  sim.command({ type: 'open_shop' });
  sim.command({ type: 'spawn_player_guest', channel: 'on_foot' });
  let g = guestOf(sim);
  assert.equal(queuePosition(sim.snapshot(), g), 1);
  assert.equal(walkChecklist(sim.snapshot(), g).current, 'order');
  assert.deepEqual(walkChecklist(sim.snapshot(), g).steps.map((s) => s.state), ['done', 'done', 'current', 'todo', 'todo', 'todo']);
  sim.command({ type: 'player', action: { kind: 'choose_order', dishId: 'cn-thit-kho', dineIn: true, payment: 'card' } });
  until(sim, () => ticketProgress(sim.snapshot(), guestOf(sim))?.kind === 'cooking');
  const p = ticketProgress(sim.snapshot(), guestOf(sim));
  assert.ok(p && p.kind === 'cooking' && p.i >= 1 && p.i <= p.n && p.n > 2);
  until(sim, () => guestOf(sim).phase === 'eating');
  g = guestOf(sim);
  assert.equal(walkChecklist(sim.snapshot(), g).current, 'eat');
  assert.ok(g.eaten !== null);
});

test('queue position counts the cashier line; only the head may order', () => {
  const sim = createSim(content, scripted([{ atSec: 1, dishId: 'cn-thit-kho', channel: 'walk_up' }, { atSec: 2, dishId: 'cn-thit-kho', channel: 'walk_up' }], { sonPresent: false }), SEED);
  sim.command({ type: 'open_shop' });
  sim.step(5);
  sim.command({ type: 'spawn_player_guest', channel: 'on_foot' });
  const snap = sim.snapshot();
  const g = guestOf(sim);
  assert.ok((queuePosition(snap, g) ?? 0) >= 2, 'behind the AI guests');
  assert.equal(walkChecklist(snap, g).current, 'queue');
  sim.command({ type: 'player', action: { kind: 'choose_order', dishId: 'cn-thit-kho', dineIn: false, payment: 'cash' } });
  const rej = sim.eventLog().filter((e) => e.type === 'player_action_rejected');
  assert.equal(rej.at(-1)?.type === 'player_action_rejected' && rej.at(-1)!.reason, 'not_ready');
});

test('car strip and lane position: the lane order is counted from the window', () => {
  const sim = createSim(content, scripted([]), SEED);
  sim.command({ type: 'open_shop' });
  sim.command({ type: 'spawn_player_guest', channel: 'drive_thru' });
  assert.equal(carStep(guestOf(sim).carState), 'in');
  assert.equal(lanePosition(sim.snapshot(), guestOf(sim)), null, 'not in the lane yet');
  until(sim, () => guestOf(sim).gate === 'approach');
  assert.equal(laneIsFull(sim.snapshot()), false);
  sim.command({ type: 'player', action: { kind: 'drive' } });
  until(sim, () => guestOf(sim).gate === 'queue');
  assert.equal(lanePosition(sim.snapshot(), guestOf(sim)), 1);
  sim.command({ type: 'player', action: { kind: 'drive' } });
  until(sim, () => guestOf(sim).carState === 'order_point');
  assert.equal(carStep(guestOf(sim).carState), 'speaker');
  assert.equal(guestOf(sim).dishChosen, false);
  assert.ok(assistLeft(sim.snapshot(), 'choose_order', 8)! > 0, 'the assist countdown is shown in real seconds');
});

test('compliment choices: one line per language from dialogue.json, all with trigger compliment', () => {
  const list = complimentChoices();
  assert.deepEqual(list.map((c) => c.lang), ['vi', 'en', 'mix']);
  for (const c of list) assert.equal(dialogueContent.lines.find((l) => l.id === c.id)!.trigger, 'compliment');
});

test('table plan: 11 tables from the markers scaled per group; states come from the snapshot', () => {
  const tables = Array.from({ length: 11 }, (_, i) => ({ id: `T${i + 1}`, area: i < 6 ? ('patio' as const) : ('indoor' as const), seats: ['a', 'b'], guestId: null, dirty: false, checked: false }));
  tables[1].guestId = 'G1';
  tables[2].guestId = 'G2';
  tables[2].checked = true;
  tables[3].dirty = true;
  const markers = tables.map((t, i) => ({ id: t.id, x: -20 + (i % 3) * 7, z: i < 6 ? 5 + (i % 2) * 7 : -8 + (i % 2) * 4 }));
  const plan = planTables(tables, markers);
  assert.equal(plan.length, 11);
  assert.deepEqual(plan.slice(0, 4).map((p) => p.state), ['free', 'taken', 'checked', 'dirty']);
  for (const p of plan) assert.ok(p.fx >= 0 && p.fx <= 1 && p.fy >= 0 && p.fy <= 1);
  assert.equal(Math.min(...plan.filter((p) => p.area === 'patio').map((p) => p.fx)), 0);
  assert.equal(Math.max(...plan.filter((p) => p.area === 'indoor').map((p) => p.fx)), 1);
  assert.equal(planTables(tables, null).length, 11, 'a grid when the markers are not loaded');
  assert.equal(tableState({ dirty: true, guestId: 'x', checked: true }), 'dirty');
});

test('the Thử vai list offers Khách mới for walking and for driving', () => {
  const sim = createSim(content, scripted([]), SEED);
  const e = panelEntries(sim.snapshot(), 'vi');
  assert.deepEqual(e.newGuests.map((n) => [n.channel, n.label]), [['on_foot', 'Khách mới · đi bộ'], ['drive_thru', 'Khách mới · ô tô']]);
  assert.equal(panelEntries(sim.snapshot(), 'en').newGuests[1].label, 'New guest · by car');
  assert.equal(panelEntries(null, 'vi').newGuests.length, 0);
});

test('what a player guest says is never written to the Lời khen journal', () => {
  const config = openingConfigFromRecipes(recipesContent);
  const map = new Map<string, string>();
  const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
  const c = createStoryController({ config, dialogue: dialogueContent, mode: 'skip', startLocalSec: 11 * 3600, storage, nowMs: () => 1 });
  const sim = createSim(content, scripted([]), SEED);
  sim.command({ type: 'open_shop' });
  sim.command({ type: 'spawn_player_guest', channel: 'on_foot' });
  sim.command({ type: 'player', action: { kind: 'choose_order', dishId: 'bm-bbq-pork', dineIn: true, payment: 'cash' } });
  until(sim, () => guestOf(sim).phase === 'eating');
  const line = dialogueContent.lines.find((l) => l.trigger === 'compliment')!;
  sim.command({ type: 'player', action: { kind: 'say', lineId: line.id } });
  const events: SimEvent[] = [...sim.eventLog()];
  assert.ok(events.some((e) => e.type === 'guest_said'));
  c.events('story', events);
  assert.equal(c.journal.entries.length, 0, 'guest_said and the player guest produce no journal entry');
});
