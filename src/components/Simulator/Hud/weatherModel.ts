// Weather in the HUD (v6.1 3.3, 3.4, 7): the live observation from the app's own WeatherState, the chip and panel texts, units and
// the plain-language lines of what the weather changes. Pure; the sim only ever sees a `set_weather` command.
import type { WeatherState } from '../../../types/index.ts';
import type { SnapshotWeather } from '../../../sim/types.ts';
import { fromObservation, MENU_TAGS, modsFor, SEASON_IDS, WEATHER_IDS, type SeasonId, type WeatherContent, type WeatherId, type WeatherObservation } from '../../../sim/weather.ts';

export { SEASON_IDS, WEATHER_IDS };
export type WeatherMode = 'clear' | 'live' | 'seasonal' | 'pick';
export type TempUnit = 'auto' | 'C' | 'F';
export type FlashMode = 'soft' | 'full' | 'off';
export type Lang = 'vi' | 'en';

/** lucide icon names of each state (the chip imports the icons itself). */
export const WEATHER_ICON: Record<WeatherId, 'Sun' | 'ThermometerSun' | 'Cloud' | 'CloudDrizzle' | 'CloudLightning' | 'Wind' | 'ThermometerSnowflake' | 'Snowflake'> = {
  clear: 'Sun',
  hot: 'ThermometerSun',
  cloudy: 'Cloud',
  light_rain: 'CloudDrizzle',
  monsoon: 'CloudLightning',
  dust: 'Wind',
  cool: 'ThermometerSnowflake',
  snow: 'Snowflake',
};

/** The observation the sim maps, or null when the app has no usable weather (v6.1 3.3). */
export function observationFrom(w: Pick<WeatherState, 'tempF' | 'humidity' | 'windMph' | 'weatherCode' | 'source' | 'weatherAvailable' | 'updatedAt' | 'phoenixLocalTime'>): WeatherObservation | null {
  if (w.source === 'unavailable' || !w.weatherAvailable || w.tempF === null || !Number.isFinite(w.tempF)) return null;
  const source = w.source === 'cached' ? 'cached' : 'live';
  return {
    code: Number.isFinite(w.weatherCode) ? w.weatherCode : 0,
    tempF: Math.round(w.tempF),
    windMph: Math.round(w.windMph ?? 0),
    humidity: Math.round(w.humidity ?? 50),
    source,
    observedAt: w.phoenixLocalTime,
  };
}

/** What would be sent now: the mapped state, intensity (to 0.05) and temperature (to 1 F). Equal keys are not sent twice. */
export function liveKey(obs: WeatherObservation, prev: WeatherId, content: WeatherContent): string {
  const m = fromObservation(obs, prev, content.live);
  return `${m.id}|${Math.round(m.intensity / 0.05) * 5}|${Math.round(obs.tempF)}|${obs.source}`;
}

export const LIVE_REFRESH_MS = 15 * 60 * 1000;

export function fToC(f: number): number {
  return Math.round(((f - 32) * 5) / 9);
}

/** "41 °C" or "106 °F": Vietnamese shows Celsius, English Fahrenheit, unless the player chose. */
export function tempText(tempF: number, unit: TempUnit, lang: Lang): string {
  const c = unit === 'C' || (unit === 'auto' && lang === 'vi');
  return c ? `${fToC(tempF)} °C` : `${Math.round(tempF)} °F`;
}
/** The tooltip shows both. */
export const tempBoth = (tempF: number): string => `${Math.round(tempF)} °F · ${fToC(tempF)} °C`;

export type SourceBadge = 'live' | 'saved' | 'fallback' | 'pick' | 'season' | 'clear';

/** Which badge the chip shows: live data, saved data, nothing, or the player's own choice. */
export function badgeFor(mode: WeatherMode, w: Pick<WeatherState, 'source' | 'weatherAvailable'> | null): SourceBadge {
  if (mode === 'pick') return 'pick';
  if (mode === 'seasonal') return 'season';
  if (mode === 'clear') return 'clear';
  if (!w || w.source === 'unavailable' || !w.weatherAvailable) return 'fallback';
  return w.source === 'cached' ? 'saved' : 'live';
}

export interface WeatherText {
  title: string;
  chipLabel: string;
  mode: string;
  modes: Record<WeatherMode, string>;
  seasonLabel: string;
  seasons: Record<SeasonId, string>;
  pickLook: string;
  today: string;
  upcoming: string;
  flashes: string;
  flashModes: Record<FlashMode, string>;
  flashesForcedOff: string;
  preview: string;
  retry: string;
  attribution: string;
  close: string;
  badge: Record<SourceBadge, string>;
  fallback: string;
  night: string;
  states: Record<WeatherId, string>;
  none: string;
  units: string;
  unitModes: Record<TempUnit, string>;
  log: {
    changed: string;
    patioClosed: string;
    patioOpened: string;
    restockStarted: string;
    restockDone: string;
    live: string;
    unavailable: string;
    thunder: string;
  };
  effects: {
    iced: string;
    soup: string;
    hotDrink: string;
    patioClosed: string;
    fewerWalkers: string;
    moreDriveThru: string;
    fewerGuests: string;
    restock: string;
    nothing: string;
  };
}

const VI: WeatherText = {
  title: 'Thời tiết',
  chipLabel: 'Thời tiết',
  mode: 'Chế độ',
  modes: { clear: 'Trời quang', live: 'Thời tiết thật ở Phoenix', seasonal: 'Một ngày theo mùa', pick: 'Chọn hiệu ứng' },
  seasonLabel: 'Mùa',
  seasons: { summer_monsoon: 'Mùa mưa hè', summer_dry: 'Hè khô', winter: 'Đông', spring: 'Xuân' },
  pickLook: 'Chọn hiệu ứng',
  today: 'Hôm nay ảnh hưởng gì',
  upcoming: 'Sắp tới',
  flashes: 'Chớp sáng',
  flashModes: { soft: 'Nhẹ', full: 'Đầy đủ', off: 'Tắt' },
  flashesForcedOff: 'Tắt vì giảm chuyển động',
  preview: 'Xem ban đêm',
  retry: 'Thử lại',
  attribution: 'Dữ liệu thời tiết: Open-Meteo',
  close: 'Đóng',
  badge: { live: 'Thật', saved: 'Đã lưu', fallback: 'Không có thời tiết thật', pick: 'Chọn', season: 'Theo mùa', clear: 'Quang' },
  fallback: 'Không lấy được thời tiết thật ở đây — chọn hiệu ứng bên dưới.',
  night: 'đêm',
  states: { clear: 'Trời quang', hot: 'Nắng gắt', cloudy: 'Nhiều mây', light_rain: 'Mưa nhẹ', monsoon: 'Giông mùa mưa', dust: 'Bão bụi', cool: 'Se lạnh', snow: 'Tuyết rơi' },
  none: 'Chưa có thay đổi nào.',
  units: 'Đơn vị nhiệt độ',
  unitModes: { auto: 'Tự động', C: '°C', F: '°F' },
  log: {
    changed: 'Trời chuyển {to}.',
    patioClosed: 'Hiên ngoài tạm đóng, khách vào trong quán.',
    patioOpened: 'Hiên ngoài mở lại.',
    restockStarted: '{who} đi bổ sung đá và nước.',
    restockDone: 'Tủ nước đã đầy lại.',
    live: 'Đã cập nhật thời tiết Phoenix: {temp}, {to}.',
    unavailable: 'Không lấy được thời tiết thật, giữ Trời quang.',
    thunder: 'Có sấm chớp.',
  },
  effects: {
    iced: 'Khách thích đồ uống đá và nước ép',
    soup: 'Khách gọi phở, bún bò và đồ nóng nhiều hơn',
    hotDrink: 'Có thêm cà phê và trà nóng',
    patioClosed: 'Hiên ngoài tạm đóng',
    fewerWalkers: 'Ít khách đi bộ',
    moreDriveThru: 'Nhiều xe vào làn hơn',
    fewerGuests: 'Quán vắng hơn bình thường',
    restock: 'Phải bổ sung đá và nước',
    nothing: 'Không có gì thay đổi',
  },
};

const EN: WeatherText = {
  title: 'Weather',
  chipLabel: 'Weather',
  mode: 'Mode',
  modes: { clear: 'Clear', live: 'Live Phoenix weather', seasonal: 'A day of the season', pick: 'Pick a look' },
  seasonLabel: 'Season',
  seasons: { summer_monsoon: 'Monsoon summer', summer_dry: 'Dry summer', winter: 'Winter', spring: 'Spring' },
  pickLook: 'Pick a look',
  today: 'What it changes today',
  upcoming: 'Coming up',
  flashes: 'Lightning flashes',
  flashModes: { soft: 'Soft', full: 'Full', off: 'Off' },
  flashesForcedOff: 'Off because of reduced motion',
  preview: 'Preview at night',
  retry: 'Retry',
  attribution: 'Weather data: Open-Meteo',
  close: 'Close',
  badge: { live: 'Live', saved: 'Saved', fallback: 'No live weather', pick: 'Picked', season: 'Season', clear: 'Clear' },
  fallback: "Couldn't get live weather here — pick a look below.",
  night: 'night',
  states: { clear: 'Clear', hot: 'Scorching', cloudy: 'Cloudy', light_rain: 'Light rain', monsoon: 'Monsoon storm', dust: 'Dust storm', cool: 'Cool morning', snow: 'Snow' },
  none: 'Nothing is changing.',
  units: 'Temperature unit',
  unitModes: { auto: 'Auto', C: '°C', F: '°F' },
  log: {
    changed: 'The weather turns {to}.',
    patioClosed: 'The patio closes for now, guests come inside.',
    patioOpened: 'The patio is open again.',
    restockStarted: '{who} goes to restock ice and drinks.',
    restockDone: 'The drinks cooler is full again.',
    live: 'Phoenix weather updated: {temp}, {to}.',
    unavailable: 'No live weather available, staying with Clear.',
    thunder: 'Thunder and lightning.',
  },
  effects: {
    iced: 'Guests want iced drinks and juice',
    soup: 'More phở, bún bò and hot drinks are ordered',
    hotDrink: 'Hot coffee and tea are on the table',
    patioClosed: 'The patio is closed for now',
    fewerWalkers: 'Fewer people on foot',
    moreDriveThru: 'More cars in the lane',
    fewerGuests: 'Quieter than usual',
    restock: 'The drinks cooler needs restocking',
    nothing: 'Nothing changes',
  },
};

export const weatherText = (lang: Lang): WeatherText => (lang === 'en' ? EN : VI);

export function stateName(id: WeatherId, lang: Lang): string {
  return weatherText(lang).states[id];
}

/** The chip's plain text: "106 °F · Scorching · Live" (a ramp shows the destination). */
export function chipText(w: SnapshotWeather, badge: SourceBadge, unit: TempUnit, lang: Lang): string {
  const t = weatherText(lang);
  return `${tempText(w.tempF, unit, lang)} · ${stateName(w.id, lang)} · ${t.badge[badge]}`;
}

/** The aria-label of the chip button. */
export function chipAria(w: SnapshotWeather, badge: SourceBadge, unit: TempUnit, lang: Lang): string {
  const t = weatherText(lang);
  const temp = unit === 'F' || (unit === 'auto' && lang === 'en') ? `${Math.round(w.tempF)} ${lang === 'vi' ? 'độ F' : 'degrees Fahrenheit'}` : `${fToC(w.tempF)} ${lang === 'vi' ? 'độ C' : 'degrees Celsius'}`;
  return `${t.chipLabel}: ${stateName(w.id, lang)}, ${temp}, ${t.badge[badge]}`;
}

/** Two to four plain lines about what the current weather changes (from the sim's modifiers and the snapshot). */
export function effectLines(w: SnapshotWeather, content: WeatherContent, lang: Lang): string[] {
  const t = weatherText(lang).effects;
  const m = modsFor(content, w.id);
  const out: string[] = [];
  const tag = (k: (typeof MENU_TAGS)[number]) => m.tagScale[k] ?? 1;
  if (tag('iced') > 1.2 || tag('juice') > 1.2) out.push(t.iced);
  if (tag('soup') > 1.2) out.push(t.soup);
  if ((m.weightBy.hot_drink ?? 0) > 0.5) out.push(t.hotDrink);
  if (!w.patioOpen) out.push(t.patioClosed);
  if (m.channelScale.walk_up < 0.8) out.push(t.fewerWalkers);
  if (m.channelScale.drive_thru > 1.2) out.push(t.moreDriveThru);
  if (m.arrivalScale < 0.8) out.push(t.fewerGuests);
  if (m.restockEvery > 0) out.push(t.restock);
  return out.length === 0 ? [t.nothing] : out.slice(0, 4);
}

/** "15:40 · Bão bụi" for the next scheduled change, or null. */
export function upcomingText(w: SnapshotWeather, nowSec: number, localTime: string, lang: Lang): string | null {
  if (!w.next) return null;
  const [h, m] = localTime.split(':').map(Number);
  const total = h * 60 + m + Math.round((w.next.atSec - nowSec) / 60);
  const hh = Math.floor((((total % 1440) + 1440) % 1440) / 60);
  const mm = ((total % 60) + 60) % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · ${stateName(w.next.id, lang)}`;
}
