import React, { useEffect, useRef, useState } from 'react';
import { Star, X } from 'lucide-react';
import { banhMiContent, gameMenuItems, menuContent } from '../../../content/index.ts';
import { formatPrice } from '../../../diorama/feedback/bubbles.ts';
import { dishIconSvg } from '../../../diorama/feedback/icons.ts';
import type { GameMenuItem } from '../../../sim/menu.ts';
import { menuByClass, signatureItems } from '../Roles/orderTrayModel.ts';
import type { Lang, HudText } from './text.ts';

interface MenuPanelProps {
  open: boolean;
  t: HudText;
  lang: Lang;
  onClose: () => void;
}

const name = (m: GameMenuItem, lang: Lang) => (lang === 'vi' ? m.nameVi : m.nameEn);

/** The Thực đơn panel (v6 2.5): class tabs, house specials first with a star, placeholder prices and the alcohol rule marked. Read only. */
export const MenuPanel: React.FC<MenuPanelProps> = ({ open, t, lang, onClose }) => {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const [tab, setTab] = useState<string>('banh_mi');
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  const classes = menuByClass(gameMenuItems, menuContent);
  const current = classes.find((c) => c.id === tab) ?? classes[0];
  const stars = signatureItems(gameMenuItems);
  const options = banhMiContent.parts.filter((p) => p.id !== 'filling');
  const surcharge = (price: number | undefined) => (price ? `+${formatPrice(price)}` : t.menuFree);
  const chip = (active: boolean) =>
    `min-h-[44px] shrink-0 px-3 rounded-full border text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C24522] ${active ? 'bg-[#2B2440] text-[#FFF4DE] border-[#2B2440]' : 'bg-white text-[#5E463E] border-[#5E463E]/25'}`;
  return (
    <section role="region" aria-labelledby="menu-title" data-testid="menu-panel" className="mx-4 mt-3 rounded-2xl border-2 border-[#2B2440]/25 paper-surface p-4 text-[#241916]">
      <div className="flex items-start justify-between gap-2">
        <h3 id="menu-title" className="font-display text-lg font-bold">
          {t.menuTitle}
        </h3>
        <button ref={closeRef} type="button" onClick={onClose} aria-label={t.menuClose} className="min-h-[44px] min-w-[44px] rounded-xl border border-[#5E463E]/20 bg-white inline-flex items-center justify-center">
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <p className="mt-1 text-xs font-semibold">{t.menuNote}</p>
      <div className="mt-2 rounded-xl bg-[#FFF4DE] p-2" data-testid="menu-signature">
        <h4 className="text-sm font-bold">
          <Star className="inline w-4 h-4 -mt-0.5 mr-1 text-[#B8860B] fill-[#FFD27A]" aria-hidden="true" />
          {t.menuSignature}
        </h4>
        <ul className="mt-1 space-y-1 text-xs">
          {stars.map((m) => (
            <li key={m.id} className="flex justify-between gap-3" data-dish={m.id}>
              <span>{name(m, lang)}</span>
              <span className="font-semibold tabular-nums">{formatPrice(m.priceUsd)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div role="group" aria-label={t.menuTabs} className="mt-2 flex gap-1.5 overflow-x-auto pb-1" data-testid="menu-tabs">
        {classes.map((c) => (
          <button key={c.id} type="button" aria-pressed={current.id === c.id} onClick={() => setTab(c.id)} data-tab={c.id} className={chip(current.id === c.id)}>
            {lang === 'vi' ? c.vi : c.en}
          </button>
        ))}
      </div>
      <div className="max-h-72 overflow-auto" tabIndex={0} role="group" aria-label={lang === 'vi' ? current.vi : current.en}>
        <ul className="mt-1 space-y-1.5 text-xs" data-testid="menu-items">
          {current.items.map((m) => (
            <li key={m.id} className="flex items-start gap-2" data-dish={m.id} data-signature={m.signature ? 'true' : undefined}>
              <span className="w-6 h-6 shrink-0 text-[#5E463E]" aria-hidden="true" dangerouslySetInnerHTML={{ __html: dishIconSvg(m.id) }} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  {m.signature && <Star className="inline w-3.5 h-3.5 -mt-0.5 mr-0.5 text-[#B8860B] fill-[#FFD27A]" aria-label={t.menuSignature} />}
                  {name(m, lang)}
                </span>
                <span className="block text-[11px] text-[#5E463E]" lang={lang === 'vi' ? 'en' : 'vi'}>
                  {lang === 'vi' ? m.nameEn : m.nameVi}
                </span>
                {m.alcohol && <span className="block text-[11px] font-semibold text-[#7A4B00]">{t.menuAlcohol}</span>}
              </span>
              <span className="text-right shrink-0">
                <span className="block font-semibold tabular-nums">{formatPrice(m.priceUsd)}</span>
                {m.placeholder && <span className="block text-[10px] text-[#8A5A1E]">{t.menuPlaceholder}</span>}
              </span>
            </li>
          ))}
        </ul>
        {current.id === 'banh_mi' && (
          <div className="mt-3 rounded-xl border border-[#5E463E]/20 bg-white/70 p-2" data-testid="menu-options">
            <h4 className="text-sm font-bold">{t.menuOptionsTitle}</h4>
            <p className="text-[11px] text-[#5E463E]">{t.menuOptionsNote}</p>
            <ul className="mt-1 space-y-0.5 text-xs">
              <li className="flex justify-between gap-3">
                <span>{lang === 'vi' ? banhMiContent.breads.big.vi : banhMiContent.breads.big.en}</span>
                <span className="font-semibold tabular-nums">{surcharge(banhMiContent.breads.big.priceAdd)}</span>
              </li>
              {options.filter((p) => p.id !== 'bread').map((p) => {
                const label = lang === 'vi' ? p.vi : p.en;
                return (
                  <li key={p.id} className="flex justify-between gap-3">
                    <span>{Array.isArray(label) ? label.join(' · ') : label}</span>
                    <span className="font-semibold tabular-nums">{surcharge(p.priceAdd)}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
};
