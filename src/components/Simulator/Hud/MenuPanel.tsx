import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { MENU_CATEGORY_LABELS, MENU_ITEMS } from '../../../data/menuData.ts';
import { formatPrice } from '../../../diorama/feedback/bubbles.ts';
import type { Lang, HudText } from './text.ts';

interface MenuPanelProps {
  open: boolean;
  t: HudText;
  lang: Lang;
  onClose: () => void;
}

/** The menu board of the dining room as a read-only list (opened from the board itself or the camera menu). */
export const MenuPanel: React.FC<MenuPanelProps> = ({ open, t, lang, onClose }) => {
  const closeRef = useRef<HTMLButtonElement | null>(null);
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
  const categories = [...new Set(MENU_ITEMS.map((m) => m.category))];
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
      <div className="max-h-72 overflow-auto" tabIndex={0} role="group" aria-label={t.menuTitle}>
        {categories.map((c) => (
          <div key={c}>
            <h4 className="mt-3 text-sm font-bold">{MENU_CATEGORY_LABELS[c]?.title ?? c}</h4>
            <ul className="mt-1 space-y-1 text-xs">
              {MENU_ITEMS.filter((m) => m.category === c).map((m) => (
                <li key={m.id} className="flex justify-between gap-3">
                  <span>{lang === 'vi' ? m.nameVi : m.nameEn}</span>
                  <span className="font-semibold tabular-nums">{formatPrice(m.price)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
};
