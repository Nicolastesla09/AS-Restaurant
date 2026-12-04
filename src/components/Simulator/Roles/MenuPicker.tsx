import React from 'react';
import { MENU_ITEMS } from '../../../data/menuData.ts';
import { recipesContent } from '../../../content/index.ts';
import { formatPrice } from '../../../diorama/feedback/bubbles.ts';
import { dishIconSvg } from '../../../diorama/feedback/icons.ts';
import type { Lang } from '../Hud/text.ts';
import { ROLE_TEXT } from './roleText.ts';

interface MenuPickerProps {
  lang: Lang;
  selected: string | null;
  onPick: (dishId: string) => void;
  disabled?: boolean;
}

/** The dishes that have a recipe (the four the kitchen can cook): icon, both names, price. */
export const MenuPicker: React.FC<MenuPickerProps> = ({ lang, selected, onPick, disabled }) => {
  const items = MENU_ITEMS.filter((m) => recipesContent.dishes[m.id]);
  return (
    <ul className="grid grid-cols-2 gap-2" aria-label={ROLE_TEXT[lang].pickDish} data-testid="menu-picker">
      {items.map((m) => (
        <li key={m.id}>
          <button
            type="button"
            disabled={disabled}
            aria-pressed={selected === m.id}
            onClick={() => onPick(m.id)}
            data-dish={m.id}
            className={`w-full min-h-[56px] rounded-xl border-2 px-2 py-1 text-left flex items-center gap-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C24522] disabled:opacity-50 ${selected === m.id ? 'border-[#C24522] bg-[#FFE9D6]' : 'border-[#5E463E]/25 bg-white'}`}
          >
            <span className="w-7 h-7 shrink-0 text-[#5E463E]" aria-hidden="true" dangerouslySetInnerHTML={{ __html: dishIconSvg(m.id) }} />
            <span className="min-w-0">
              <span className="block text-sm font-bold leading-tight">{lang === 'vi' ? m.nameVi : m.nameEn}</span>
              <span className="block text-[11px] text-[#5E463E] leading-tight" lang={lang === 'vi' ? 'en' : 'vi'}>
                {lang === 'vi' ? m.nameEn : m.nameVi}
              </span>
              <span className="block text-xs font-semibold tabular-nums">{formatPrice(m.price)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
};
