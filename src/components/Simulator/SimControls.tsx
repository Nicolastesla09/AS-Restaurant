import React from 'react';
import {
  CloudRain,
  Coffee,
  FastForward,
  Flame,
  Heart,
  QrCode,
  Snowflake,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { SimStats, WeatherScenarioId, WeatherState } from '../../types';

interface SimControlsProps {
  stats: SimStats;
  weather: WeatherState;
  brbActive: boolean;
  speedMultiplier: 1 | 2;
  muted: boolean;
  onToggleBrb: () => void;
  onSelectWeatherScenario: (id: WeatherScenarioId) => void;
  onToggleSpeed: () => void;
  onToggleMute: () => void;
  onOpenKiosk: () => void;
}

const WEATHER_OPTIONS: Array<{
  id: WeatherScenarioId;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
}> = [
  { id: 'live', label: 'Live Phoenix', shortLabel: 'Live PHX', icon: <Sun className="w-3.5 h-3.5" /> },
  { id: 'heatwave', label: '112°F Heatwave', shortLabel: '113°F Heat', icon: <Flame className="w-3.5 h-3.5" /> },
  { id: 'cool_evening', label: '60°F Cool Evening', shortLabel: '60°F Cozy', icon: <Snowflake className="w-3.5 h-3.5" /> },
  { id: 'monsoon', label: 'Monsoon', shortLabel: 'Monsoon', icon: <CloudRain className="w-3.5 h-3.5" /> },
];

export const SimControls: React.FC<SimControlsProps> = ({
  stats,
  weather,
  brbActive,
  speedMultiplier,
  muted,
  onToggleBrb,
  onSelectWeatherScenario,
  onToggleSpeed,
  onToggleMute,
  onOpenKiosk,
}) => {
  return (
    <div className="space-y-3">
      {/* Top HUD Stats Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-[#FFFDF9] border border-[#2B1E1A]/10 rounded-2xl px-3.5 py-2.5 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7A5C52]">
            Live Revenue
          </div>
          <div className="text-lg sm:text-xl font-display font-bold text-[#2B1E1A] mt-0.5">
            ${stats.revenue.toFixed(2)}
          </div>
        </div>

        <div className="bg-[#FFFDF9] border border-[#2B1E1A]/10 rounded-2xl px-3.5 py-2.5 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7A5C52]">
            Orders Served
          </div>
          <div className="text-lg sm:text-xl font-display font-bold text-[#2B1E1A] mt-0.5 flex items-center gap-1.5">
            {stats.ordersServed}
            <span className="text-xs font-sans font-semibold text-[#D95D39] bg-[#D95D39]/10 px-2 py-0.5 rounded-full">
              {stats.qrOrdersCaptured} QR
            </span>
          </div>
        </div>

        <div className="bg-[#FFFDF9] border border-[#2B1E1A]/10 rounded-2xl px-3.5 py-2.5 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7A5C52]">
            Customer Mood
          </div>
          <div className="text-lg sm:text-xl font-display font-bold text-[#3D6B52] mt-0.5 flex items-center gap-1.5">
            <Heart className="w-4 h-4 fill-[#D95D39] text-[#D95D39]" />
            {stats.happyRate}% Happy
          </div>
        </div>

        <div className="bg-[#FFFDF9] border border-[#2B1E1A]/10 rounded-2xl px-3.5 py-2.5 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7A5C52]">
            Phoenix Sky
          </div>
          <div className="text-sm sm:text-base font-bold text-[#2B1E1A] mt-1 truncate">
            {weather.tempF}°F • {weather.humidity}% RH
          </div>
        </div>
      </div>

      {/* Quick Action Bar */}
      <div className="bg-[#F6EBDC] border border-[#2B1E1A]/10 rounded-2xl p-3 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* BRB Mode Toggle */}
          <button
            id="sim-brb-toggle"
            type="button"
            onClick={onToggleBrb}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm transition-all active:scale-[0.98] ${
              brbActive
                ? 'bg-[#D95D39] text-[#FFF8F0] shadow-md'
                : 'bg-[#FFFDF9] text-[#2B1E1A] border border-[#2B1E1A]/15 hover:border-[#D95D39]/50'
            }`}
          >
            {brbActive ? <QrCode className="w-4 h-4" /> : <Coffee className="w-4 h-4 text-[#D95D39]" />}
            <span>{brbActive ? 'BRB Mode ON (Tap to Return)' : 'Step Away / BRB Mode'}</span>
          </button>

          <div className="flex items-center gap-2">
            {brbActive && (
              <button
                type="button"
                onClick={onOpenKiosk}
                className="px-3 py-2 rounded-xl bg-[#3D6B52] text-[#FFF8F0] text-xs font-semibold hover:bg-[#315843] transition-colors"
              >
                Open QR Kiosk
              </button>
            )}

            <button
              id="sim-speed-toggle"
              type="button"
              onClick={onToggleSpeed}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                speedMultiplier === 2
                  ? 'bg-[#2B1E1A] text-[#FFF8F0] border-[#2B1E1A]'
                  : 'bg-[#FFFDF9] text-[#2B1E1A] border-[#2B1E1A]/15'
              }`}
              title="Toggle Simulation Speed"
            >
              <FastForward className="w-3.5 h-3.5" />
              {speedMultiplier}x
            </button>

            <button
              id="sim-sound-toggle"
              type="button"
              onClick={onToggleMute}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#FFFDF9] text-[#2B1E1A] border border-[#2B1E1A]/15 hover:border-[#D95D39]/40 transition-colors"
              title={muted ? 'Unmute Cozy Sounds' : 'Mute Cozy Sounds'}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-[#7A5C52]" /> : <Volume2 className="w-3.5 h-3.5 text-[#3D6B52]" />}
              <span>{muted ? 'Muted' : 'Sound'}</span>
            </button>
          </div>
        </div>

        {/* Weather Simulator Selector */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <span className="text-xs font-semibold text-[#7A5C52] shrink-0 mr-1">
            Weather:
          </span>
          {WEATHER_OPTIONS.map((opt) => {
            const active = weather.scenarioId === opt.id;
            return (
              <button
                key={opt.id}
                id={`sim-weather-${opt.id}`}
                type="button"
                onClick={() => onSelectWeatherScenario(opt.id)}
                className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                  active
                    ? 'bg-[#2B1E1A] text-[#FFF8F0] shadow-sm'
                    : 'bg-[#FFFDF9] text-[#7A5C52] border border-[#2B1E1A]/10 hover:text-[#2B1E1A]'
                }`}
              >
                {opt.icon}
                <span className="sm:hidden">{opt.shortLabel}</span>
                <span className="hidden sm:inline">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
