import React, { useState } from 'react';
import { Lightbulb, X } from 'lucide-react';
import { STORY, type GuidanceView } from './useGuidance.ts';

interface Props {
  lang: 'vi' | 'en';
  view: GuidanceView;
  phone: boolean;
  /** A moment card is up on a phone: the hints give way to it (they have their own guidance there). */
  hidden?: boolean;
  /** Phone walk-in guest: the six checklist steps as dots instead of the chip (the chip text opens on tap). */
  dots?: { id: string; state: 'done' | 'current' | 'todo' }[];
  dotsLabel?: string;
  onDismiss: () => void;
}

/** The objective chip and the hint toast: small, dismissible, aria-hidden for the glow (the text itself is read through the log). */
export const StoryOverlay: React.FC<Props> = ({ lang, view, phone, hidden, dots, dotsLabel, onDismiss }) => {
  const [open, setOpen] = useState(false);
  const o = view.objective;
  if (hidden || (!o && !view.toast && !dots)) return null;
  const text = view.chapterDone ? STORY.texts.chapterDone[lang] : o?.text[lang];
  return (
    <div
      className={`absolute z-20 flex flex-col gap-1 pointer-events-none ${phone ? 'bottom-2 left-[128px] max-w-[36%] items-start' : 'top-14 left-1/2 -translate-x-1/2 max-w-[70%] items-center'}`}
      data-testid="story-overlay"
    >
      {dots && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={`${dotsLabel ?? ''}: ${dots.filter((d) => d.state === 'done').length}/${dots.length}`}
          className="pointer-events-auto flex items-center gap-1 rounded-full bg-[#1E1633]/90 border border-[#FFD27A] px-2 py-1.5 min-h-[24px]"
          data-testid="story-dots"
        >
          {dots.map((d) => (
            <span key={d.id} data-state={d.state} aria-hidden="true" className={`h-2 w-2 rounded-full border border-[#FFD27A] ${d.state === 'todo' ? '' : d.state === 'current' ? 'bg-[#FFD27A] scale-125' : 'bg-[#FFD27A]/60'}`} />
          ))}
        </button>
      )}
      {text && (!dots || open) && (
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
