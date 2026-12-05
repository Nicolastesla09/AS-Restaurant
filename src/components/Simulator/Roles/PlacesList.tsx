import React, { useEffect, useRef } from 'react';
import { Footprints } from 'lucide-react';
import { BTN_PLAIN } from '../Hud/styles.ts';
import type { Lang } from '../Hud/text.ts';
import { ROLE_TEXT } from './roleText.ts';
import type { Place } from './placesModel.ts';

interface Props {
  lang: Lang;
  places: Place[];
  open: boolean;
  onOpen: (open: boolean) => void;
  onGo: (place: Place) => void;
}

/** Đi tới… (v6 7.4): the keyboard and screen-reader way to walk somewhere; the same `move_to` as tapping the floor. Key G opens it. */
export const PlacesList: React.FC<Props> = ({ lang, places, open, onOpen, onGo }) => {
  const t = ROLE_TEXT[lang];
  const btn = useRef<HTMLButtonElement | null>(null);
  const first = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (open) first.current?.focus();
  }, [open]);
  if (places.length === 0) return null;
  const close = () => {
    onOpen(false);
    btn.current?.focus();
  };
  return (
    <div className="relative px-3 pt-2" data-testid="places">
      <button ref={btn} type="button" aria-expanded={open} aria-haspopup="true" aria-keyshortcuts="G" onClick={() => onOpen(!open)} className={`${BTN_PLAIN} min-h-[44px] gap-1`} data-testid="places-open">
        <Footprints className="w-4 h-4" aria-hidden="true" />
        {t.placesBtn}
        <kbd className="hidden sm:inline text-[10px] opacity-60">G</kbd>
      </button>
      {open && (
        <div
          role="group"
          aria-label={t.placesTitle}
          className="mt-1 flex flex-wrap gap-1 rounded-xl border border-[#5E463E]/25 bg-white p-2"
          data-testid="places-list"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              close();
            }
          }}
        >
          {places.map((p, i) => (
            <button
              key={p.id}
              ref={i === 0 ? first : undefined}
              type="button"
              onClick={() => {
                onGo(p);
                close();
              }}
              className={`${BTN_PLAIN} min-h-[44px]`}
              data-testid={`place-${p.id}`}
            >
              {p.label}
            </button>
          ))}
          <button type="button" onClick={close} className={`${BTN_PLAIN} min-h-[44px] opacity-80`} data-testid="places-close">
            {t.placesClose}
          </button>
        </div>
      )}
    </div>
  );
};
