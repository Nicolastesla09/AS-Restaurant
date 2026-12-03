import React from 'react';
import type { HudText } from './text.ts';

interface ActivityLogProps {
  t: HudText;
  lines: string[];
}

/** The aria-live activity log: every bubble, event and player action is mirrored here. */
export const ActivityLog: React.FC<ActivityLogProps> = ({ t, lines }) => (
  <div role="log" aria-live="polite" aria-label={t.log} className="min-h-[56px] rounded-xl bg-[#F3EAE0]/70 px-3 py-2 text-sm text-[#5E463E]">
    {lines.length === 0 ? (
      <span className="sr-only">{t.logEmpty}</span>
    ) : (
      <ul>
        {lines.map((line, i) => (
          <li key={`${i}-${line}`}>{line}</li>
        ))}
      </ul>
    )}
  </div>
);
