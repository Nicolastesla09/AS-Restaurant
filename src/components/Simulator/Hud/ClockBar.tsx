import React from 'react';
import type { HudText } from './text.ts';

interface ClockBarProps {
  chip?: React.ReactNode;
  t: HudText;
  localTime: string | undefined;
  served: number;
  /** Speed select is only shown once the opening has unlocked the controls. */
  unlocked: boolean;
  speed: number;
  /** Shop-clock time of the next planned swap, or 'now' while they swap; undefined when rotation is off. */
  swap?: string | 'now';
  onSpeed: (value: number) => void;
}

const SPEED_OPTIONS = [15, 30, 60, 120, 300] as const;

/** Shop clock, served count and speed select. */
export const ClockBar: React.FC<ClockBarProps> = ({ chip, t, localTime, served, unlocked, speed, swap, onSpeed }) => (
  <div className="px-4 pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5E463E]" aria-label={t.clock}>
    <span>
      {t.clock}: <strong>{localTime ?? '--:--'}</strong>
    </span>
    <span>
      {t.served}: <strong>{served}</strong>
    </span>
    {chip}
    {swap && (
      <span data-testid="swap-at">
        {swap === 'now' ? t.swapNow : t.swapAt}
        {swap === 'now' ? '' : ' '}
        {swap === 'now' ? null : <strong>{swap}</strong>}
      </span>
    )}
    {unlocked && (
      <label className="flex items-center gap-2">
        {t.speed}
        <select value={speed} onChange={(e) => onSpeed(Number(e.target.value))} className="min-h-[36px] rounded-lg border border-[#5E463E]/20 bg-white px-2">
          <option value={0}>{t.pause}</option>
          {[...new Set<number>([...SPEED_OPTIONS, speed])].filter((s) => s > 0).sort((a, b) => a - b).map((s) => (
            <option key={s} value={s}>
              ×{s}
            </option>
          ))}
        </select>
      </label>
    )}
  </div>
);
