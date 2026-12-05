import React from 'react';
import { Lightbulb, X } from 'lucide-react';
import { STORY, type GuidanceView } from './useGuidance.ts';

interface Props {
  lang: 'vi' | 'en';
  view: GuidanceView;
  phone: boolean;
  onDismiss: () => void;
}

/** The objective chip and the hint toast: small, dismissible, aria-hidden for the glow (the text itself is read through the log). */
export const StoryOverlay: React.FC<Props> = ({ lang, view, phone, onDismiss }) => {
  const o = view.objective;
  if (!o && !view.toast) return null;
  const text = view.chapterDone ? STORY.texts.chapterDone[lang] : o?.text[lang];
  return (
    <div
      className={`absolute z-20 flex flex-col gap-1 pointer-events-none ${phone ? 'bottom-2 left-[128px] max-w-[36%] items-start' : 'top-14 left-1/2 -translate-x-1/2 max-w-[70%] items-center'}`}
      data-testid="story-overlay"
    >
      {text && (
        <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-[#1E1633] text-white border border-[#FFD27A] pl-2 pr-1 py-0.5 text-[11px] sm:text-xs font-semibold shadow" data-testid="story-objective" data-objective={o?.id ?? 'done'}>
          <Lightbulb size={12} aria-hidden="true" className="shrink-0 text-[#FFD27A]" />
          <span className="truncate" title={text}>{text}</span>
          {view.assisted && <span className="hidden sm:inline text-[#FFD27A]">· {STORY.texts.nextTime[lang]}</span>}
        </div>
      )}
      {view.toast && (
        <div key={view.toast.key} className="pointer-events-auto flex items-start gap-1 rounded-xl bg-[#FFF8EC] text-[#2A1C00] border-2 border-[#B8860B] px-2 py-1 text-xs font-semibold shadow" role="status" data-testid="story-hint">
          <span>{view.toast.text[lang]}</span>
          <button type="button" onClick={onDismiss} aria-label={STORY.texts.skip[lang]} className="min-h-[24px] min-w-[24px] flex items-center justify-center rounded-full" data-testid="story-hint-dismiss">
            <X size={12} aria-hidden="true" />
          </button>
        </div>
      )}
      {view.note && !view.toast && (
        <div className="rounded-lg bg-[#2A1C00] text-[#FFE9B0] px-2 py-0.5 text-[11px]" data-testid="story-note">
          {view.note[lang]}
        </div>
      )}
    </div>
  );
};
