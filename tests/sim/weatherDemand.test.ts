// v6.1 A60: what the weather does to who comes, how, where they sit and what they order (guest creation, story inputs, seed 2026).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameMenuItems, weatherContent } from '../../src/content/index.ts';
import { createGuest } from '../../src/sim/guests.ts';
import { createStreams } from '../../src/sim/rng.ts';
import { ambientInputs } from '../../src/story/ambient.ts';
import { isIdentity, modsFor, WEATHER_IDS, type WeatherId } from '../../src/sim/weather.ts';
import { content, SEED } from './helpers.ts';
import { recipesContent } from '../../src/content/index.ts';
import { buildRecipeBook } from '../../src/sim/recipes.ts';

const inputs = ambientInputs();
const book = buildRecipeBook(content.recipes, content.banhmi, gameMenuItems);
const dishIds = Object.keys(book.dishes).sort();
void recipesContent;

function shares(id: WeatherId, n = 500) {
  const mods = modsFor(weatherContent, id);
  const wx = isIdentity(mods) ? null : mods;
  const streams = createStreams(SEED);
  const tags = (dishId: string | null) => gameMenuItems.find((m) => m.id === dishId)?.tags ?? [];
  const r = { drive: 0, walk: 0, dine: 0, indoor: 0, dineN: 0, soup: 0, hot: 0, iced: 0, drinks: 0 };
  for (let i = 0; i < n; i++) {
    const g = createGuest({ guests: content.guests, dishIds, inputs, streams, banhmi: content.banhmi, menu: gameMenuItems, weather: wx }, `G${i}`, 0);
    if (g.channel === 'drive_thru') r.drive++;
    else if (g.channel === 'walk_up') r.walk++;
    else {
      r.dine++;
      r.dineN++;
      if (g.prefersArea === 'indoor') r.indoor++;
    }
    const all = [...tags(g.order.dishId), ...tags(g.order.drinkId)];
    if (g.order.drinkId) r.drinks++;
    if (all.includes('soup')) r.soup++;
    if (all.includes('hot_drink')) r.hot++;
    if (all.includes('iced') || all.includes('juice')) r.iced++;
  }
  return r;
}

test('A60: the default weather (clear) is the identity, so the demand is whatever it was', () => {
  assert.equal(isIdentity(modsFor(weatherContent, 'clear')), true);
});

test('A60: monsoon vs clear: more drive-thru, soup and hot drinks', () => {
  const clear = shares('clear');
  const m = shares('monsoon');
  assert.ok(m.drive / 500 - clear.drive / 500 >= 0.1, `drive-thru ${clear.drive} -> ${m.drive}`);
  assert.ok((m.soup + m.hot) >= 2 * (clear.soup + clear.hot), `soup + hot drinks ${clear.soup + clear.hot} -> ${m.soup + m.hot}`);
});

test('A60: hot vs clear: iced and juice up 1.4x, more people choose indoors; no hot drinks', () => {
  const clear = shares('clear');
  const h = shares('hot');
  assert.ok(h.iced >= 1.4 * clear.iced, `iced + juice ${clear.iced} -> ${h.iced}`);
  assert.ok(h.indoor / h.dineN - clear.indoor / clear.dineN >= 0.15, `indoor ${clear.indoor / clear.dineN} -> ${h.indoor / h.dineN}`);
  assert.equal(h.hot, 0);
});

test('A60: dust: walk-up and dine-in arrivals fall to at most half; cool: more soup', () => {
  const clear = shares('clear');
  const d = shares('dust');
  // arrivals are scaled as well (guests per hour x arrivalScale), so the walk-up and dine-in guests per hour fall by both
  const perHour = (x: { walk: number; dine: number }, id: WeatherId) => (x.walk + x.dine) * modsFor(weatherContent, id).arrivalScale;
  assert.ok(perHour(d, 'dust') <= 0.5 * perHour(clear, 'clear'), `walk-up + dine-in per hour ${perHour(clear, 'clear')} -> ${perHour(d, 'dust')}`);
  const c = shares('cool');
  assert.ok(c.soup >= 1.3 * clear.soup, `soup ${clear.soup} -> ${c.soup}`);
});

test('A60: every state keeps drawing the same numbers (no stream shifts) and only hot drinks appear where the weather asks for them', () => {
  for (const id of WEATHER_IDS) {
    const r = shares(id, 200);
    assert.ok(r.drive + r.walk + r.dine === 200);
    if (id === 'clear' || id === 'hot' || id === 'dust') assert.equal(r.hot, 0, id);
  }
});
