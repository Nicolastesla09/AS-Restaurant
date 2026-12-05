import React from 'react';
import type { HudText } from './text.ts';

interface SceneHeaderProps {
  t: HudText;
  onToggleLang: () => void;
  /** Extra controls placed before the language toggle (the full-screen button). */
  actions?: React.ReactNode;
}

/** Controls bar of the Mini Phoenix view (full screen and language toggle). The title and subtitle were removed at Son's request; the scene's name stays in the canvas aria-label. */
export const SceneHeader: React.FC<SceneHeaderProps> = ({ t, onToggleLang, actions }) => (
  <header className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 px-4 py-2 border-b border-[#5E463E]/15">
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
