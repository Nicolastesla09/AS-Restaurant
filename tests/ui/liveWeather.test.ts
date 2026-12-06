// v7 fix: the live weather path end to end with a mocked fetch (the weather service contract is unchanged): a good answer becomes a live
// observation and a sim weather; every failure (network error, bad status, no data, a stored copy) says so plainly instead of staying silent.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { weatherContent } from '../../src/content/index.ts';
import { badgeFor, observationFrom, weatherText } from '../../src/components/Simulator/Hud/weatherModel.ts';
import { fetchPhoenixLiveWeather, type SimpleStorage } from '../../src/services/weatherService.ts';
import { fromObservation } from '../../src/sim/weather.ts';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});
const memory = (): SimpleStorage & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};
const payload = (current: Record<string, number>) => ({ current, daily: { time: ['2026-12-06', '2026-12-07', '2026-12-08'], temperature_2m_max: [75, 77, 70], temperature_2m_min: [50, 52, 49], precipitation_probability_max: [5, 10, 60], weather_code: [0, 1, 61] } });
const mock = (impl: (url: string) => Promise<Response>) => {
  const urls: string[] = [];
  globalThis.fetch = ((url: string) => {
    urls.push(String(url));
    return impl(String(url));
  }) as typeof fetch;
  return urls;
};

test('a good answer: the request goes to open-meteo for Phoenix, the state is live and available, and the sim maps it to a look', async () => {
  const store = memory();
  const urls = mock(async () => new Response(JSON.stringify(payload({ temperature_2m: 106.4, relative_humidity_2m: 12, wind_speed_10m: 7, weather_code: 0 })), { status: 200 }));
  const w = await fetchPhoenixLiveWeather({ storage: store });
  assert.equal(urls.length, 1);
  assert.match(urls[0], /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=33\.\d+&longitude=-112\.\d+/);
  assert.equal(w.source, 'live_open_meteo');
  assert.equal(w.weatherAvailable, true);
  assert.equal(w.tempF, 106);
  assert.equal(badgeFor('live', w), 'live');
  const obs = observationFrom(w)!;
  assert.equal(obs.source, 'live');
  assert.equal(fromObservation(obs, 'clear', weatherContent.live).id, 'hot');
  assert.ok(store.map.size === 1, 'the answer is kept for the next time');
});

test('a storm code and a snow code map to the matching states', async () => {
  mock(async () => new Response(JSON.stringify(payload({ temperature_2m: 88, relative_humidity_2m: 40, wind_speed_10m: 22, weather_code: 95 })), { status: 200 }));
  const storm = observationFrom(await fetchPhoenixLiveWeather({ storage: memory() }))!;
  assert.equal(fromObservation(storm, 'clear', weatherContent.live).id, 'monsoon');
  mock(async () => new Response(JSON.stringify(payload({ temperature_2m: 30, relative_humidity_2m: 80, wind_speed_10m: 3, weather_code: 73 })), { status: 200 }));
  const snow = observationFrom(await fetchPhoenixLiveWeather({ storage: memory() }))!;
  assert.equal(fromObservation(snow, 'clear', weatherContent.live).id, 'snow');
});

test('no answer: a network error, a bad status, an empty body all say "no live weather" and offer the pick list; a stored copy says saved', async () => {
  for (const impl of [
    async () => {
      throw new TypeError('Failed to fetch');
    },
    async () => new Response('nope', { status: 503 }),
    async () => new Response(JSON.stringify({}), { status: 200 }),
  ]) {
    mock(impl);
    const w = await fetchPhoenixLiveWeather({ storage: memory() });
    assert.equal(w.weatherAvailable, false);
    assert.equal(badgeFor('live', w), 'fallback');
    assert.equal(observationFrom(w), null, 'the sim gets no observation');
  }
  // the same failure with a stored copy from before: the copy is used and it is called saved, not live
  const store = memory();
  mock(async () => new Response(JSON.stringify(payload({ temperature_2m: 99, relative_humidity_2m: 20, wind_speed_10m: 5, weather_code: 0 })), { status: 200 }));
  await fetchPhoenixLiveWeather({ storage: store });
  mock(async () => {
    throw new TypeError('offline');
  });
  const saved = await fetchPhoenixLiveWeather({ storage: store });
  assert.equal(badgeFor('live', saved), 'saved');
  assert.equal(observationFrom(saved)!.source, 'cached');
  // the words the player reads
  assert.match(weatherText('vi').fallback, /Không lấy được thời tiết thật/);
  assert.match(weatherText('en').fallback, /Couldn't get live weather/);
});
