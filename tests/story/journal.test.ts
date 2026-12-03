import assert from 'node:assert/strict';
import test from 'node:test';
import { dialogueContent, recipesContent } from '../../src/content/index.ts';
import { createStoryController } from '../../src/story/controller.ts';
import { FIRST_VISIT_KEY, readFirstVisit, writeFirstVisit } from '../../src/story/firstVisit.ts';
import { appendEntry, createJournalStore, JOURNAL_KEY, MAX_JOURNAL_ENTRIES, parseJournal, type JournalEntry, type StorageLike } from '../../src/story/journal.ts';
import { openingConfigFromRecipes } from '../../src/story/opening.ts';
import type { SimEvent } from '../../src/sim/types.ts';

const entry = (n: number, patch: Partial<JournalEntry> = {}): JournalEntry => ({ id: `e${n}`, text: `Ngon quá! ${n}`, lang: 'vi', guest: 'cyclist', localTime: '11:0' + (n % 10), savedAt: n, ...patch });

function memory(): StorageLike & { map: Map<string, string>; writes: number } {
  const map = new Map<string, string>();
  const s = {
    map,
    writes: 0,
    getItem: (k: string) => map.get(k) ?? null,
    setItem(k: string, v: string) {
      s.writes += 1;
      map.set(k, v);
    },
    removeItem: (k: string) => void map.delete(k),
  };
  return s;
}

test('journal: parses stored JSON defensively and keeps only valid entries', () => {
  assert.deepEqual(parseJournal(null), []);
  assert.deepEqual(parseJournal('not json'), []);
  assert.deepEqual(parseJournal('{"a":1}'), []);
  const good = entry(1);
  assert.deepEqual(parseJournal(JSON.stringify([good, { id: 5 }, null, { ...good, lang: 'fr' }])), [good]);
});

test('journal: append de-duplicates by id and keeps the newest MAX entries', () => {
  let list: JournalEntry[] = [];
  list = appendEntry(list, entry(1));
  assert.equal(appendEntry(list, entry(1)).length, 1);
  for (let i = 2; i < MAX_JOURNAL_ENTRIES + 20; i++) list = appendEntry(list, entry(i));
  assert.equal(list.length, MAX_JOURNAL_ENTRIES);
  assert.equal(list.at(-1)!.id, `e${MAX_JOURNAL_ENTRIES + 19}`);
  assert.ok(!list.some((e) => e.id === 'e1'));
});

test('journal store: persists to storage, survives a reload, and works when storage throws', () => {
  const storage = memory();
  const a = createJournalStore(storage);
  assert.equal(a.add(entry(1, { text: 'Cơm niêu cháy giòn · Ngon quá!' })), true);
  assert.equal(a.add(entry(1)), false, 'same id is not added twice');
  assert.ok(storage.map.has(JOURNAL_KEY));
  const b = createJournalStore(storage);
  assert.equal(b.entries.length, 1);
  assert.equal(b.entries[0].text, 'Cơm niêu cháy giòn · Ngon quá!', 'diacritics round-trip');

  const broken: StorageLike = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('quota');
    },
    removeItem() {
      throw new Error('blocked');
    },
  };
  const c = createJournalStore(broken);
  assert.equal(c.entries.length, 0);
  assert.equal(c.add(entry(2)), true);
  assert.equal(c.entries.length, 1, 'the in-memory journal still works');
  assert.equal(c.persisted, false);
  c.clear();
  assert.equal(c.entries.length, 0);
  const none = createJournalStore(null);
  assert.equal(none.add(entry(3)), true);
});

test('firstVisitDone: per device, tolerant of broken storage', () => {
  const storage = memory();
  assert.deepEqual(readFirstVisit(storage), { done: false, at: null });
  assert.equal(writeFirstVisit(1234, storage), true);
  assert.deepEqual(readFirstVisit(storage), { done: true, at: 1234 });
  storage.map.set(FIRST_VISIT_KEY, '{oops');
  assert.equal(readFirstVisit(storage).done, false);
  const broken: StorageLike = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => undefined };
  assert.equal(readFirstVisit(broken).done, false);
  assert.equal(writeFirstVisit(1, broken), false);
});

const config = openingConfigFromRecipes(recipesContent);
const arrived = { t: 3, type: 'guest_arrived', guestId: 'G001', archetype: 'cyclist', channel: 'walk_up', language: 'en', dishId: 'bm-bbq-pork', partySize: 1 } as SimEvent;
const complimented = (t: number, lineId: string) => ({ t, type: 'compliment', guestId: 'G001', lineId, lang: 'en' }) as SimEvent;

test('story controller: a compliment event writes the journal entry in the guest language, with the dish and the shop time', () => {
  const storage = memory();
  const c = createStoryController({ config, dialogue: dialogueContent, mode: 'skip', startLocalSec: 11 * 3600, storage, nowMs: () => 1000 });
  c.events('story', [arrived, complimented(125, 'compliment-en-2')]);
  assert.equal(c.journal.entries.length, 1);
  const e = c.journal.entries[0];
  assert.equal(e.text, 'That crispy rice crust is perfect.');
  assert.equal(e.lang, 'en');
  assert.equal(e.guest, 'cyclist');
  assert.equal(e.dishId, 'bm-bbq-pork');
  assert.equal(e.localTime, '11:02');
  assert.equal(c.lastJournalEntries.length, 1);
  // a second compliment at the same moment from the same guest is the same entry
  c.events('story', [complimented(125, 'compliment-en-2')]);
  assert.equal(c.journal.entries.length, 1);
});

test('story controller: finishing the opening writes firstVisitDone; the dev skip does not', () => {
  const storage = memory();
  const c = createStoryController({ config, dialogue: dialogueContent, mode: 'opening', startLocalSec: 35700, storage, nowMs: () => 777 });
  assert.equal(readFirstVisit(storage).done, false);
  c.skip();
  assert.equal(c.state.phase, 'done');
  assert.equal(readFirstVisit(storage).done, false, 'skip is a dev/test aid and leaves the device flag alone');

  const d = createStoryController({ config, dialogue: dialogueContent, mode: 'opening', startLocalSec: 35700, storage, nowMs: () => 777 });
  d.pressOpen();
  d.events('story', [{ t: 5, type: 'order_placed', ticketId: 'T001', guestId: 'G001', dishId: config.dishId } as SimEvent]);
  d.snapshot('story', { tickets: [{ id: 'T001', guestId: 'G001', dishId: config.dishId, status: 'in_progress', step: config.lidStep }] } as never);
  d.pressLid();
  d.events('story', [{ t: 9, type: 'handed_off', ticketId: 'T001', guestId: 'G001', staff: 'son' } as SimEvent, { ...complimented(9, 'compliment-vi-1') } as SimEvent]);
  assert.equal(d.state.phase, 'done');
  assert.deepEqual(readFirstVisit(storage), { done: true, at: 777 });
  assert.equal(d.firstVisitAt, 777);
});
