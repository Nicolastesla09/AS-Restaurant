import { SHOP_CONFIG } from '../config/shopConfig.ts';
import type {
  DailyForecastDay,
  PhoenixDaylight,
  WeatherRegime,
  WeatherScenarioId,
  WeatherState,
} from '../types/index.ts';

const OPEN_METEO_URL = `https://api.open-meteo.com/v1/forecast?latitude=${SHOP_CONFIG.coordinates.lat}&longitude=${SHOP_CONFIG.coordinates.lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America%2FPhoenix`;

const WEATHER_CACHE_KEY = 'as_live_weather_cache_v2';

export interface SimpleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

interface CachedWeatherPayload {
  savedAtPhoenix: string;
  tempF: number;
  humidity: number;
  windMph: number;
  weatherCode: number;
  conditionLabel: string;
  forecast: DailyForecastDay[];
}

export function fToC(f: number): number {
  return Math.round(((f - 32) * 5) / 9);
}

export function getPhoenixClock(now = new Date()): {
  phoenixLocalTime: string;
  phoenixHour: number;
  phoenixDaylight: PhoenixDaylight;
} {
  const timeFmt = new Intl.DateTimeFormat('en-US', {
    timeZone: SHOP_CONFIG.timezone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  const hourFmt = new Intl.DateTimeFormat('en-US', {
    timeZone: SHOP_CONFIG.timezone,
    hour: 'numeric',
    hour12: false,
  });

  const phoenixLocalTime = `${timeFmt.format(now)} MST`;
  const parsedHour = Number(hourFmt.format(now));
  const phoenixHour = Number.isFinite(parsedHour) ? parsedHour % 24 : 12;

  let phoenixDaylight: PhoenixDaylight = 'day';
  if (phoenixHour >= 5 && phoenixHour < 7) {
    phoenixDaylight = 'dawn';
  } else if (phoenixHour >= 7 && phoenixHour < 17) {
    phoenixDaylight = 'day';
  } else if (phoenixHour >= 17 && phoenixHour < 20) {
    phoenixDaylight = 'sunset';
  } else {
    phoenixDaylight = 'night';
  }

  return { phoenixLocalTime, phoenixHour, phoenixDaylight };
}

export function describeWmoCode(code: number): string {
  if (code === 0) return 'Clear Sonoran Sky';
  if (code <= 3) return 'Warm Desert Sun & Clouds';
  if (code === 45 || code === 48) return 'Desert Haze';
  if (code >= 51 && code <= 67) return 'Desert Rain Showers';
  if (code >= 80 && code <= 82) return 'Passing Monsoon Rain';
  if (code >= 95) return 'Phoenix Monsoon Storm';
  return 'Sunny Phoenix Sky';
}

export function deriveRegime(
  tempF: number,
  windMph: number,
  weatherCode: number
): WeatherRegime {
  if (weatherCode >= 51 || windMph >= 18) {
    return 'MONSOON';
  }
  if (tempF >= 98) {
    return 'HOT_DESERT';
  }
  if (tempF <= 68) {
    return 'COOL_EVENING';
  }
  return 'SUNSET_GOLDEN';
}

function getDefaultStorage(): SimpleStorage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function readCachedWeather(storage: SimpleStorage | null = getDefaultStorage()): WeatherState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedWeatherPayload;
    if (typeof parsed.tempF !== 'number') return null;
    const clock = getPhoenixClock();
    return {
      scenarioId: 'live',
      regime: deriveRegime(parsed.tempF, parsed.windMph, parsed.weatherCode),
      tempF: parsed.tempF,
      tempC: fToC(parsed.tempF),
      humidity: parsed.humidity,
      windMph: parsed.windMph,
      weatherCode: parsed.weatherCode,
      conditionLabel: parsed.conditionLabel,
      source: 'cached',
      weatherAvailable: true,
      cachedAt: parsed.savedAtPhoenix,
      updatedAt: `Saved ${parsed.savedAtPhoenix}`,
      phoenixLocalTime: clock.phoenixLocalTime,
      phoenixHour: clock.phoenixHour,
      phoenixDaylight: clock.phoenixDaylight,
      attribution: SHOP_CONFIG.weatherAttribution.noncommercial,
      forecast: Array.isArray(parsed.forecast) ? parsed.forecast : [],
    };
  } catch {
    return null;
  }
}

export function buildUnavailableWeatherState(): WeatherState {
  const clock = getPhoenixClock();
  return {
    scenarioId: 'live',
    regime: 'SUNSET_GOLDEN',
    tempF: null,
    tempC: null,
    humidity: null,
    windMph: null,
    weatherCode: -1,
    conditionLabel: 'Weather service unavailable',
    source: 'unavailable',
    weatherAvailable: false,
    updatedAt: 'Unavailable',
    phoenixLocalTime: clock.phoenixLocalTime,
    phoenixHour: clock.phoenixHour,
    phoenixDaylight: clock.phoenixDaylight,
    attribution: SHOP_CONFIG.weatherAttribution.noncommercial,
    forecast: [],
  };
}

function formatDayLabel(isoDate: string, idx: number): string {
  if (idx === 0) return 'Today';
  if (idx === 1) return 'Tomorrow';
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

export async function fetchPhoenixLiveWeather(options?: {
  simulateDisconnected?: boolean;
  storage?: SimpleStorage | null;
}): Promise<WeatherState> {
  const storage = options?.storage === undefined ? getDefaultStorage() : options.storage;
  const clock = getPhoenixClock();

  if (options?.simulateDisconnected) {
    return readCachedWeather(storage) ?? buildUnavailableWeatherState();
  }

  try {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 6500);
    const res = await fetch(OPEN_METEO_URL, { signal: controller.signal });
    globalThis.clearTimeout(timer);

    if (!res.ok) {
      return readCachedWeather(storage) ?? buildUnavailableWeatherState();
    }

    const data = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        wind_speed_10m?: number;
        weather_code?: number;
      };
      daily?: {
        time?: string[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
        weather_code?: number[];
      };
    };
    const cur = data?.current;
    const daily = data?.daily;
    if (!cur || typeof cur.temperature_2m !== 'number') {
      return readCachedWeather(storage) ?? buildUnavailableWeatherState();
    }

    const tempF = Math.round(cur.temperature_2m);
    const humidity = Math.round(cur.relative_humidity_2m ?? 18);
    const windMph = Math.round(cur.wind_speed_10m ?? 6);
    const weatherCode = Number(cur.weather_code ?? 0);
    const conditionLabel = describeWmoCode(weatherCode);

    const forecast: DailyForecastDay[] = [];
    const dates: string[] = Array.isArray(daily?.time) ? daily.time : [];
    for (let i = 0; i < Math.min(3, dates.length); i++) {
      forecast.push({
        date: dates[i],
        dayLabel: formatDayLabel(dates[i], i),
        tempMaxF: Math.round(daily?.temperature_2m_max?.[i] ?? tempF + 4),
        tempMinF: Math.round(daily?.temperature_2m_min?.[i] ?? tempF - 18),
        precipProb: Math.round(daily?.precipitation_probability_max?.[i] ?? 0),
        weatherCode: Number(daily?.weather_code?.[i] ?? weatherCode),
      });
    }

    const payload: CachedWeatherPayload = {
      savedAtPhoenix: clock.phoenixLocalTime,
      tempF,
      humidity,
      windMph,
      weatherCode,
      conditionLabel,
      forecast,
    };

    try {
      storage?.setItem(WEATHER_CACHE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }

    return {
      scenarioId: 'live',
      regime: deriveRegime(tempF, windMph, weatherCode),
      tempF,
      tempC: fToC(tempF),
      humidity,
      windMph,
      weatherCode,
      conditionLabel,
      source: 'live_open_meteo',
      weatherAvailable: true,
      cachedAt: clock.phoenixLocalTime,
      updatedAt: clock.phoenixLocalTime,
      phoenixLocalTime: clock.phoenixLocalTime,
      phoenixHour: clock.phoenixHour,
      phoenixDaylight: clock.phoenixDaylight,
      attribution: SHOP_CONFIG.weatherAttribution.noncommercial,
      forecast,
    };
  } catch {
    return readCachedWeather(storage) ?? buildUnavailableWeatherState();
  }
}

export function applyWeatherScenario(
  scenarioId: WeatherScenarioId,
  liveWeather: WeatherState
): WeatherState {
  const clock = getPhoenixClock();

  if (scenarioId === 'live') {
    return {
      ...liveWeather,
      scenarioId: 'live',
      phoenixLocalTime: clock.phoenixLocalTime,
      phoenixHour: clock.phoenixHour,
      phoenixDaylight: clock.phoenixDaylight,
    };
  }

  if (scenarioId === 'heatwave') {
    return {
      scenarioId: 'heatwave',
      regime: 'HOT_DESERT',
      tempF: 113,
      tempC: fToC(113),
      humidity: 9,
      windMph: 8,
      weatherCode: 0,
      conditionLabel: 'Simulated July Heatwave • Blazing Sun',
      source: 'simulated',
      weatherAvailable: true,
      updatedAt: 'Simulated scenario',
      phoenixLocalTime: clock.phoenixLocalTime,
      phoenixHour: clock.phoenixHour,
      phoenixDaylight: 'day',
      attribution: 'Simulated Phoenix weather scenario (does not affect baseline recipe totals)',
      forecast: [
        { date: 'Today', dayLabel: 'Today', tempMaxF: 113, tempMinF: 87, precipProb: 0, weatherCode: 0 },
        { date: 'Tomorrow', dayLabel: 'Tomorrow', tempMaxF: 115, tempMinF: 89, precipProb: 0, weatherCode: 0 },
        { date: 'Day +2', dayLabel: 'Day +2', tempMaxF: 111, tempMinF: 86, precipProb: 5, weatherCode: 1 },
      ],
    };
  }

  if (scenarioId === 'cool_evening') {
    return {
      scenarioId: 'cool_evening',
      regime: 'COOL_EVENING',
      tempF: 60,
      tempC: fToC(60),
      humidity: 28,
      windMph: 5,
      weatherCode: 1,
      conditionLabel: 'Simulated Jan Snowbird Evening • Crisp Breeze',
      source: 'simulated',
      weatherAvailable: true,
      updatedAt: 'Simulated scenario',
      phoenixLocalTime: clock.phoenixLocalTime,
      phoenixHour: clock.phoenixHour,
      phoenixDaylight: 'night',
      attribution: 'Simulated Phoenix weather scenario (does not affect baseline recipe totals)',
      forecast: [
        { date: 'Today', dayLabel: 'Today', tempMaxF: 66, tempMinF: 47, precipProb: 0, weatherCode: 1 },
        { date: 'Tomorrow', dayLabel: 'Tomorrow', tempMaxF: 68, tempMinF: 48, precipProb: 5, weatherCode: 0 },
        { date: 'Day +2', dayLabel: 'Day +2', tempMaxF: 64, tempMinF: 46, precipProb: 10, weatherCode: 2 },
      ],
    };
  }

  return {
    scenarioId: 'monsoon',
    regime: 'MONSOON',
    tempF: 94,
    tempC: fToC(94),
    humidity: 54,
    windMph: 22,
    weatherCode: 95,
    conditionLabel: 'Simulated Aug Monsoon Storm • Gusty Rain',
    source: 'simulated',
    weatherAvailable: true,
    updatedAt: 'Simulated scenario',
    phoenixLocalTime: clock.phoenixLocalTime,
    phoenixHour: clock.phoenixHour,
    phoenixDaylight: clock.phoenixDaylight,
    attribution: 'Simulated Phoenix weather scenario (does not affect baseline recipe totals)',
    forecast: [
      { date: 'Today', dayLabel: 'Today', tempMaxF: 96, tempMinF: 78, precipProb: 75, weatherCode: 95 },
      { date: 'Tomorrow', dayLabel: 'Tomorrow', tempMaxF: 98, tempMinF: 79, precipProb: 45, weatherCode: 80 },
      { date: 'Day +2', dayLabel: 'Day +2', tempMaxF: 101, tempMinF: 81, precipProb: 15, weatherCode: 2 },
    ],
  };
}
