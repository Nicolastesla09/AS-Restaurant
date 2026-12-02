import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CloudRain,
  Coffee,
  Droplets,
  Flame,
  RefreshCw,
  Sliders,
  Snowflake,
  Sparkles,
  Sun,
  TrendingUp,
  Wind,
} from 'lucide-react';
import { calculatePrepPlan } from '../../services/prepCalculator';
import type { WeatherScenarioId, WeatherState } from '../../types';

interface PrepAdvisorViewProps {
  weather: WeatherState;
  covers: number;
  loadingWeather: boolean;
  onChangeCovers: (covers: number) => void;
  onSelectScenario: (id: WeatherScenarioId) => void;
  onRefreshLive: () => void;
}

const SCENARIO_BUTTONS: Array<{
  id: WeatherScenarioId;
  title: string;
  sub: string;
  icon: React.ReactNode;
}> = [
  { id: 'live', title: 'Live Today', sub: 'Open-Meteo PHX', icon: <Sun className="w-4 h-4" /> },
  { id: 'heatwave', title: 'July Heatwave', sub: '113°F • 9% RH', icon: <Flame className="w-4 h-4" /> },
  { id: 'cool_evening', title: 'Jan Snowbird', sub: '60°F • 28% RH', icon: <Snowflake className="w-4 h-4" /> },
  { id: 'monsoon', title: 'Aug Monsoon', sub: '22 mph • Rain', icon: <CloudRain className="w-4 h-4" /> },
];

export const PrepAdvisorView: React.FC<PrepAdvisorViewProps> = ({
  weather,
  covers,
  loadingWeather,
  onChangeCovers,
  onSelectScenario,
  onRefreshLive,
}) => {
  const plan = useMemo(() => calculatePrepPlan(covers, weather), [covers, weather]);

  return (
    <div className="space-y-5 pb-20 sm:pb-6">
      {/* Phoenix Weather Hero & Scenario Switcher */}
      <div className="rounded-3xl bg-gradient-to-br from-[#F6EBDC] to-[#FFFDF9] border border-[#2B1E1A]/10 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D95D39]">
              <span>Phoenix, AZ Weather &amp; Prep Advisor</span>
              <span className="px-2 py-0.5 rounded-full bg-[#FFFDF9] border border-[#2B1E1A]/10 text-[#7A5C52]">
                {weather.isLive
                  ? 'Live Open-Meteo'
                  : weather.isFallback
                    ? 'Offline Snapshot'
                    : 'Test Scenario'}
              </span>
            </div>
            <div className="flex items-baseline gap-3 mt-1.5">
              <span className="text-3xl sm:text-4xl font-display font-bold text-[#2B1E1A]">
                {weather.tempF}°F
              </span>
              <span className="text-sm font-semibold text-[#7A5C52]">
                ({weather.tempC}°C) • {weather.conditionLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefreshLive}
            disabled={loadingWeather}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFFDF9] border border-[#2B1E1A]/15 text-xs font-bold text-[#2B1E1A] hover:border-[#D95D39]/50 transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingWeather ? 'animate-spin' : ''}`} />
            <span>Refresh Live PHX</span>
          </button>
        </div>

        {/* Metrics + 3-day Forecast */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-5 grid grid-cols-2 gap-2.5">
            <div
              className={`rounded-2xl p-3 border ${
                weather.humidity < 20
                  ? 'bg-[#D95D39]/10 border-[#D95D39]/30'
                  : 'bg-[#FFFDF9] border-[#2B1E1A]/10'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#7A5C52]">
                <Droplets className="w-3.5 h-3.5 text-[#D95D39]" />
                <span>Humidity</span>
              </div>
              <div className="text-xl font-display font-bold text-[#2B1E1A] mt-1">
                {weather.humidity}%
              </div>
              <div className="text-[11px] font-semibold text-[#D95D39]">
                {weather.humidity < 20 ? 'Dry desert air — seal bread!' : 'Moderate air'}
              </div>
            </div>

            <div className="rounded-2xl p-3 bg-[#FFFDF9] border border-[#2B1E1A]/10">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#7A5C52]">
                <Wind className="w-3.5 h-3.5 text-[#3D6B52]" />
                <span>Wind Speed</span>
              </div>
              <div className="text-xl font-display font-bold text-[#2B1E1A] mt-1">
                {weather.windMph} mph
              </div>
              <div className="text-[11px] font-semibold text-[#7A5C52]">
                {weather.windMph >= 18 ? 'Secure patio umbrellas' : 'Calm patio breeze'}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-3 gap-2">
            {weather.forecast.map((day) => (
              <div
                key={day.date}
                className="rounded-2xl bg-[#FFFDF9] border border-[#2B1E1A]/10 p-3 flex flex-col justify-between"
              >
                <div className="text-xs font-bold text-[#7A5C52]">{day.dayLabel}</div>
                <div className="text-sm sm:text-base font-display font-bold text-[#2B1E1A] mt-1">
                  {day.tempMaxF}° / {day.tempMinF}°
                </div>
                <div className="text-[11px] text-[#3D6B52] font-semibold mt-0.5">
                  {day.precipProb}% rain
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Test Scenario Switcher */}
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-[#7A5C52] mb-2">
            Explore Phoenix Seasonal Scenarios
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {SCENARIO_BUTTONS.map((btn) => {
              const active = weather.scenarioId === btn.id;
              return (
                <button
                  key={btn.id}
                  id={`advisor-scenario-${btn.id}`}
                  type="button"
                  onClick={() => onSelectScenario(btn.id)}
                  className={`flex items-center gap-2.5 p-2.5 rounded-2xl border text-left transition-all ${
                    active
                      ? 'bg-[#2B1E1A] text-[#FFF8F0] border-[#2B1E1A] shadow-sm'
                      : 'bg-[#FFFDF9] text-[#2B1E1A] border-[#2B1E1A]/10 hover:border-[#D95D39]/40'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      active ? 'bg-[#D95D39] text-[#FFF8F0]' : 'bg-[#F6EBDC] text-[#D95D39]'
                    }`}
                  >
                    {btn.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{btn.title}</div>
                    <div
                      className={`text-[10px] truncate ${
                        active ? 'text-[#FFF8F0]/75' : 'text-[#7A5C52]'
                      }`}
                    >
                      {btn.sub}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive Daily Covers Slider & Demand Mix Bar */}
      <div className="rounded-3xl bg-[#FFFDF9] border border-[#2B1E1A]/10 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#D95D39]" />
            <h3 className="text-lg font-display font-bold text-[#2B1E1A]">
              Daily Prep Calculator
            </h3>
          </div>
          <div className="px-3.5 py-1.5 rounded-full bg-[#D95D39]/12 text-[#D95D39] text-sm font-extrabold">
            {covers} Expected Orders
          </div>
        </div>

        <div>
          <input
            id="advisor-covers-slider"
            type="range"
            min={30}
            max={200}
            step={5}
            value={covers}
            onChange={(e) => onChangeCovers(Number(e.target.value))}
            className="w-full accent-[#D95D39] cursor-pointer"
            aria-label="Expected Daily Covers or Orders"
          />
          <div className="flex justify-between text-[11px] font-semibold text-[#7A5C52] mt-1">
            <span>30 orders (Quiet Weekday)</span>
            <span>80 orders (Standard)</span>
            <span>200 orders (Weekend Rush)</span>
          </div>
        </div>

        {/* Demand Mix visual bar */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-semibold text-[#7A5C52]">
            <span>Predicted Phoenix Order Mix</span>
            <span>
              Bánh Mì {plan.banhMiSharePct}% • Cơm Niêu {plan.comNieuSharePct}% • Bún/Rolls{' '}
              {plan.coldBowlSharePct}%
            </span>
          </div>
          <div className="h-3 rounded-full overflow-hidden flex bg-[#F6EBDC]">
            <div
              style={{ width: `${plan.banhMiSharePct}%` }}
              className="bg-[#D95D39] transition-all duration-300"
              title="Bánh Mì Share"
            />
            <div
              style={{ width: `${plan.comNieuSharePct}%` }}
              className="bg-[#F4A261] transition-all duration-300"
              title="Cơm Niêu Share"
            />
            <div
              style={{ width: `${plan.coldBowlSharePct}%` }}
              className="bg-[#3D6B52] transition-all duration-300"
              title="Vermicelli & Spring Rolls Share"
            />
          </div>
        </div>

        {/* Ingredient Output Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
          {plan.items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-[#FFF8F0] border border-[#2B1E1A]/10 p-3.5 flex flex-col justify-between gap-2"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-bold text-[#7A5C52]">{item.viLabel}</span>
                  {item.deltaNote && (
                    <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#D95D39]/12 text-[#B84725] text-[10px] font-bold">
                      {item.deltaNote}
                    </span>
                  )}
                </div>
                <div className="text-sm font-bold text-[#2B1E1A] mt-0.5">{item.label}</div>
              </div>

              <div>
                <div className="text-xl font-display font-bold text-[#D95D39]">
                  {item.quantityDisplay}
                </div>
                <div className="text-[11px] text-[#7A5C52] mt-0.5">{item.subDetail}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Phoenix-Specific Operational Intelligence Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {plan.tips.map((tip) => (
          <div
            key={tip.id}
            className={`rounded-3xl p-4 sm:p-5 border space-y-2 ${
              tip.severity === 'warning'
                ? 'bg-[#FFF5EE] border-[#D95D39]/35'
                : tip.severity === 'highlight'
                  ? 'bg-[#E6F0EA]/70 border-[#3D6B52]/30'
                  : 'bg-[#F6EBDC]/75 border-[#2B1E1A]/10'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {tip.severity === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 text-[#D95D39] shrink-0" />
                ) : tip.severity === 'highlight' ? (
                  <TrendingUp className="w-4 h-4 text-[#3D6B52] shrink-0" />
                ) : (
                  <Sparkles className="w-4 h-4 text-[#D95D39] shrink-0" />
                )}
                <h4 className="text-base font-display font-bold text-[#2B1E1A]">{tip.title}</h4>
              </div>

              <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[#FFFDF9] border border-[#2B1E1A]/10 text-[10px] font-extrabold text-[#7A5C52]">
                {tip.badge}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#2B1E1A]/85 leading-relaxed">{tip.body}</p>
          </div>
        ))}
      </div>

      {/* Quick Solo-Owner Coffee Note */}
      <div className="rounded-2xl bg-[#2B1E1A] text-[#FFF8F0] px-4 py-3 flex items-center gap-3 text-xs sm:text-sm">
        <Coffee className="w-4 h-4 text-[#F4A261] shrink-0" />
        <span>
          <strong>Solo Prep Rhythm:</strong> Pre-toast baguettes only on order (90s), batch-soak
          claypot jasmine rice ahead, and let BRB QR Mode capture orders while you reload the oven!
        </span>
      </div>
    </div>
  );
};
