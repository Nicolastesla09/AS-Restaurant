import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Coffee,
  FastForward,
  Flame,
  RefreshCw,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DEFAULT_REHEARSAL_INPUTS,
  formatLimitingResource,
  generateArrivalCohort,
  runLunchRushRehearsal,
} from '../../services/rehearsalEngine.ts';
import type {
  RehearsalInputs,
  RehearsalRunResult,
  SimStats,
  WeatherScenarioId,
  WeatherState,
} from '../../types/index.ts';

interface LunchRushRehearsalProps {
  stats: SimStats;
  weather: WeatherState;
  inputs: RehearsalInputs;
  speedMultiplier: 1 | 2;
  muted: boolean;
  onChangeInputs: (next: RehearsalInputs) => void;
  onSelectWeatherScenario: (id: WeatherScenarioId) => void;
  onToggleSpeed: () => void;
  onToggleMute: () => void;
}

const WEATHER_OPTIONS: Array<{ id: WeatherScenarioId; label: string }> = [
  { id: 'live', label: 'Live PHX' },
  { id: 'heatwave', label: 'Sim 113°F' },
  { id: 'cool_evening', label: 'Sim 60°F' },
  { id: 'monsoon', label: 'Sim Monsoon' },
];

export const LunchRushRehearsal: React.FC<LunchRushRehearsalProps> = ({
  stats,
  weather,
  inputs,
  speedMultiplier,
  muted,
  onChangeInputs,
  onSelectWeatherScenario,
  onToggleSpeed,
  onToggleMute,
}) => {
  const [cohortSeed, setCohortSeed] = useState(2026);
  const [previousResult, setPreviousResult] = useState<RehearsalRunResult | null>(null);

  const cohort = useMemo(
    () => generateArrivalCohort(inputs.guestCount, inputs.arrivalWindowMin, cohortSeed),
    [inputs.guestCount, inputs.arrivalWindowMin, cohortSeed]
  );

  const result = useMemo(
    () => runLunchRushRehearsal(inputs, cohort),
    [inputs, cohort]
  );

  const handleSaveBaselineForCompare = () => {
    setPreviousResult(result);
  };

  const handleNewCohort = () => {
    setPreviousResult(result);
    setCohortSeed((s) => s + 7);
  };

  const handleResetDefault = () => {
    setPreviousResult(result);
    setCohortSeed(2026);
    onChangeInputs(DEFAULT_REHEARSAL_INPUTS);
  };

  const updatePortion = (
    key: keyof RehearsalInputs['preparedPortions'],
    val: number
  ) => {
    onChangeInputs({
      ...inputs,
      preparedPortions: {
        ...inputs.preparedPortions,
        [key]: Math.max(0, Math.min(50, Math.round(val))),
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Compact Simulator Playback & Weather Strip */}
      <div className="rounded-2xl bg-[#FFFDF9] border border-[#E5D9CC] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-xs font-semibold text-[#5E463E] tabular-nums">
            <span>
              Sim Revenue:{' '}
              <strong className="text-[#241916]">${stats.revenue.toFixed(2)}</strong>
            </span>
            <span>
              Served: <strong className="text-[#241916]">{stats.ordersServed}</strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              id="sim-speed-toggle"
              type="button"
              onClick={onToggleSpeed}
              className={`min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                speedMultiplier === 2
                  ? 'bg-[#241916] text-[#FFFDF9] border-[#241916]'
                  : 'bg-[#FAF5EE] text-[#241916] border-[#E5D9CC]'
              }`}
            >
              <FastForward className="w-3.5 h-3.5" />
              {speedMultiplier}x
            </button>

            <button
              id="sim-sound-toggle"
              type="button"
              onClick={onToggleMute}
              className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-[#FAF5EE] text-[#241916] border border-[#E5D9CC]"
            >
              {muted ? (
                <VolumeX className="w-3.5 h-3.5 text-[#5E463E]" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#2F5E45]" />
              )}
              <span>{muted ? 'Muted' : 'Sound'}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {WEATHER_OPTIONS.map((opt) => {
            const active = weather.scenarioId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectWeatherScenario(opt.id)}
                className={`shrink-0 min-h-[36px] px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[#241916] text-[#FFFDF9]'
                    : 'bg-[#F3EAE0] text-[#5E463E] hover:text-[#241916]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Lunch Rush Rehearsal Workbench (Explicitly Isolated from Live Shop) */}
      <section
        aria-labelledby="rehearsal-heading"
        className="rounded-2xl bg-[#FFFDF9] border border-[#E5D9CC] p-4 space-y-4 shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-[#FEF3DC] text-[#9A5714] border border-[#F4A261]/50 text-[10px] font-extrabold uppercase tracking-wider">
                Simulated • Rehearsal Only
              </span>
            </div>
            <h2
              id="rehearsal-heading"
              className="text-lg font-display font-bold text-[#241916] mt-1"
            >
              Rehearse a Lunch Rush
            </h2>
            <p className="text-xs text-[#5E463E]">
              Test hands vs claypot burners and breaks. Separate from live pickup orders.
            </p>
          </div>
        </div>

        {/* Editable Scenario Inputs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <label className="block rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-2.5">
            <span className="block text-[11px] font-bold text-[#5E463E]">Guests</span>
            <input
              id="rehearsal-guests"
              type="number"
              min={1}
              max={24}
              value={inputs.guestCount}
              onChange={(e) =>
                onChangeInputs({
                  ...inputs,
                  guestCount: Math.max(1, Math.min(24, Number(e.target.value) || 1)),
                })
              }
              className="mt-1 w-full bg-white border border-[#E5D9CC] rounded-lg px-2.5 py-1.5 text-sm font-bold tabular-nums"
            />
          </label>

          <label className="block rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-2.5">
            <span className="block text-[11px] font-bold text-[#5E463E]">Window (min)</span>
            <input
              id="rehearsal-window"
              type="number"
              min={1}
              max={60}
              value={inputs.arrivalWindowMin}
              onChange={(e) =>
                onChangeInputs({
                  ...inputs,
                  arrivalWindowMin: Math.max(1, Math.min(60, Number(e.target.value) || 1)),
                })
              }
              className="mt-1 w-full bg-white border border-[#E5D9CC] rounded-lg px-2.5 py-1.5 text-sm font-bold tabular-nums"
            />
          </label>

          <label className="block rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-2.5">
            <span className="block text-[11px] font-bold text-[#5E463E]">Claypot Burners</span>
            <input
              id="rehearsal-burners"
              type="number"
              min={1}
              max={6}
              value={inputs.burnerCount}
              onChange={(e) =>
                onChangeInputs({
                  ...inputs,
                  burnerCount: Math.max(1, Math.min(6, Number(e.target.value) || 1)),
                })
              }
              className="mt-1 w-full bg-white border border-[#E5D9CC] rounded-lg px-2.5 py-1.5 text-sm font-bold tabular-nums"
            />
          </label>

          <label className="block rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-2.5">
            <span className="block text-[11px] font-bold text-[#5E463E]">Break (min)</span>
            <input
              id="rehearsal-break-min"
              type="number"
              min={0}
              max={20}
              value={inputs.breakDurationMin}
              onChange={(e) =>
                onChangeInputs({
                  ...inputs,
                  breakDurationMin: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                })
              }
              className="mt-1 w-full bg-white border border-[#E5D9CC] rounded-lg px-2.5 py-1.5 text-sm font-bold tabular-nums"
            />
          </label>

          <label className="block rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-2.5">
            <span className="block text-[11px] font-bold text-[#5E463E]">Break Starts (m)</span>
            <input
              id="rehearsal-break-start"
              type="number"
              min={0}
              max={30}
              value={inputs.breakStartMin}
              onChange={(e) =>
                onChangeInputs({
                  ...inputs,
                  breakStartMin: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                })
              }
              className="mt-1 w-full bg-white border border-[#E5D9CC] rounded-lg px-2.5 py-1.5 text-sm font-bold tabular-nums"
            />
          </label>

          <label className="block rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-2.5">
            <span className="block text-[11px] font-bold text-[#5E463E]">Quoted Window (m)</span>
            <input
              id="rehearsal-quoted"
              type="number"
              min={4}
              max={40}
              value={inputs.quotedWindowMin}
              onChange={(e) =>
                onChangeInputs({
                  ...inputs,
                  quotedWindowMin: Math.max(4, Math.min(40, Number(e.target.value) || 4)),
                })
              }
              className="mt-1 w-full bg-white border border-[#E5D9CC] rounded-lg px-2.5 py-1.5 text-sm font-bold tabular-nums"
            />
          </label>
        </div>

        {/* Prepared Portions + Rehearsal BRB Toggle */}
        <div className="rounded-xl bg-[#F3EAE0] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#241916]">
              Prepared Portions &amp; Sim BRB
            </span>
            <button
              id="rehearsal-brb-toggle"
              type="button"
              onClick={() =>
                onChangeInputs({
                  ...inputs,
                  rehearsalBrbEnabled: !inputs.rehearsalBrbEnabled,
                })
              }
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                inputs.rehearsalBrbEnabled
                  ? 'bg-[#C24522] text-[#FFFDF9]'
                  : 'bg-[#FFFDF9] text-[#241916] border border-[#E5D9CC]'
              }`}
            >
              <Coffee className="w-3.5 h-3.5" />
              <span>
                Sim BRB: {inputs.rehearsalBrbEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(
              [
                { key: 'claypotPortions', label: 'Claypot rice' },
                { key: 'baguettes', label: 'Baguettes' },
                { key: 'porkPortions', label: 'Pork portions' },
                { key: 'drinkPortions', label: 'Drinks' },
              ] as const
            ).map((item) => (
              <label key={item.key} className="block bg-[#FFFDF9] rounded-lg px-2.5 py-1.5 border border-[#E5D9CC]">
                <span className="block text-[10px] font-bold text-[#5E463E]">{item.label}</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={inputs.preparedPortions[item.key]}
                  onChange={(e) => updatePortion(item.key, Number(e.target.value) || 0)}
                  className="mt-0.5 w-full text-xs font-bold tabular-nums focus:outline-none"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Compare / Rerun Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSaveBaselineForCompare}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#241916] text-[#FFFDF9] text-xs font-bold hover:bg-[#3A2924] transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#F4A261]" />
            <span>Lock Baseline to Compare</span>
          </button>

          <button
            type="button"
            onClick={handleNewCohort}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F3EAE0] text-[#241916] text-xs font-bold hover:bg-[#E5D9CC] transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>New Arrivals</span>
          </button>

          <button
            type="button"
            onClick={handleResetDefault}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] text-[#5E463E] text-xs font-semibold hover:text-[#241916] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>8-Guest Default</span>
          </button>
        </div>

        {/* Simulated Outcome Summary */}
        <div className="rounded-xl bg-[#FAF5EE] border border-[#C24522]/30 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#C24522]">
              Simulated Rush Outcome
            </span>
            {previousResult && (
              <span className="text-[11px] font-semibold text-[#2F5E45] tabular-nums">
                vs locked: Longest {(result.longestWaitMin - previousResult.longestWaitMin).toFixed(1)}m
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
            <div className="rounded-xl bg-[#FFFDF9] border border-[#E5D9CC] p-2.5">
              <div className="text-[10px] font-bold text-[#5E463E] flex items-center justify-center gap-1">
                <Clock className="w-3 h-3 text-[#C24522]" />
                Longest Wait
              </div>
              <div className="text-lg font-display font-bold text-[#241916] mt-0.5">
                {result.longestWaitMin}m
              </div>
            </div>

            <div className="rounded-xl bg-[#FFFDF9] border border-[#E5D9CC] p-2.5">
              <div className="text-[10px] font-bold text-[#5E463E]">Within {inputs.quotedWindowMin}m</div>
              <div className="text-lg font-display font-bold text-[#2F5E45] mt-0.5">
                {result.withinQuotedCount}/{result.totalTickets}
              </div>
            </div>

            <div className="rounded-xl bg-[#FFFDF9] border border-[#E5D9CC] p-2.5">
              <div className="text-[10px] font-bold text-[#5E463E]">Portions Left</div>
              <div className="text-sm font-bold text-[#241916] mt-1">
                {result.remainingPortions.claypotPortions} pots • {result.remainingPortions.baguettes} bread
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#FFFDF9] border border-[#E5D9CC] px-3 py-2.5 flex items-start gap-2">
            {result.firstLimitingResource === 'none' ? (
              <Flame className="w-4 h-4 text-[#2F5E45] shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-[#9A5714] shrink-0 mt-0.5" />
            )}
            <div className="text-xs">
              <div className="font-bold text-[#241916]">
                First limiting resource: {formatLimitingResource(result.firstLimitingResource)}
              </div>
              <div className="text-[#5E463E] mt-0.5">{result.bottleneckDetail}</div>
            </div>
          </div>

          {/* Compact Guest Schedule Table */}
          <div className="max-h-44 overflow-y-auto rounded-xl border border-[#E5D9CC] bg-[#FFFDF9]">
            <table className="w-full text-left text-[11px] tabular-nums">
              <thead className="bg-[#F3EAE0] text-[#5E463E] sticky top-0">
                <tr>
                  <th className="px-2.5 py-1.5 font-bold">Guest</th>
                  <th className="px-2.5 py-1.5 font-bold">Dish</th>
                  <th className="px-2.5 py-1.5 font-bold">Arr</th>
                  <th className="px-2.5 py-1.5 font-bold">Wait</th>
                  <th className="px-2.5 py-1.5 font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5D9CC]">
                {result.tickets.map((t) => (
                  <tr key={t.guestIndex}>
                    <td className="px-2.5 py-1.5 font-semibold text-[#241916]">
                      #{t.guestIndex}
                    </td>
                    <td className="px-2.5 py-1.5 text-[#241916] truncate max-w-[110px]">
                      {t.dishName}
                    </td>
                    <td className="px-2.5 py-1.5 text-[#5E463E]">{t.arrivalMin}m</td>
                    <td className="px-2.5 py-1.5 font-bold text-[#241916]">
                      {t.waitMin !== null ? `${t.waitMin}m` : '—'}
                    </td>
                    <td className="px-2.5 py-1.5">
                      {t.stockedOut ? (
                        <span className="font-bold text-[#C24522]">Sold out</span>
                      ) : t.withinQuoted ? (
                        <span className="font-bold text-[#2F5E45]">On time</span>
                      ) : (
                        <span className="font-bold text-[#9A5714]">Late</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
