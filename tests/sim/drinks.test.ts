// A39: who adds a drink. Alcohol is dine-in only (never on drive-thru or take-away over 500 guests), the ID-check fallback is
// non-alcoholic, one drink per party, and the pure function is the same for the same draws.
import assert from 'node:assert/strict';
import test from 'node:test';
import { guestsContent, menuContent } from '../../src/content/index.ts';
import { DEFAULT_DRINK_CHANCE, DRINK_DRAWS, drinkWant, NO_DRINK } from '../../src/sim/drinks.ts';
import { gameMenu } from '../../src/sim/menu.ts';
import { createRng } from '../../src/sim/rng.ts';
import type { Channel, DrinksInputs } from '../../src/sim/types.ts';

const menu = gameMenu(menuContent);
const on: DrinksInputs = { enabled: true, addOnScale: 1, forgotIdShare: 0.12 };
const byId = new Map(menu.map((m) => [m.id, m]));
const arch = guestsContent.archetypes[0];

test('A39: over 500 guests per channel, alcohol only ever reaches dine-in guests', () => {
  const rng = createRng(2026);
  const seen: Record<Channel, { drinks: number; alcohol: number }> = { drive_thru: { drinks: 0, alcohol: 0 }, walk_up: { drinks: 0, alcohol: 0 }, dine_in: { drinks: 0, alcohol: 0 } };
  for (const channel of ['drive_thru', 'walk_up', 'dine_in'] as Channel[]) {
    for (let i = 0; i < 500; i++) {
      const draws = Array.from({ length: DRINK_DRAWS }, () => rng.next());
      const w = drinkWant(draws, arch, channel, false, menu, on);
      if (w.drinkId) {
        seen[channel].drinks += 1;
        if (byId.get(w.drinkId)!.alcohol) seen[channel].alcohol += 1;
      }
    }
  }
  assert.equal(seen.drive_thru.alcohol, 0);
  assert.equal(seen.walk_up.alcohol, 0);
  assert.ok(seen.dine_in.alcohol > 0, 'dine-in guests do order beer and wine');
  for (const c of Object.values(seen)) assert.ok(c.drinks > 100, 'about 45 % add a drink');
});

test('no drink when disabled, when the main dish is a drink, or when the draw is above the chance', () => {
  assert.deepEqual(drinkWant([0, 0, 0, 0.9], arch, 'dine_in', false, menu, { ...on, enabled: false }), NO_DRINK);
  assert.deepEqual(drinkWant([0, 0, 0, 0.9], arch, 'dine_in', true, menu, on), NO_DRINK);
  assert.deepEqual(drinkWant([DEFAULT_DRINK_CHANCE + 0.01, 0, 0, 0.9], { drinkChance: undefined, drinkMix: undefined }, 'dine_in', false, menu, on), NO_DRINK);
  assert.notDeepEqual(drinkWant([DEFAULT_DRINK_CHANCE - 0.01, 0, 0, 0.9], { drinkChance: undefined, drinkMix: undefined }, 'dine_in', false, menu, on), NO_DRINK);
  // addOnScale 0 turns every add-on off, 2 doubles the chance
  assert.deepEqual(drinkWant([0, 0, 0, 0.9], arch, 'dine_in', false, menu, { ...on, addOnScale: 0 }), NO_DRINK);
  assert.notDeepEqual(drinkWant([0.7, 0, 0, 0.9], { drinkChance: undefined, drinkMix: undefined }, 'dine_in', false, menu, { ...on, addOnScale: 2 }), NO_DRINK);
});

test('a guest who forgot their ID carries a non-alcoholic fallback; the others carry none', () => {
  const beerOnly = { drinkChance: 1, drinkMix: { coffee: 0, tea_juice: 0, beer_wine: 1 } };
  const forgot = drinkWant([0, 0, 0, 0.05], beerOnly, 'dine_in', false, menu, on);
  assert.ok(byId.get(forgot.drinkId!)!.alcohol);
  assert.ok(forgot.alcoholFallback && !byId.get(forgot.alcoholFallback)!.alcohol);
  const fine = drinkWant([0, 0, 0, 0.5], beerOnly, 'dine_in', false, menu, on);
  assert.equal(fine.alcoholFallback, null);
  // a take-away guest never gets beer even when the mix is beer only (weights collapse to nothing)
  assert.deepEqual(drinkWant([0, 0, 0, 0.05], beerOnly, 'walk_up', false, menu, on), NO_DRINK);
});

test('same draws, same drink; the class and the item follow the weights', () => {
  const draws = [0.1, 0.3, 0.6, 0.9];
  assert.deepEqual(drinkWant(draws, arch, 'dine_in', false, menu, on), drinkWant(draws, arch, 'dine_in', false, menu, on));
  const coffee = drinkWant([0, 0.0, 0.0, 0.9], { drinkChance: 1, drinkMix: { coffee: 1, tea_juice: 0, beer_wine: 0 } }, 'drive_thru', false, menu, on);
  assert.equal(byId.get(coffee.drinkId!)!.class, 'coffee');
});

test('generic beer names: the two beers are "Bia lon" and "Bia tươi" with no brand', () => {
  const beers = menu.filter((m) => m.class === 'beer_wine');
  assert.deepEqual(beers.map((b) => b.id).sort(), ['g-bia-lon', 'g-bia-tuoi', 'g-ruou-mo', 'g-vang-do']);
  assert.equal(byId.get('g-bia-lon')!.nameEn, 'Beer (can)');
  assert.equal(byId.get('g-bia-tuoi')!.nameEn, 'Draft beer (glass)');
});
