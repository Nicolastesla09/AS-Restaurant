import { SHOP_CONFIG } from '../config/shopConfig';
import type {
  DailyForecastDay,
  WeatherRegime,
  WeatherScenarioId,
  WeatherState,
} from '../types';

const OPEN_METEO_URL = `https://api.open-meteo.com/v1/forecast?latitude=${SHOP_CONFIG.coordinates.lat}&longitude=${SHOP_CONFIG.coordinates.lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America%2FPhoenix`;

export function fToC(f: number): number {
  return Math.round(((f - 32) * 5) / 9);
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

function buildFallbackLiveWeather(): WeatherState {
  const tempF = 88;
  const humidity = 16;
  const windMph = 7;
  const weatherCode = 0;
  return {
    scenarioId: 'live',
    regime: deriveRegime(tempF, windMph, weatherCode),
    tempF,
    tempC: fToC(tempF),
    humidity,
    windMph,
    weatherCode,
    conditionLabel: 'Sonoran Golden Afternoon (Offline Snapshot)',
    isLive: false,
    isFallback: true,
    updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    forecast: [
      { date: 'Today', dayLabel: 'Today', tempMaxF: 91, tempMinF: 64, precipProb: 0, weatherCode: 0 },
      { date: 'Tomorrow', dayLabel: 'Tomorrow', tempMaxF: 94, tempMinF: 66, precipProb: 5, weatherCode: 1 },
      { date: 'Day 3', dayLabel: 'Day +2', tempMaxF: 89, tempMinF: 63, precipProb: 10, weatherCode: 2 },
    ],
  };
}

function formatDayLabel(isoDate: string, idx: number): string {
  if (idx === 0) return 'Today';
  if (idx === 1) return 'Tomorrow';
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

export async function fetchPhoenixLiveWeather(): Promise<WeatherState> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6500);
    const res = await fetch(OPEN_METEO_URL, { signal: controller.signal });
    window.clearTimeout(timer);

    if (!res.ok) {
      return buildFallbackLiveWeather();
    }

    const data = await res.json();
    const cur = data?.current;
    const daily = data?.daily;
    if (!cur || typeof cur.temperature_2m !== 'number') {
      return buildFallbackLiveWeather();
    }

    const tempF = Math.round(cur.temperature_2m);
    const humidity = Math.round(cur.relative_humidity_2m ?? 18);
    const windMph = Math.round(cur.wind_speed_10m ?? 6);
    const weatherCode = Number(cur.weather_code ?? 0);

    const forecast: DailyForecastDay[] = [];
    const dates: string[] = Array.isArray(daily?.time) ? daily.time : [];
    for (let i = 0; i < Math.min(3, dates.length); i++) {
      forecast.push({
        date: dates[i],
        dayLabel: formatDayLabel(dates[i], i),
        tempMaxF: Math.round(daily.temperature_2m_max?.[i] ?? tempF + 4),
        tempMinF: Math.round(daily.temperature_2m_min?.[i] ?? tempF - 18),
        precipProb: Math.round(daily.precipitation_probability_max?.[i] ?? 0),
        weatherCode: Number(daily.weather_code?.[i] ?? weatherCode),
      });
    }

    return {
      scenarioId: 'live',
      regime: deriveRegime(tempF, windMph, weatherCode),
      tempF,
      tempC: fToC(tempF),
      humidity,
      windMph,
      weatherCode,
      conditionLabel: describeWmoCode(weatherCode),
      isLive: true,
      isFallback: false,
      updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      forecast: forecast.length > 0 ? forecast : buildFallbackLiveWeather().forecast,
    };
  } catch {
    return buildFallbackLiveWeather();
  }
}

export function applyWeatherScenario(
  scenarioId: WeatherScenarioId,
  liveWeather: WeatherState
): WeatherState {
  if (scenarioId === 'live') {
    return { ...liveWeather, scenarioId: 'live' };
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
      conditionLabel: 'July Heatwave • Blazing Sun',
      isLive: false,
      isFallback: false,
      updatedAt: 'Sim Preset',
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
      conditionLabel: 'January Snowbird Evening • Crisp Breeze',
      isLive: false,
      isFallback: false,
      updatedAt: 'Sim Preset',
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
    conditionLabel: 'August Monsoon Storm • Gusty Rain',
    isLive: false,
    isFallback: false,
    updatedAt: 'Sim Preset',
    forecast: [
      { date: 'Today', dayLabel: 'Today', tempMaxF: 96, tempMinF: 78, precipProb: 75, weatherCode: 95 },
      { date: 'Tomorrow', dayLabel: 'Tomorrow', tempMaxF: 98, tempMinF: 79, precipProb: 45, weatherCode: 80 },
      { date: 'Day +2', dayLabel: 'Day +2', tempMaxF: 101, tempMinF: 81, precipProb: 15, weatherCode: 2 },
    ],
  };
}
