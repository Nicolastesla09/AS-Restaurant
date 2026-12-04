import React, { useEffect, useRef } from 'react';
import { RotateCw } from 'lucide-react';
import { BTN_PLAIN, BTN_PRIMARY } from './styles.ts';
import type { HudText } from './text.ts';

interface RotatePromptProps {
  t: HudText;
  reducedMotion: boolean;
  onRotateForMe: () => void;
  onPlayUpright: () => void;
}

/**
 * v6 11.3 step 3: shown while a phone in phone mode is upright and the orientation lock was refused. Non-blocking (the scene
 * and ≡ stay reachable), the icon is static in reduced motion. The parent hides it when the phone turns landscape.
 */
export const RotatePrompt: React.FC<RotatePromptProps> = ({ t, reducedMotion, onRotateForMe, onPlayUpright }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const firstRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    firstRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = [...(ref.current?.querySelectorAll<HTMLElement>('button') ?? [])];
      if (items.length === 0) return;
      const active = document.activeElement;
      if (e.shiftKey && active === items[0]) {
        e.preventDefault();
        items[items.length - 1].focus();
      } else if (!e.shiftKey && active === items[items.length - 1]) {
        e.preventDefault();
        items[0].focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      if (before && document.contains(before)) before.focus?.();
    };
  }, []);
  return (
    <div ref={ref} role="dialog" aria-modal="false" aria-labelledby="rotate-title" data-testid="rotate-prompt" className="absolute left-1/2 top-1/2 z-50 w-[min(86%,360px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border-2 border-[#2B2440]/30 bg-[#FFFDF9] p-4 text-center text-[#241916] shadow-xl pointer-events-auto">
      <RotateCw className={`mx-auto w-10 h-10 ${reducedMotion ? '' : 'mp-rotate-icon'}`} aria-hidden="true" data-testid="rotate-icon" />
      <h3 id="rotate-title" className="mt-2 font-display text-lg font-bold">
        {t.phone.rotateTitle}
      </h3>
      <div className="mt-3 flex flex-col gap-2">
        <button ref={firstRef} type="button" onClick={onRotateForMe} className={`${BTN_PRIMARY} justify-center`} data-testid="rotate-for-me">
          {t.phone.rotateForMe}
        </button>
        <button type="button" onClick={onPlayUpright} className={`${BTN_PLAIN} justify-center`} data-testid="play-upright">
          {t.phone.playUpright}
        </button>
      </div>
    </div>
  );
};
