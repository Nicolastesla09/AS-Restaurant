import React from 'react';
import type { Lang } from '../Hud/text.ts';
import type { PlanTable, TableState } from './guestModel.ts';
import { fmt, ROLE_TEXT } from './roleText.ts';

interface Props {
  lang: Lang;
  tables: PlanTable[];
  /** A party is chosen: tapping a free table seats it. */
  seating: boolean;
  onTable: (t: PlanTable) => void;
}

const STATE_STYLE: Record<TableState, string> = {
  free: 'border-[#2E7D4F] bg-[#E6F4EA] text-[#1B4D2E]',
  taken: 'border-[#5E463E] bg-[#F1E4D3] text-[#241916]',
  dirty: 'border-[#B8860B] bg-[#FFF1B8] text-[#5A3E00]',
  checked: 'border-[#7B5EA7] bg-[#EEE6F7] text-[#2B2440]',
};

/**
 * The dining room as a floor plan (v5 8.2 owner): one button per table, indoor and patio groups with headings.
 * Positions come from the SPOT_table_* markers (planTables scales them into each group box); states are words and colours.
 */
export const TablePicker: React.FC<Props> = ({ lang, tables, seating, onTable }) => {
  const t = ROLE_TEXT[lang];
  const word = (s: TableState) => (s === 'free' ? t.tableFree : s === 'taken' ? t.tableTaken : s === 'dirty' ? t.tableDirty : t.tableChecked);
  return (
    <div className="px-3 pt-2" data-testid="table-picker">
      <h4 className="text-xs font-bold uppercase tracking-wider text-[#5E463E]">{t.planTitle}</h4>
      <p className="text-[11px] text-[#5E463E]">{t.planHint}</p>
      <div className="mt-1 grid gap-2 sm:grid-cols-2">
        {(['indoor', 'patio'] as const).map((area) => {
          const group = tables.filter((x) => x.area === area);
          if (group.length === 0) return null;
          return (
            <div key={area} role="group" aria-label={area === 'indoor' ? t.planIndoor : t.planPatio} data-area={area}>
              <p className="text-xs font-bold text-[#241916]">{area === 'indoor' ? t.planIndoor : t.planPatio}</p>
              <div className="relative mt-1 h-[88px] rounded-xl border border-[#5E463E]/20 bg-[#FBF3E6]">
                {group.map((tb) => (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => onTable(tb)}
                    data-testid={`plan-table-${tb.id}`}
                    data-state={tb.state}
                    aria-label={fmt(t.tableLabel, { n: tb.n, state: word(tb.state), seats: fmt(t.tableSeats, { n: tb.seats }) })}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] rounded-xl border-2 text-sm font-bold leading-none flex flex-col items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C24522] ${STATE_STYLE[tb.state]} ${seating && tb.state === 'free' ? 'ring-2 ring-[#C24522]' : ''}`}
                    style={{ left: `${10 + tb.fx * 80}%`, top: `${24 + tb.fy * 52}%` }}
                  >
                    <span>{tb.n}</span>
                    <span className="text-[9px] font-semibold">{word(tb.state)}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
