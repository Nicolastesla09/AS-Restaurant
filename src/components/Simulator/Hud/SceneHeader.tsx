import React from 'react';
import type { HudText } from './text.ts';

interface SceneHeaderProps {
  t: HudText;
  onToggleLang: () => void;
  /** Extra controls placed before the language toggle (the full-screen button). */
  actions?: React.ReactNode;
}

/** Title, subtitle and language toggle of the Mini Phoenix view. */
export const SceneHeader: React.FC<SceneHeaderProps> = ({ t, onToggleLang, actions }) => (
  <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 border-b border-[#5E463E]/15">
    <div className="min-w-[12rem] flex-1">
      <h2 className="font-display text-lg font-bold text-[#241916]">{t.title}</h2>
      <p className="text-xs text-[#5E463E]">{t.subtitle}</p>
    </div>
    <div className="flex items-center gap-2 shrink-0">
      {actions}
      <button
        type="button"
        onClick={onToggleLang}
        aria-label={t.toggleLangLabel}
        className="min-h-[44px] px-3 rounded-full border border-[#C24522]/30 text-sm font-semibold text-[#C24522]"
      >
        {t.toggleLang}
      </button>
    </div>
  </header>
);
