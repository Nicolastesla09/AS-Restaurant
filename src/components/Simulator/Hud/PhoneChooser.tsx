import React, { useEffect, useRef } from 'react';
import { Smartphone } from 'lucide-react';
import { BTN_PLAIN, BTN_PRIMARY } from './styles.ts';
import type { HudText } from './text.ts';

interface PhoneChooserProps {
  t: HudText;
  /** Called synchronously inside the click: the fullscreen request needs the user activation. */
  onYes: () => void;
  onNo: () => void;
}

/** First visit on a phone-like device (v6 11.2): phone mode or the normal view. Focus is trapped; Escape keeps the normal view. */
export const PhoneChooser: React.FC<PhoneChooserProps> = ({ t, onYes, onNo }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const yesRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    yesRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onNo();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = [...(ref.current?.querySelectorAll<HTMLElement>('button') ?? [])];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      } else if (!ref.current?.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      if (before && document.contains(before)) before.focus?.();
    };
  }, [onNo]);
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#241916]/55 p-3" data-testid="phone-chooser-scrim">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="phone-chooser-title" data-testid="phone-chooser" className="w-full max-w-[420px] max-h-[86%] overflow-auto rounded-2xl border-2 border-[#2B2440]/30 bg-[#FFFDF9] p-4 text-[#241916] shadow-xl">
        <h3 id="phone-chooser-title" className="font-display text-lg font-bold">
          {t.phone.chooserTitle}
        </h3>
        <div className="mt-3 flex flex-col gap-2">
          <button ref={yesRef} type="button" onClick={onYes} className={`${BTN_PRIMARY} justify-center text-base`} data-testid="phone-chooser-yes">
            <Smartphone className="w-5 h-5" aria-hidden="true" />
            {t.phone.chooserYes}
          </button>
          <button type="button" onClick={onNo} className={`${BTN_PLAIN} justify-center`} data-testid="phone-chooser-no">
            {t.phone.chooserNo}
          </button>
        </div>
        <p className="mt-2 text-xs text-[#5E463E]">{t.phone.chooserNote}</p>
      </div>
    </div>
  );
};

interface TapToPlayProps {
  t: HudText;
  onTap: () => void;
}

/** A saved phone-mode choice on a later visit: one line, and its tap enters full screen (it needs a user gesture). */
export const TapToPlay: React.FC<TapToPlayProps> = ({ t, onTap }) => {
  const ref = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <button ref={ref} type="button" onClick={onTap} data-testid="phone-tap-to-play" className="fixed inset-0 z-[70] flex items-center justify-center bg-[#241916]/45 text-[#FFF4DE] text-lg font-bold">
      <span className="rounded-full bg-[#241916]/85 px-5 py-3">{t.phone.tapToPlay}</span>
    </button>
  );
};
