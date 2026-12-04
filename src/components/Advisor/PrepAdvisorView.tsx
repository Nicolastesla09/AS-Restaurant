import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ClipboardCheck,
  CloudRain,
  Droplets,
  Flame,
  RefreshCw,
  Snowflake,
  Sun,
  TrendingUp,
  WifiOff,
  Wind,
} from 'lucide-react';
import { SHOP_CONFIG } from '../../config/shopConfig.ts';
import { COMBO_DRINK_OPTIONS, COMBO_MAIN_OPTIONS, MENU_ITEMS } from '../../data/menuData.ts';
import {
  calculateRecipePrepSheet,
  countComparableServices,
  DEFAULT_PREP_SHEET_STATE,
  WORKED_EXAMPLE_PREP_STATE,
} from '../../services/prepCalculator.ts';
import { dishName } from '../Simulator/activityLog.ts';
import type { PrepHandoff } from '../../rehearsal/report.ts';
import type {
  ClosingShiftLogEntry,
  LiveOrder,
  PrepSheetState,
  WeatherScenarioId,
  WeatherState,
} from '../../types/index.ts';

interface PrepAdvisorViewProps {
  weather: WeatherState;
  prepState: PrepSheetState;
  closingLogs: ClosingShiftLogEntry[];
  liveOrders: LiveOrder[];
  loadingWeather: boolean;
  weatherDisconnectedTest: boolean;
  onChangePrepState: (next: PrepSheetState) => void;
  onAddClosingLog: (entry: ClosingShiftLogEntry) => void;
  onSelectScenario: (id: WeatherScenarioId) => void;
  onToggleWeatherDisconnect: (disconnected: boolean) => void;
  onRefreshLive: () => void;
  /** Dish counts of a Mini Phoenix rehearsal, shown read-only next to the sheet (never written into the sheet). */
  rehearsalHandoff?: PrepHandoff | null;
}

const SCENARIO_BUTTONS: Array<{
  id: WeatherScenarioId;
  title: string;
  sub: string;
  icon: React.ReactNode;
}> = [
  { id: 'live', title: 'Live Today', sub: 'Open-Meteo PHX', icon: <Sun className="w-4 h-4" /> },
  { id: 'heatwave', title: 'Sim Heatwave', sub: '113°F • 9% RH', icon: <Flame className="w-4 h-4" /> },
  { id: 'cool_evening', title: 'Sim Snowbird', sub: '60°F • 28% RH', icon: <Snowflake className="w-4 h-4" /> },
  { id: 'monsoon', title: 'Sim Monsoon', sub: '22 mph • Rain', icon: <CloudRain className="w-4 h-4" /> },
];

export const PrepAdvisorView: React.FC<PrepAdvisorViewProps> = ({
  weather,
  prepState,
  closingLogs,
  liveOrders,
  loadingWeather,
  weatherDisconnectedTest,
  onChangePrepState,
  onAddClosingLog,
  onSelectScenario,
  onToggleWeatherDisconnect,
  onRefreshLive,
  rehearsalHandoff = null,
}) => {
  const [leftoverBaguettes, setLeftoverBaguettes] = useState(2);
  const [wastePorkGrams, setWastePorkGrams] = useState(80);
  const [soldOutInput, setSoldOutInput] = useState('');
  const [closingNote, setClosingNote] = useState('');

  const sheet = useMemo(
    () => calculateRecipePrepSheet(prepState, weather),
    [prepState, weather]
  );

  const comparableCount = useMemo(
    () => countComparableServices(closingLogs, weather.regime),
    [closingLogs, weather.regime]
  );

  const completedLiveSales = liveOrders.filter(
    (o) => o.kitchenStatus === 'picked_up' || o.kitchenStatus === 'ready'
  ).length;

  const updateDaypart = (dishId: string, part: 'lunch' | 'dinner', val: number) => {
    const prev = prepState.daypartDemand[dishId] ?? { lunch: 0, dinner: 0 };
    onChangePrepState({
      ...prepState,
      daypartDemand: {
        ...prepState.daypartDemand,
        [dishId]: {
          ...prev,
          [part]: Math.max(0, Math.min(200, Math.round(val))),
        },
      },
    });
  };

  const toggleFeatured = (dishId: string) => {
    const exists = prepState.featuredDishIds.includes(dishId);
    const featuredDishIds = exists
      ? prepState.featuredDishIds.filter((id) => id !== dishId)
      : [...prepState.featuredDishIds, dishId];
    onChangePrepState({ ...prepState, featuredDishIds });
  };

  const updateAssumption = (key: keyof PrepSheetState['assumptions'], val: number) => {
    onChangePrepState({
      ...prepState,
      assumptions: {
        ...prepState.assumptions,
        [key]: Math.max(0, val),
      },
    });
  };

  const handleSaveClosing = (e: React.FormEvent) => {
    e.preventDefault();
    const soldOutDishes = soldOutInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onAddClosingLog({
      id: `shift-${Date.now()}`,
      dateLabel: `Shift (${weather.phoenixLocalTime})`,
      regime: weather.regime,
      dayType: 'weekday',
      soldCount: completedLiveSales,
      leftoverBaguettes,
      wastePorkGrams,
      soldOutDishes,
      notes: closingNote.trim() || undefined,
    });
    setSoldOutInput('');
    setClosingNote('');
  };

  const sourceBadge =
    weather.source === 'live_open_meteo'
      ? { label: 'Live (Open-Meteo)', style: 'bg-[#E6F0EA] text-[#2F5E45]' }
      : weather.source === 'cached'
        ? {
            label: `Cached · ${weather.cachedAt ?? 'saved'}`,
            style: 'bg-[#FEF3DC] text-[#9A5714]',
          }
        : weather.source === 'simulated'
          ? { label: 'Simulated Weather', style: 'bg-[#F3EAE0] text-[#9A5714]' }
          : { label: 'Weather Unavailable', style: 'bg-[#FCE8E6] text-[#A23618]' };

  return (
    <div className="space-y-5 pb-24 sm:pb-6">
      {rehearsalHandoff && (
        <section className="rounded-2xl border border-[#2B2440]/25 bg-[#F4F0FA] p-4" aria-label="Từ buổi tập dượt" data-testid="prep-handoff">
          <h2 className="font-display text-base font-bold text-[#2B2440]">Từ buổi tập dượt · chỉ đọc</h2>
          <p className="text-xs text-[#5E463E]">
            Buổi tập (seed {rehearsalHandoff.seed}) đã phục vụ {rehearsalHandoff.total} phần. Đây chỉ là số tham khảo: bảng chuẩn bị bên dưới không bị đổi.
          </p>
          <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1 text-sm text-[#241916]">
            {rehearsalHandoff.dishes.map((d) => (
              <li key={d.dishId} className="flex justify-between gap-2">
                <span>{dishName(d.dishId, 'vi')}</span>
                <strong className="tabular-nums">{d.count}</strong>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-[#5E463E]">
            Còn lại sau buổi tập: {rehearsalHandoff.leftover.claypot} phần cơm niêu, {rehearsalHandoff.leftover.pork} phần thịt, {rehearsalHandoff.leftover.baguettes} ổ bánh mì, {rehearsalHandoff.leftover.drinks} phần nước.
          </p>
        </section>
      )}
      {/* Phoenix Local Time & Weather Panel */}
      <section className="rounded-2xl bg-[#FFFDF9] border border-[#E5D9CC] p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#C24522]">
              <span>Phoenix Local: {weather.phoenixLocalTime} ({weather.phoenixDaylight})</span>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold normal-case ${sourceBadge.style}`}>
                {sourceBadge.label}
              </span>
            </div>

            {weather.weatherAvailable && weather.tempF !== null ? (
              <div className="flex items-baseline gap-3 mt-1.5">
                <span className="text-3xl sm:text-4xl font-display font-bold text-[#241916] tabular-nums">
                  {weather.tempF}°F
                </span>
                <span className="text-sm font-semibold text-[#5E463E]">
                  ({weather.tempC}°C) • {weather.conditionLabel}
                </span>
              </div>
            ) : (
              <div className="mt-2 flex items-center gap-2 text-sm font-bold text-[#A23618]">
                <WifiOff className="w-4 h-4" />
                <span>Weather forecast unavailable — using exact baseline recipe totals.</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              id="advisor-disconnect-weather"
              type="button"
              onClick={() => onToggleWeatherDisconnect(!weatherDisconnectedTest)}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                weatherDisconnectedTest
                  ? 'bg-[#FCE8E6] border-[#C24522]/50 text-[#A23618]'
                  : 'bg-[#FAF5EE] border-[#E5D9CC] text-[#5E463E]'
              }`}
            >
              <WifiOff className="w-3.5 h-3.5" />
              <span>{weatherDisconnectedTest ? 'Weather Disconnected' : 'Disconnect Weather'}</span>
            </button>

            <button
              type="button"
              onClick={onRefreshLive}
              disabled={loadingWeather}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#241916] text-[#FFFDF9] text-xs font-bold disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingWeather ? 'animate-spin' : ''}`} />
              <span>Refresh PHX</span>
            </button>
          </div>
        </div>

        {weather.weatherAvailable && weather.humidity !== null && weather.windMph !== null && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-3">
              <div className="flex items-center gap-1 text-xs font-bold text-[#5E463E]">
                <Droplets className="w-3.5 h-3.5 text-[#C24522]" /> Humidity
              </div>
              <div className="text-lg font-display font-bold text-[#241916] mt-0.5 tabular-nums">
                {weather.humidity}%
              </div>
            </div>
            <div className="rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-3">
              <div className="flex items-center gap-1 text-xs font-bold text-[#5E463E]">
                <Wind className="w-3.5 h-3.5 text-[#2F5E45]" /> Wind
              </div>
              <div className="text-lg font-display font-bold text-[#241916] mt-0.5 tabular-nums">
                {weather.windMph} mph
              </div>
            </div>
            {weather.forecast.map((day) => (
              <div
                key={day.date}
                className="rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-3"
              >
                <div className="text-xs font-bold text-[#5E463E]">{day.dayLabel}</div>
                <div className="text-sm font-display font-bold text-[#241916] mt-0.5 tabular-nums">
                  {day.tempMaxF}° / {day.tempMinF}°
                </div>
                <div className="text-[11px] font-semibold text-[#2F5E45]">
                  {day.precipProb}% rain
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Scenario Weather Switcher */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {SCENARIO_BUTTONS.map((btn) => {
            const active = weather.scenarioId === btn.id;
            return (
              <button
                key={btn.id}
                id={`advisor-scenario-${btn.id}`}
                type="button"
                onClick={() => onSelectScenario(btn.id)}
                className={`min-h-[44px] flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                  active
                    ? 'bg-[#241916] text-[#FFFDF9] border-[#241916]'
                    : 'bg-[#FAF5EE] text-[#241916] border-[#E5D9CC]'
                }`}
              >
                <span className={active ? 'text-[#F4A261]' : 'text-[#C24522]'}>{btn.icon}</span>
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{btn.title}</div>
                  <div className={`text-[10px] truncate ${active ? 'text-[#FFFDF9]/80' : 'text-[#5E463E]'}`}>
                    {btn.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="text-[11px] text-[#5E463E]">
          Attribution: {SHOP_CONFIG.weatherAttribution.noncommercial} • Live commercial option:{' '}
          {SHOP_CONFIG.weatherAttribution.liveShop}.
        </div>
      </section>

      {/* Featured Shift Menu & Expected Portions + Combo Expansion */}
      <section className="rounded-2xl bg-[#FFFDF9] border border-[#E5D9CC] p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-display font-bold text-[#241916]">
              Shift Menu, Daypart Demand &amp; Combos
            </h3>
            <p className="text-xs text-[#5E463E]">
              Choose today&apos;s featured dishes and expected Lunch / Dinner portions. Combos expand into main + drink once.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              id="prep-load-worked-example"
              type="button"
              onClick={() => onChangePrepState(WORKED_EXAMPLE_PREP_STATE)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#C24522] text-[#FFFDF9] text-xs font-bold"
            >
              Load 17-Sandwich Example
            </button>
            <button
              type="button"
              onClick={() => onChangePrepState(DEFAULT_PREP_SHEET_STATE)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F3EAE0] text-[#241916] text-xs font-bold"
            >
              Reset Shift
            </button>
          </div>
        </div>

        {/* Featured dish selector pills */}
        <div className="flex flex-wrap gap-1.5">
          {MENU_ITEMS.filter((m) => !m.isCombo).map((dish) => {
            const active = prepState.featuredDishIds.includes(dish.id);
            return (
              <button
                key={dish.id}
                type="button"
                onClick={() => toggleFeatured(dish.id)}
                className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors ${
                  active
                    ? 'bg-[#2F5E45] text-[#FFFDF9] border-[#2F5E45]'
                    : 'bg-[#FAF5EE] text-[#5E463E] border-[#E5D9CC]'
                }`}
              >
                {active ? '✓ ' : '+ '}
                {dish.nameEn}
              </button>
            );
          })}
        </div>

        {/* Daypart table for featured dishes */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {prepState.featuredDishIds
            .filter((id) => id !== 'ref-signature-combo')
            .map((dishId) => {
              const dish = MENU_ITEMS.find((m) => m.id === dishId);
              if (!dish) return null;
              const d = prepState.daypartDemand[dishId] ?? { lunch: 0, dinner: 0 };
              return (
                <div
                  key={dishId}
                  className="rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#241916] truncate">{dish.nameEn}</div>
                    <div className="text-[11px] text-[#5E463E]">{dish.nameVi}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="text-[10px] font-bold text-[#5E463E]">
                      Lunch
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={d.lunch}
                        onChange={(e) => updateDaypart(dishId, 'lunch', Number(e.target.value) || 0)}
                        className="ml-1 w-12 px-1.5 py-1 rounded-lg border border-[#E5D9CC] bg-white text-xs font-bold text-center tabular-nums"
                      />
                    </label>
                    <label className="text-[10px] font-bold text-[#5E463E]">
                      Dinner
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={d.dinner}
                        onChange={(e) => updateDaypart(dishId, 'dinner', Number(e.target.value) || 0)}
                        className="ml-1 w-12 px-1.5 py-1 rounded-lg border border-[#E5D9CC] bg-white text-xs font-bold text-center tabular-nums"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
        </div>

        {/* Combo expansion */}
        <div className="rounded-xl bg-[#F3EAE0] p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <label className="block text-xs font-bold text-[#241916]">
            Signature Combos (expanded once)
            <input
              id="prep-combo-count"
              type="number"
              min={0}
              max={100}
              value={prepState.comboCount}
              onChange={(e) =>
                onChangePrepState({
                  ...prepState,
                  comboCount: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                })
              }
              className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-[#E5D9CC] bg-white text-sm font-bold tabular-nums"
            />
          </label>
          <label className="block text-xs font-bold text-[#241916]">
            Combo Main
            <select
              value={prepState.comboMainId}
              onChange={(e) => onChangePrepState({ ...prepState, comboMainId: e.target.value })}
              className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-[#E5D9CC] bg-white text-xs font-semibold"
            >
              {COMBO_MAIN_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nameEn}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-bold text-[#241916]">
            Combo Drink
            <select
              value={prepState.comboDrinkId}
              onChange={(e) => onChangePrepState({ ...prepState, comboDrinkId: e.target.value })}
              className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-[#E5D9CC] bg-white text-xs font-semibold"
            >
              {COMBO_DRINK_OPTIONS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nameEn}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Editable Stock, Yield & Scenario Assumptions */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <label className="block rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-2.5 text-xs">
            <span className="font-bold text-[#5E463E]">Cooked pork / Bánh Mì (g)</span>
            <input
              type="number"
              min={20}
              max={200}
              value={prepState.assumptions.cookedPorkPerBanhMiG}
              onChange={(e) => updateAssumption('cookedPorkPerBanhMiG', Number(e.target.value) || 70)}
              className="mt-1 w-full px-2 py-1 rounded-lg border border-[#E5D9CC] bg-white font-bold tabular-nums"
            />
          </label>
          <label className="block rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-2.5 text-xs">
            <span className="font-bold text-[#5E463E]">Cooked pork on hand (g)</span>
            <input
              type="number"
              min={0}
              max={5000}
              value={prepState.assumptions.usableCookedPorkStockG}
              onChange={(e) => updateAssumption('usableCookedPorkStockG', Number(e.target.value) || 0)}
              className="mt-1 w-full px-2 py-1 rounded-lg border border-[#E5D9CC] bg-white font-bold tabular-nums"
            />
          </label>
          <label className="block rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-2.5 text-xs">
            <span className="font-bold text-[#5E463E]">Pork cooking yield (%)</span>
            <input
              type="number"
              min={30}
              max={100}
              value={prepState.assumptions.porkCookingYieldPct}
              onChange={(e) => updateAssumption('porkCookingYieldPct', Number(e.target.value) || 70)}
              className="mt-1 w-full px-2 py-1 rounded-lg border border-[#E5D9CC] bg-white font-bold tabular-nums"
            />
          </label>
          <label className="block rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-2.5 text-xs">
            <span className="font-bold text-[#5E463E]">Pâté opt-out (%)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={prepState.assumptions.pateOptOutPct}
              onChange={(e) => updateAssumption('pateOptOutPct', Number(e.target.value) || 0)}
              className="mt-1 w-full px-2 py-1 rounded-lg border border-[#E5D9CC] bg-white font-bold tabular-nums"
            />
          </label>
        </div>

        {/* Editable Weather Scenario Shift Assumptions */}
        <div className="grid grid-cols-3 gap-2.5">
          <label className="block rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-2.5 text-xs">
            <span className="font-bold text-[#5E463E]">Heatwave shift (+%)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={prepState.assumptions.heatwaveShiftPct}
              onChange={(e) => updateAssumption('heatwaveShiftPct', Number(e.target.value) || 0)}
              className="mt-1 w-full px-2 py-1 rounded-lg border border-[#E5D9CC] bg-white font-bold tabular-nums"
            />
          </label>
          <label className="block rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-2.5 text-xs">
            <span className="font-bold text-[#5E463E]">Cool Cơm Niêu (+%)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={prepState.assumptions.coolClaypotBoostPct}
              onChange={(e) => updateAssumption('coolClaypotBoostPct', Number(e.target.value) || 0)}
              className="mt-1 w-full px-2 py-1 rounded-lg border border-[#E5D9CC] bg-white font-bold tabular-nums"
            />
          </label>
          <label className="block rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-2.5 text-xs">
            <span className="font-bold text-[#5E463E]">Monsoon trim (-%)</span>
            <input
              type="number"
              min={0}
              max={80}
              value={prepState.assumptions.monsoonTrimPct}
              onChange={(e) => updateAssumption('monsoonTrimPct', Number(e.target.value) || 0)}
              className="mt-1 w-full px-2 py-1 rounded-lg border border-[#E5D9CC] bg-white font-bold tabular-nums"
            />
          </label>
        </div>
      </section>

      {/* Actionable Prep Sheet Table: Baseline vs Weather-Adjusted */}
      <section className="rounded-2xl bg-[#FFFDF9] border border-[#E5D9CC] p-5 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-display font-bold text-[#241916]">
              Actionable Prep Sheet (Baseline vs Weather)
            </h3>
            <p className="text-xs text-[#5E463E]">{sheet.weatherStatusNote}</p>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#F3EAE0] text-xs font-bold text-[#241916] tabular-nums">
            {sheet.totalBasePortions} total portions ({sheet.expandedCombos} combos expanded)
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#E5D9CC]">
          <table className="w-full text-left text-xs sm:text-sm tabular-nums">
            <thead className="bg-[#F3EAE0] text-[#5E463E]">
              <tr>
                <th className="px-3.5 py-2.5 font-bold">Ingredient</th>
                <th className="px-3.5 py-2.5 font-bold">Baseline Recipe Total</th>
                <th className="px-3.5 py-2.5 font-bold">Weather-Adjusted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5D9CC] bg-[#FFFDF9]">
              {sheet.rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-3.5 py-3">
                    <div className="font-bold text-[#241916]">{row.label}</div>
                    <div className="text-[11px] text-[#5E463E]">{row.formulaNote}</div>
                  </td>
                  <td className="px-3.5 py-3 font-extrabold text-[#241916]">
                    {row.baselineDisplay}
                  </td>
                  <td className="px-3.5 py-3 font-extrabold text-[#C24522]">
                    {row.weatherAdjustedDisplay}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {sheet.tips.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
            {sheet.tips.map((tip) => (
              <div
                key={tip.id}
                className={`rounded-xl p-3.5 border space-y-1 ${
                  tip.severity === 'warning'
                    ? 'bg-[#FEF3DC]/70 border-[#F4A261]/60'
                    : 'bg-[#E6F0EA]/70 border-[#2F5E45]/30'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#241916]">
                    {tip.severity === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 text-[#9A5714]" />
                    ) : (
                      <TrendingUp className="w-4 h-4 text-[#2F5E45]" />
                    )}
                    {tip.title}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-[#5E463E]">
                    {tip.badge}
                  </span>
                </div>
                <p className="text-xs text-[#241916]/85">{tip.body}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Closing Shift Log & Comparable Services */}
      <section className="rounded-2xl bg-[#FFFDF9] border border-[#E5D9CC] p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#2F5E45]" />
            <div>
              <h3 className="text-lg font-display font-bold text-[#241916]">
                Closing Shift Log
              </h3>
              <p className="text-xs text-[#5E463E]">
                Record leftovers, waste &amp; sold-out dishes. Completed live sales today:{' '}
                <strong className="tabular-nums">{completedLiveSales}</strong>.
              </p>
            </div>
          </div>

          <span className="px-3 py-1 rounded-full bg-[#E6F0EA] text-[#2F5E45] text-xs font-bold tabular-nums">
            Comparable services ({weather.regime}): {comparableCount}
          </span>
        </div>

        <form onSubmit={handleSaveClosing} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <label className="block text-xs font-bold text-[#5E463E]">
            Leftover baguettes
            <input
              type="number"
              min={0}
              value={leftoverBaguettes}
              onChange={(e) => setLeftoverBaguettes(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 w-full px-3 py-2 rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] text-sm font-bold text-[#241916] tabular-nums"
            />
          </label>
          <label className="block text-xs font-bold text-[#5E463E]">
            Pork waste (g)
            <input
              type="number"
              min={0}
              value={wastePorkGrams}
              onChange={(e) => setWastePorkGrams(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 w-full px-3 py-2 rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] text-sm font-bold text-[#241916] tabular-nums"
            />
          </label>
          <label className="block text-xs font-bold text-[#5E463E]">
            Sold-out dishes
            <input
              type="text"
              value={soldOutInput}
              onChange={(e) => setSoldOutInput(e.target.value)}
              placeholder="e.g., Cơm Niêu"
              className="mt-1 w-full px-3 py-2 rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] text-sm text-[#241916]"
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#2F5E45] hover:bg-[#244A36] text-[#FFFDF9] text-xs font-bold"
            >
              Save Closing Log
            </button>
          </div>
        </form>

        <div className="space-y-2">
          {closingLogs.slice(0, 4).map((log) => (
            <div
              key={log.id}
              className="rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div>
                <span className="font-bold text-[#241916]">{log.dateLabel}</span>
                <span className="ml-2 text-[#5E463E]">
                  Sold {log.soldCount} • Leftover {log.leftoverBaguettes} bread • Waste {log.wastePorkGrams}g
                </span>
              </div>
              {log.soldOutDishes.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#FEF3DC] text-[#9A5714] font-bold">
                  Sold out: {log.soldOutDishes.join(', ')}
                </span>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
