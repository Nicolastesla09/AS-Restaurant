import React, { useState } from 'react';
import { Star } from 'lucide-react';
import { gameMenuItems, menuContent } from '../../../content/index.ts';
import { formatPrice } from '../../../diorama/feedback/bubbles.ts';
import { dishIconSvg } from '../../../diorama/feedback/icons.ts';
import type { GameMenuItem } from '../../../sim/menu.ts';
import type { Lang } from '../Hud/text.ts';
import { banhMiContent } from '../../../content/index.ts';
import { hasOptionsRow, toggleOption, trayClasses, trayDrinks, trayItems, type BoolOption, type TrayOptions } from './orderTrayModel.ts';
import { ROLE_TEXT } from './roleText.ts';

export interface OrderTrayProps {
  lang: Lang;
  selected: string | null;
  onPick: (dishId: string) => void;
  /** The drink add-on picked in the "+ Nước" row (null: none). */
  drinkId?: string | null;
  onDrink?: (drinkId: string | null) => void;
  /** Beer and wine are offered only to guests who eat in; cars and take-away never see them. */
  allowAlcohol?: boolean;
  /** Phone mode: the tray is a bottom tray that takes at most 55 % of the height. */
  layout?: 'desktop' | 'phone';
  /** The bánh mì options the cashier sets (v6 3.4); shown for bánh mì dishes when `onOptions` is given. */
  options?: TrayOptions | null;
  onOptions?: (o: TrayOptions) => void;
  disabled?: boolean;
}

const name = (m: GameMenuItem, lang: Lang) => (lang === 'vi' ? m.nameVi : m.nameEn);
const other = (m: GameMenuItem, lang: Lang) => (lang === 'vi' ? m.nameEn : m.nameVi);

/**
 * The order tray (v6 2.5): class tabs, the item grid (2 columns at 390 px, 4 on desktop), the read-only bánh mì options row
 * ("Theo ý khách" until the bench arrives), and a "+ Nước / + Drink" row. Display names come from the game menu.
 */
export const OrderTray: React.FC<OrderTrayProps> = ({ lang, selected, onPick, drinkId = null, onDrink, allowAlcohol = false, layout = 'desktop', disabled, options = null, onOptions }) => {
  const t = ROLE_TEXT[lang];
  const [tab, setTab] = useState<string>('all');
  const classes = trayClasses(menuContent);
  const items = trayItems(gameMenuItems, tab);
  const drinks = trayDrinks(gameMenuItems, { allowAlcohol });
  const picked = gameMenuItems.find((m) => m.id === selected);
  const chip = (active: boolean) =>
    `min-h-[44px] shrink-0 px-3 rounded-full border text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C24522] disabled:opacity-50 ${active ? 'bg-[#2B2440] text-[#FFF4DE] border-[#2B2440]' : 'bg-white text-[#5E463E] border-[#5E463E]/25'}`;
  return (
    <div data-testid="order-tray" data-layout={layout} className={layout === 'phone' ? 'max-h-[55dvh] overflow-auto' : undefined}>
      <div role="group" aria-label={t.trayTabs} className="flex gap-1.5 overflow-x-auto pb-1" data-testid="order-tabs">
        <button type="button" aria-pressed={tab === 'all'} onClick={() => setTab('all')} data-tab="all" className={chip(tab === 'all')}>
          {t.trayAll}
        </button>
        {classes.map((c) => (
          <button key={c.id} type="button" aria-pressed={tab === c.id} onClick={() => setTab(c.id)} data-tab={c.id} className={chip(tab === c.id)}>
            {lang === 'vi' ? c.vi : c.en}
          </button>
        ))}
      </div>
      <ul className="mt-1 grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-60 overflow-auto" aria-label={t.pickDish} data-testid="menu-picker">
        {items.map((m) => (
          <li key={m.id}>
            <button
              type="button"
              disabled={disabled}
              aria-pressed={selected === m.id}
              onClick={() => onPick(m.id)}
              data-dish={m.id}
              data-signature={m.signature ? 'true' : undefined}
              className={`w-full min-h-[56px] rounded-xl border-2 px-2 py-1 text-left flex items-center gap-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C24522] disabled:opacity-50 ${selected === m.id ? 'border-[#C24522] bg-[#FFE9D6]' : 'border-[#5E463E]/25 bg-white'}`}
            >
              <span className="w-7 h-7 shrink-0 text-[#5E463E]" aria-hidden="true" dangerouslySetInnerHTML={{ __html: dishIconSvg(m.id) }} />
              <span className="min-w-0">
                <span className="block text-sm font-bold leading-tight">
                  {m.signature && <Star className="inline w-3.5 h-3.5 -mt-0.5 mr-0.5 text-[#B8860B] fill-[#FFD27A]" aria-label={t.trayStar} />}
                  {name(m, lang)}
                </span>
                <span className="block text-[11px] text-[#5E463E] leading-tight" lang={lang === 'vi' ? 'en' : 'vi'}>
                  {other(m, lang)}
                </span>
                <span className="block text-xs font-semibold tabular-nums">
                  {formatPrice(m.priceUsd)}
                  {m.placeholder && <span className="ml-1 text-[10px] font-normal text-[#8A5A1E]">({t.trayPlaceholder})</span>}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {hasOptionsRow(picked) && !(onOptions && options) && (
        <div className="mt-2 rounded-xl border border-[#5E463E]/25 bg-[#FFF8EC] px-2 py-1" data-testid="order-options">
          <p className="text-xs font-bold text-[#241916]">
            {t.trayOptions}: <span data-testid="order-options-read">{t.trayOptionsRead}</span>
          </p>
        </div>
      )}
      {hasOptionsRow(picked) && onOptions && options && (
        <div className="mt-2 rounded-xl border border-[#5E463E]/25 bg-[#FFF8EC] px-2 py-1" data-testid="order-options" role="group" aria-label={t.trayOptions}>
          <p className="text-xs font-bold text-[#241916]">
            {t.trayOptions} <span className="font-normal text-[#5E463E]">· {t.optHint}</span>
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <button type="button" disabled={disabled} data-opt="bread" aria-pressed={options.bread === 'big'} onClick={() => onOptions(toggleOption(options, 'bread'))} className={chip(options.bread === 'big')}>
              {options.bread === 'big' ? t.optBreadLarge : t.optBreadRegular}
            </button>
            {(['pate', 'mayo', 'egg', 'cucumber', 'pickles', 'herbs', 'soy'] as BoolOption[]).map((k) => {
              const def = banhMiContent.parts.find((p) => p.id === k) as unknown as { vi: string; en: string };
              return (
                <button key={k} type="button" disabled={disabled} data-opt={k} aria-pressed={options[k]} onClick={() => onOptions(toggleOption(options, k))} className={chip(options[k])}>
                  {lang === 'vi' ? def.vi : def.en}
                </button>
              );
            })}
            <button type="button" disabled={disabled} data-opt="chili" aria-pressed={options.chili > 0} onClick={() => onOptions(toggleOption(options, 'chili'))} className={chip(options.chili > 0)}>
              {t.optChili[options.chili]}
            </button>
          </div>
        </div>
      )}
      {onDrink && (
        <div className="mt-2" role="group" aria-label={t.trayDrinkRow} data-testid="order-drinks">
          <p className="text-xs font-bold text-[#241916]">
            {t.trayDrinkRow} <span className="font-normal text-[#5E463E]">· {t.trayDrinkHint}</span>
          </p>
          <div className="mt-1 flex gap-1.5 overflow-x-auto pb-1">
            <button type="button" aria-pressed={drinkId === null} onClick={() => onDrink(null)} disabled={disabled} data-drink="none" className={chip(drinkId === null)}>
              {t.trayDrinkNone}
            </button>
            {drinks.map((d) => (
              <button key={d.id} type="button" aria-pressed={drinkId === d.id} onClick={() => onDrink(drinkId === d.id ? null : d.id)} disabled={disabled} data-drink={d.id} aria-label={d.alcohol ? `${name(d, lang)}. ${t.trayDrinkAlcohol}` : name(d, lang)} className={chip(drinkId === d.id)}>
                {name(d, lang)} · {formatPrice(d.priceUsd)}
              </button>
            ))}
          </div>
          {drinks.some((d) => d.alcohol) && <p className="text-[11px] text-[#5E463E]">{t.trayDrinkAlcohol}</p>}
        </div>
      )}
    </div>
  );
};
