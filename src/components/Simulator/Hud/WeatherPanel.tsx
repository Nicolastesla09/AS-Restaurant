import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { SnapshotWeather } from '../../../sim/types.ts';
import { weatherContent } from '../../../content/index.ts';
import { SEASON_IDS, WEATHER_IDS } from '../../../sim/weather.ts';
import type { Prefs } from './prefs.ts';
import { badgeFor, effectLines, tempBoth, upcomingText, weatherText, type FlashMode, type Lang, type TempUnit, type WeatherMode } from './weatherModel.ts';

interface PanelProps {
  open: boolean;
  lang: Lang;
  prefs: Prefs;
  weather: SnapshotWeather | null;
  localTime: string | undefined;
  nowSec: number;
  source: { source: string; weatherAvailable: boolean } | null;
  reducedMotion: boolean;
  onPrefs: (next: Prefs) => void;
  onRetry: () => void;
  nightPreview: boolean;
  onNightPreview: (on: boolean) => void;
  onClose: () => void;
  /** Not full screen: the panel floats over the corner of the page so the scene stays in view while the player chooses. */
  floating?: boolean;
}

const FIELD = 'flex-1 min-h-[44px] rounded-xl border border-[#5E463E]/30 bg-white px-2 text-sm';
const MODES: WeatherMode[] = ['live', 'clear', 'seasonal', 'pick'];

/** The weather panel (v6.1 7.1): mode, the picked look or season, what today's weather changes, the next change, units, flashes and the attribution. */
export const WeatherPanel: React.FC<PanelProps> = ({ open, lang, prefs, weather, localTime, nowSec, source, reducedMotion, onPrefs, onRetry, nightPreview, onNightPreview, onClose, floating }) => {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  const t = weatherText(lang);
  const mode = prefs.weatherMode;
  const badge = badgeFor(mode, source as never);
  const lines = weather ? effectLines(weather, weatherContent, lang) : [t.none];
  const next = weather && localTime ? upcomingText(weather, nowSec, localTime, lang) : null;
  return (
    <section
      role="region"
      aria-labelledby="weather-title"
      data-testid="weather-panel"
      data-floating={floating ? 'true' : undefined}
      className={`rounded-2xl border-2 border-[#2B2440]/25 paper-surface p-4 text-[#241916] ${floating ? 'fixed z-40 right-3 bottom-3 w-[min(380px,calc(100vw-24px))] max-h-[min(72vh,600px)] overflow-auto shadow-2xl' : 'mx-4 mt-3'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 id="weather-title" className="font-display text-lg font-bold">
          {t.title}
        </h3>
        <button ref={closeRef} type="button" onClick={onClose} aria-label={t.close} className="min-h-[44px] min-w-[44px] rounded-xl border border-[#5E463E]/20 bg-white inline-flex items-center justify-center">
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-2 space-y-3">
        <label className="flex items-center gap-3 min-h-[44px] text-sm font-semibold">
          <span className="w-32">{t.mode}</span>
          <select data-testid="weather-mode" value={mode} onChange={(e) => onPrefs({ ...prefs, weatherMode: e.target.value as WeatherMode })} className={FIELD}>
            {MODES.map((m) => (
              <option key={m} value={m}>
                {t.modes[m]}
              </option>
            ))}
          </select>
        </label>
        {mode === 'pick' && (
          <label className="flex items-center gap-3 min-h-[44px] text-sm font-semibold">
            <span className="w-32">{t.pickLook}</span>
            <select data-testid="weather-pick" value={prefs.weatherPick} onChange={(e) => onPrefs({ ...prefs, weatherPick: e.target.value as Prefs['weatherPick'] })} className={FIELD}>
              {WEATHER_IDS.map((id) => (
                <option key={id} value={id}>
                  {t.states[id]}
                </option>
              ))}
            </select>
          </label>
        )}
        {mode === 'seasonal' && (
          <label className="flex items-center gap-3 min-h-[44px] text-sm font-semibold">
            <span className="w-32">{t.seasonLabel}</span>
            <select data-testid="weather-season" value={prefs.weatherSeason} onChange={(e) => onPrefs({ ...prefs, weatherSeason: e.target.value as Prefs['weatherSeason'] })} className={FIELD}>
              {SEASON_IDS.map((id) => (
                <option key={id} value={id}>
                  {t.seasons[id]}
                </option>
              ))}
            </select>
          </label>
        )}
        {mode === 'live' && badge === 'fallback' && (
          <div className="rounded-xl border border-[#5E463E]/25 bg-white p-3 text-sm" data-testid="weather-fallback" role="status">
            <p className="font-semibold">{t.fallback}</p>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t.pickLook}>
              {WEATHER_IDS.map((id) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`weather-quick-${id}`}
                  onClick={() => onPrefs({ ...prefs, weatherMode: 'pick', weatherPick: id })}
                  className="min-h-[44px] rounded-xl border border-[#5E463E]/30 bg-[#FFFDF9] px-3 font-semibold"
                >
                  {t.states[id]}
                </button>
              ))}
            </div>
            <button type="button" onClick={onRetry} className="mt-1 min-h-[44px] underline font-semibold">
              {t.retry}
            </button>
          </div>
        )}
        {weather && (
          <p className="text-sm font-semibold" data-testid="weather-now">
            {t.states[weather.id]} · {tempBoth(weather.tempF)}
          </p>
        )}
        <div>
          <h4 className="text-sm font-bold">{t.today}</h4>
          <ul className="mt-1 list-disc pl-5 text-sm" data-testid="weather-effects">
            {lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
        {next && (
          <p className="text-sm">
            <strong>{t.upcoming}:</strong> {next}
          </p>
        )}
        <label className="flex items-center gap-3 min-h-[44px] text-sm font-semibold">
          <span className="w-32">{t.units}</span>
          <select data-testid="weather-unit" value={prefs.tempUnit} onChange={(e) => onPrefs({ ...prefs, tempUnit: e.target.value as TempUnit })} className={FIELD}>
            {(['auto', 'C', 'F'] as const).map((u) => (
              <option key={u} value={u}>
                {t.unitModes[u]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-3 min-h-[44px] text-sm font-semibold">
          <span className="w-32">{t.flashes}</span>
          <select data-testid="weather-flashes" disabled={reducedMotion} value={reducedMotion ? 'off' : prefs.flashes} onChange={(e) => onPrefs({ ...prefs, flashes: e.target.value as FlashMode })} className={FIELD}>
            {(['soft', 'full', 'off'] as const).map((f) => (
              <option key={f} value={f}>
                {t.flashModes[f]}
              </option>
            ))}
          </select>
        </label>
        {reducedMotion && <p className="text-xs">{t.flashesForcedOff}</p>}
        <label className="flex items-center gap-3 min-h-[44px] text-sm font-semibold">
          <input type="checkbox" data-testid="weather-night" className="w-5 h-5" checked={nightPreview} onChange={(e) => onNightPreview(e.target.checked)} />
          {t.preview}
        </label>
        <p className="text-xs text-[#5E463E]">{t.attribution}</p>
      </div>
    </section>
  );
};
