import assert from 'node:assert/strict';
import test from 'node:test';
import { MENU_ITEMS } from '../../src/data/menuData.ts';
import { dialogueContent, guestsContent, recipesContent, sceneConfig } from '../../src/content/index.ts';
import { parseDialogue, parseGuests, parseRecipes, parseSceneConfig } from '../../src/sim/content.ts';

const EXISTING_ARCHETYPES = [
  'ASU Student',
  'Downtown Tech Worker',
  'AZ Spice Lover',
  'Snowbird',
  'Vietnamese Expat',
];

test('scene.config.json has the placeholder values from M0', () => {
  assert.deepEqual(sceneConfig, {
    lat: 33.4484,
    lon: -112.074,
    radius_m: 120,
    rotation_deg: 0,
    name: 'placeholder',
  });
});

test('recipes.json: required dishes exist, use real menu IDs, and have valid steps', () => {
  const menuIds = new Set(MENU_ITEMS.map((m) => m.id));
  for (const id of ['cn-thit-kho', 'bm-bbq-pork', 'fav-goi-cuon', 'ref-ca-phe-sua-da']) {
    assert.ok(recipesContent.dishes[id], `missing recipe for ${id}`);
  }
  for (const id of Object.keys(recipesContent.dishes)) {
    assert.ok(menuIds.has(id), `recipe ${id} is not a menu dish ID`);
  }
  const claypot = recipesContent.dishes['cn-thit-kho'].steps;
  assert.deepEqual(
    claypot.map((s) => s.name),
    ['prep', 'cook', 'crisp', 'plate']
  );
  assert.equal(claypot[1].stationSec, 720);
  assert.equal(recipesContent.service.handoff.length, 2);
});

test('dialogue.json: at least 10 lines including 5 compliments, with unique IDs', () => {
  assert.ok(dialogueContent.lines.length >= 10);
  assert.ok(dialogueContent.lines.filter((l) => l.trigger === 'compliment').length >= 5);
  assert.equal(new Set(dialogueContent.lines.map((l) => l.id)).size, dialogueContent.lines.length);
  // Vietnamese diacritics survive the JSON round trip.
  assert.ok(dialogueContent.lines.some((l) => l.text.includes('Ngon quá!')));
  assert.ok(dialogueContent.lines.some((l) => l.text.includes('Cơm niêu cháy giòn')));
});

test('guests.json: existing archetypes plus the 12 plan 4.4 archetypes', () => {
  const ids = guestsContent.archetypes.map((a) => a.id);
  for (const a of EXISTING_ARCHETYPES) assert.ok(ids.includes(a), `missing ${a}`);
  assert.equal(guestsContent.archetypes.filter((a) => a.kind === 'v4').length, 12);
  assert.equal(new Set(ids).size, ids.length);
});

test('content parsers reject malformed input with a path in the message', () => {
  assert.throws(() => parseRecipes({ version: 1, dishes: { x: { steps: [{ name: 'a', role: 'chef', station: null, handsSec: 1, stationSec: 0 }] } }, service: { handoff: [], patioRun: [] } }), /recipes\.dishes\.x\.steps\[0\]\.role/);
  assert.throws(() => parseDialogue({ version: 1, lines: [{ id: 'a', lang: 'fr', text: 't', trigger: 'x' }] }), /dialogue\.lines\[0\]\.lang/);
  assert.throws(() => parseGuests({ version: 1, archetypes: [] }), /guests\.archetypes/);
  assert.throws(() => parseSceneConfig({ lat: 'x' }), /scene\.lat/);
});
