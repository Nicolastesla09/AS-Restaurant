import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { JournalEntry } from '../../../story/journal.ts';
import { archetypeName, dishName } from '../activityLog.ts';
import type { HudText, Lang } from './text.ts';

interface JournalPanelProps {
  open: boolean;
  entries: readonly JournalEntry[];
  persisted: boolean;
  lang: Lang;
  t: HudText;
  onClose: () => void;
}

/** Lời khen: the compliments guests said to Anh, newest first. A keepsake kept per device, not live data. */
export const JournalPanel: React.FC<JournalPanelProps> = ({ open, entries, persisted, lang, t, onClose }) => {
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
  const list = [...entries].reverse();
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="journal-title"
      data-testid="journal-panel"
      className="mx-4 mb-3 rounded-2xl border-2 border-[#C24522]/30 paper-surface p-4 text-[#241916]"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 id="journal-title" className="font-display text-lg font-bold">
            {t.journalTitle} <span className="text-sm font-semibold text-[#C24522]">· {t.journalOf(entries.length)}</span>
          </h3>
          <p className="text-xs text-[#5E463E]">{t.journalIntro}</p>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={t.journalClose}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-[#F3EAE0] text-[#5E463E]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {!persisted && <p className="mt-1 text-xs text-[#9A5714]">{t.journalNoStorage}</p>}
      {list.length === 0 ? (
        <p className="mt-3 text-sm text-[#5E463E]">{t.journalEmpty}</p>
      ) : (
        <ul className="mt-3 space-y-2 max-h-64 overflow-y-auto pr-1">
          {list.map((e) => (
            <li key={e.id} className="rounded-xl bg-[#FFF4DE] border border-[#E5D9CC] px-3 py-2">
              <p lang={e.lang === 'en' ? 'en' : 'vi'} className="text-sm font-semibold">
                “{e.text}”
              </p>
              <p className="text-[11px] text-[#5E463E] tabular-nums">
                {e.localTime} · {e.guest ? archetypeName(e.guest, lang) : ''}
                {e.dishId ? ` · ${dishName(e.dishId, lang)}` : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
