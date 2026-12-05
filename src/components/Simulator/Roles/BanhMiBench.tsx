import React from 'react';
import { banhMiContent } from '../../../content/index.ts';
import type { BanhMiPart, BanhMiSpec, PlayerAction } from '../../../sim/types.ts';
import type { Lang } from '../Hud/text.ts';
import { benchLayers, fillingsList, nextValue } from './benchModel.ts';
import { ROLE_TEXT } from './roleText.ts';

export interface BanhMiBenchProps {
  lang: Lang;
  ticketId: string;
  parts: Partial<BanhMiSpec>;
  onAct: (a: PlayerAction) => void;
  layout?: 'desktop' | 'phone';
}

/** The bench of an open build: one chip per layer (a chip is lit while the layer is on), the filling row, and "Gói bánh mì". */
export const BanhMiBench: React.FC<BanhMiBenchProps> = ({ lang, ticketId, parts, onAct, layout = 'desktop' }) => {
  const t = ROLE_TEXT[lang];
  const layers = benchLayers(banhMiContent);
  const chip = (on: boolean) =>
    `min-h-[44px] px-3 rounded-full border text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C24522] ${on ? 'bg-[#2B2440] text-[#FFF4DE] border-[#2B2440]' : 'bg-white text-[#5E463E] border-[#5E463E]/25'}`;
  const add = (part: BanhMiPart, value: boolean | number | string) => onAct({ kind: 'build_add', ticketId, part, value });
  return (
    <div data-testid="banhmi-bench" data-layout={layout} className="rounded-xl border-2 border-[#C24522]/60 bg-[#FFF8EC] p-2">
      <p className="text-sm font-bold text-[#241916]">{t.benchTitle}</p>
      <p className="text-[11px] text-[#5E463E]">{t.benchHint}</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {layers.map((l) => {
          const v = parts[l.part as keyof BanhMiSpec];
          if (l.kind === 'filling') {
            return (
              <React.Fragment key={l.part}>
                {fillingsList().map((f) => (
                  <button key={f} type="button" aria-pressed={v === f} data-bench-part="filling" data-bench-value={f} onClick={() => add('filling', f)} className={chip(v === f)}>
                    {banhMiContent.fillings[f][lang]}
                  </button>
                ))}
              </React.Fragment>
            );
          }
          if (l.kind === 'level') {
            return (
              <button key={l.part} type="button" aria-pressed={v !== undefined && v !== 0} data-bench-part="chili" onClick={() => add('chili', nextValue(l, v as number | undefined) as 0 | 1 | 2)} className={chip(v !== undefined && v !== 0)}>
                {t.optChili[typeof v === 'number' ? v : 0]}
              </button>
            );
          }
          return (
            <button key={l.part} type="button" aria-pressed={v === true} data-bench-part={l.part} onClick={() => add(l.part, nextValue(l, v as boolean | undefined))} className={chip(v === true)}>
              {lang === 'vi' ? l.vi : l.en}
            </button>
          );
        })}
      </div>
      <button type="button" onClick={() => onAct({ kind: 'build_done', ticketId })} data-testid="bench-wrap" className="mt-2 min-h-[44px] px-4 rounded-xl bg-[#C24522] text-white text-sm font-bold">
        {t.benchWrap}
      </button>
    </div>
  );
};
