import assert from 'node:assert/strict';
import test from 'node:test';
import { CUE_GAP_MS, cueFor, CueGate, MAX_CUE_SPEED } from '../../src/services/sceneAudio.ts';
import { MUSIC_BASS, MUSIC_MELODY, noteHz, PENTATONIC_HZ } from '../../src/services/soundService.ts';
import { parseMarkdown } from '../../src/components/Simulator/Hud/markdown.ts';
import { DEFAULT_PREFS, loadPrefs, PREFS_KEY, sanitizePrefs, savePrefs } from '../../src/components/Simulator/Hud/prefs.ts';
import type { SimEvent } from '../../src/sim/types.ts';

const ev = (e: Partial<SimEvent> & { type: SimEvent['type'] }) => ({ t: 0, ...e }) as SimEvent;

test('sim events map to cues: lid, bell, sizzle on burner and grill, drip on drinks, engine for cars', () => {
  assert.equal(cueFor(ev({ type: 'lid_lifted', ticketId: 'T1' })), 'lidClink');
  assert.equal(cueFor(ev({ type: 'ticket_ready', ticketId: 'T1', guestId: 'G1' })), 'bell');
  assert.equal(cueFor(ev({ type: 'shop_opened' })), 'bell');
  const step = (station: string) => ev({ type: 'step_started', ticketId: 'T1', guestId: 'G1', step: 'cook', staff: 'anh', station, unit: 0, handsSec: 5, penalized: false } as never);
  assert.equal(cueFor(step('burner')), 'sizzle');
  assert.equal(cueFor(step('grill')), 'sizzle');
  assert.equal(cueFor(step('drinks')), 'phinDrip');
  assert.equal(cueFor(step('pack')), null);
  assert.equal(cueFor(ev({ type: 'car_entered_lane', carId: 'C1', guestId: 'G1' })), 'carEngine');
  assert.equal(cueFor(ev({ type: 'car_balked', carId: 'C1', guestId: 'G1' })), 'carEngine');
  assert.equal(cueFor(ev({ type: 'guest_arrived', channel: 'dine_in' } as never)), 'carDoor');
  assert.equal(cueFor(ev({ type: 'guest_arrived', channel: 'drive_thru' } as never)), null);
  assert.equal(cueFor(ev({ type: 'compliment', guestId: 'G1', lineId: 'x', lang: 'vi' })), 'ding');
});

test('cue gate: rate limit per cue and silence above the fast-forward speed', () => {
  const gate = new CueGate();
  assert.equal(gate.allow('bell', 0, 15), true);
  assert.equal(gate.allow('bell', CUE_GAP_MS.bell - 1, 15), false);
  assert.equal(gate.allow('bell', CUE_GAP_MS.bell + 1, 15), true);
  assert.equal(gate.allow('lidClink', 10, 15), true, 'a different cue is not limited by the bell');
  assert.equal(gate.allow('sizzle', 99999, MAX_CUE_SPEED + 1), false);
  gate.reset();
  assert.equal(gate.allow('bell', 0, 15), true);
});

test('music loop is pentatonic and has a bass for every bar', () => {
  assert.equal(MUSIC_MELODY.length % 8, 0);
  for (const n of MUSIC_MELODY) assert.ok(n >= -1 && n < PENTATONIC_HZ.length);
  for (const b of MUSIC_BASS) assert.ok(b >= 0 && b < PENTATONIC_HZ.length);
  assert.equal(noteHz(0), 261.63);
  // pentatonic: no semitone steps between neighbouring degrees (C D E G A)
  for (let i = 1; i < 5; i++) assert.ok(PENTATONIC_HZ[i] / PENTATONIC_HZ[i - 1] > 1.09);
});

test('preferences: defaults, sanitising and storage round trip', () => {
  assert.deepEqual(sanitizePrefs(null), DEFAULT_PREFS);
  assert.deepEqual(sanitizePrefs({ volume: 7, quality: 'ultra', nameTags: 'yes' }), { ...DEFAULT_PREFS, volume: 1 });
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  savePrefs({ ...DEFAULT_PREFS, nameMode: 'staff', assistSec: 30, soundOn: false, volume: 0.25, quality: 'low', phoneMode: 'on', guidance: 'story', storyDone: { cook: ['cook.walk'] } }, storage);
  assert.ok(store.has(PREFS_KEY));
  assert.deepEqual(loadPrefs(storage), { ...DEFAULT_PREFS, nameMode: 'staff', assistSec: 30, soundOn: false, volume: 0.25, quality: 'low', phoneMode: 'on', guidance: 'story', storyDone: { cook: ['cook.walk'] } });
  assert.equal(sanitizePrefs({ nameTags: false }).nameMode, 'off'); // the v4 switch
  assert.equal(sanitizePrefs({ assistSec: 45 }).assistSec, 90);
  assert.deepEqual(loadPrefs({ getItem: () => '{bad json' }), DEFAULT_PREFS);
  assert.doesNotThrow(() => savePrefs(DEFAULT_PREFS, { setItem: () => { throw new Error('full'); } }));
});

test('markdown reader handles the headings, bullets and the credits table', () => {
  const blocks = parseMarkdown('# Credits\n\n## Map data\n- OpenStreetMap — © OpenStreetMap contributors (ODbL).\n  more text\n\n| A | B |\n| --- | --- |\n| x | y |\n\nplain line\n| stray');
  assert.deepEqual(blocks[0], { type: 'heading', level: 1, text: 'Credits' });
  assert.deepEqual(blocks[2], { type: 'bullets', items: ['OpenStreetMap — © OpenStreetMap contributors (ODbL). more text'] });
  assert.deepEqual(blocks[3], { type: 'table', header: ['A', 'B'], rows: [['x', 'y']] });
  assert.equal(blocks[4].type, 'paragraph');
  assert.equal(blocks.length >= 5, true);
});

test('preferences: weather mode, pick, season, unit and flashes are checked and default to live, soft, auto', () => {
  const d = sanitizePrefs(null);
  assert.deepEqual([d.weatherMode, d.weatherPick, d.weatherSeason, d.tempUnit, d.flashes], ['live', 'clear', 'summer_monsoon', 'auto', 'soft']);
  const p = sanitizePrefs({ weatherMode: 'pick', weatherPick: 'monsoon', weatherSeason: 'winter', tempUnit: 'F', flashes: 'off' });
  assert.deepEqual([p.weatherMode, p.weatherPick, p.weatherSeason, p.tempUnit, p.flashes], ['pick', 'monsoon', 'winter', 'F', 'off']);
  const bad = sanitizePrefs({ weatherMode: 'x', weatherPick: 'fog', weatherSeason: 'x', tempUnit: 'K', flashes: 'strobe' });
  assert.deepEqual([bad.weatherMode, bad.weatherPick, bad.weatherSeason, bad.tempUnit, bad.flashes], ['live', 'clear', 'summer_monsoon', 'auto', 'soft']);
});

test('preferences: storyDone keeps only known roles and short string ids', () => {
  const p = sanitizePrefs({ storyDone: { cook: ['cook.walk', 7, 'x'.repeat(80)], ghost: ['a'], owner: 'nope' } });
  assert.deepEqual(p.storyDone, { cook: ['cook.walk'] });
  assert.deepEqual(sanitizePrefs(null).storyDone, {});
});
