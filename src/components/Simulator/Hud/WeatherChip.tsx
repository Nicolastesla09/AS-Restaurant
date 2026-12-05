import React from 'react';
import { Moon, Cloud, CloudDrizzle, CloudLightning, Snowflake, Sun, ThermometerSnowflake, ThermometerSun, Wind } from 'lucide-react';
import type { SnapshotWeather } from '../../../sim/types.ts';
import { badgeFor, chipAria, chipText, tempBoth, WEATHER_ICON, type Lang, type SourceBadge, type TempUnit, type WeatherMode, tempText } from './weatherModel.ts';

const ICONS = { Sun, ThermometerSun, Cloud, CloudDrizzle, CloudLightning, Wind, ThermometerSnowflake, Snowflake } as const;

interface ChipProps {
  weather: SnapshotWeather | null;
  mode: WeatherMode;
  source: { source: 'live_open_meteo' | 'cached' | 'unavailable' | string; weatherAvailable: boolean } | null;
  unit: TempUnit;
  lang: Lang;
  /** phone: icon and temperature only, inside the clock chip. */
  compact?: boolean;
  /** The night preview is on: a moon is shown on the chip. */
  night?: boolean;
  onOpen: () => void;
}

/** The weather chip (v6.1 7.1): icon, temperature, state and where the data comes from; a button that opens the panel. */
export const WeatherChip: React.FC<ChipProps> = ({ weather, mode, source, unit, lang, compact, night, onOpen }) => {
  if (!weather) return null;
  const Icon = ICONS[WEATHER_ICON[weather.id]];
  const badge: SourceBadge = badgeFor(mode, source as never);
  const aria = chipAria(weather, badge, unit, lang);
  const title = `${tempBoth(weather.tempF)}`;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={aria}
      title={title}
      data-testid={compact ? 'phone-weather' : 'weather-chip'}
      data-weather={weather.id}
      data-badge={badge}
      className={`pointer-events-auto inline-flex items-center gap-1 rounded-full border border-[#5E463E]/25 bg-white/90 text-[#241916] font-semibold ${compact ? 'h-11 min-w-[44px] px-3 text-sm' : 'min-h-[36px] px-3 text-xs'}`}
    >
      <Icon className="w-4 h-4" aria-hidden="true" />
      {night && <Moon className="w-3.5 h-3.5" aria-hidden="true" data-testid="weather-moon" />}
      {compact ? <span aria-hidden="true">{tempText(weather.tempF, unit, lang)}</span> : <span aria-hidden="true">{chipText(weather, badge, unit, lang)}</span>}
    </button>
  );
};
