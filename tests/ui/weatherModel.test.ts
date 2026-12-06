import assert from 'node:assert/strict';
import { test } from 'node:test';
import { weatherContent } from '../../src/content/index.ts';
import { badgeFor, chipAria, chipText, effectLines, fToC, liveKey, observationFrom, tempText, upcomingText, WEATHER_ICON, weatherText } from '../../src/components/Simulator/Hud/weatherModel.ts';
import { WEATHER_IDS } from '../../src/sim/weather.ts';
import type { SnapshotWeather } from '../../src/sim/types.ts';

const snap = (patch: Partial<SnapshotWeather> = {}): SnapshotWeather => ({ id: 'hot', from: null, t: 1, intensity: 0.8, tempF: 106, target: { intensity: 0.8, tempF: 106 }, cause: 'live', wetness: 0, patioOpen: true, next: null, restockOpen: false, ...patch });
const state = (patch = {}) => ({ tempF: 106 as number | null, humidity: 12, windMph: 7, weatherCode: 0, source: 'live_open_meteo' as const, weatherAvailable: true, updatedAt: '', phoenixLocalTime: '2:05 PM MST', ...patch });

test('observationFrom: live and cached map, unavailable and missing temperature give nothing', () => {
  assert.deepEqual(observationFrom(state()), { code: 0, tempF: 106, windMph: 7, humidity: 12, source: 'live', observedAt: '2:05 PM MST' });
  assert.equal(observationFrom(state({ source: 'cached' }))?.source, 'cached');
  assert.equal(observationFrom(state({ source: 'unavailable' })), null);
  assert.equal(observationFrom(state({ weatherAvailable: false })), null);
  assert.equal(observationFrom(state({ tempF: null })), null);
});

test('liveKey: identical observations make identical keys; a degree or a new state changes it', () => {
  const a = observationFrom(state())!;
  const k = liveKey(a, 'clear', weatherContent);
  assert.equal(liveKey({ ...a, windMph: 9, observedAt: 'later' }, 'clear', weatherContent), k);
  assert.notEqual(liveKey({ ...a, tempF: 107 }, 'clear', weatherContent), k);
  assert.notEqual(liveKey({ ...a, code: 95 }, 'clear', weatherContent), k);
  assert.notEqual(liveKey({ ...a, source: 'cached' }, 'clear', weatherContent), k);
});

test('units: Vietnamese shows Celsius, English Fahrenheit, a choice wins', () => {
  assert.equal(fToC(106), 41);
  assert.equal(tempText(106, 'auto', 'vi'), '41 °C');
  assert.equal(tempText(106, 'auto', 'en'), '106 °F');
  assert.equal(tempText(106, 'F', 'vi'), '106 °F');
  assert.equal(tempText(106, 'C', 'en'), '41 °C');
});

test('chip: text, aria-label and badge, with the diacritics', () => {
  assert.equal(chipText(snap(), 'live', 'auto', 'vi'), '41 °C · Nắng gắt · Thật');
  assert.equal(chipText(snap(), 'live', 'auto', 'en'), '106 °F · Scorching · Live');
  assert.equal(chipAria(snap(), 'live', 'auto', 'vi'), 'Thời tiết: Nắng gắt, 41 độ C, Thật');
  assert.equal(badgeFor('live', { source: 'live_open_meteo', weatherAvailable: true }), 'live');
  assert.equal(badgeFor('live', { source: 'cached', weatherAvailable: true }), 'saved');
  assert.equal(badgeFor('live', { source: 'unavailable', weatherAvailable: false }), 'fallback');
  assert.equal(badgeFor('live', null), 'fallback');
  assert.equal(badgeFor('pick', null), 'pick');
  assert.equal(weatherText('vi').fallback, 'Không lấy được thời tiết thật ở đây — chọn hiệu ứng bên dưới.');
  assert.match(weatherText('vi').states.monsoon, /Giông mùa mưa/);
});

test('every state has an icon and a name in both languages; the effect lines are plain and between one and four', () => {
  for (const id of WEATHER_IDS) {
    assert.ok(WEATHER_ICON[id]);
    for (const lang of ['vi', 'en'] as const) {
      assert.ok(weatherText(lang).states[id].length > 2);
      const lines = effectLines(snap({ id, patioOpen: id !== 'monsoon' }), weatherContent, lang);
      assert.ok(lines.length >= 1 && lines.length <= 4, `${id} ${lines.length}`);
    }
  }
  assert.deepEqual(effectLines(snap({ id: 'clear' }), weatherContent, 'en'), ['Nothing changes']);
  assert.ok(effectLines(snap({ id: 'monsoon', patioOpen: false }), weatherContent, 'vi').includes('Hiên ngoài tạm đóng'));
});

test('upcomingText: the clock time of the next change', () => {
  assert.equal(upcomingText(snap({ next: { atSec: 1800, id: 'dust' } }), 0, '15:10', 'vi'), '15:40 · Bão bụi');
  assert.equal(upcomingText(snap(), 0, '15:10', 'vi'), null);
});

test('rehearsal form: clear is the default and leaves the weather input untouched; a state starts at its own look', async () => {
  const { defaultForm, formToInputs, sanitizeForm } = await import('../../src/rehearsal/form.ts');
  const { DEFAULT_SIM_INPUTS } = await import('../../src/sim/scenario.ts');
  assert.deepEqual(formToInputs(defaultForm()).weather, DEFAULT_SIM_INPUTS.weather);
  const f = { ...defaultForm(), weather: 'monsoon' as const };
  assert.equal(formToInputs(f).weather.start.id, 'monsoon');
  assert.ok(formToInputs(f).weather.start.intensity > 0);
  assert.equal(sanitizeForm({ ...f, weather: 'fog' as never }).weather, 'clear');
});
