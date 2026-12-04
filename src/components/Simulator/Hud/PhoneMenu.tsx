import React, { useEffect, useRef } from 'react';
import { Dumbbell, LogOut, ScrollText, Settings, X } from 'lucide-react';
import { BTN_PLAIN, BTN_PRIMARY } from './styles.ts';
import { CAMERA_ORDER, type CameraButtonKey } from './cameraKeys.ts';
import type { HudText } from './text.ts';

interface PhoneMenuProps {
  t: HudText;
  ready: boolean;
  unlocked: boolean;
  inside: boolean;
  /** Not shown while someone is played (the speed chip is on the screen). */
  speedSelect: React.ReactNode;
  /** Story controls, ticket rail, journal: whatever the normal layout puts in the control bar and the rail. */
  storyControls: React.ReactNode;
  ticketRail: React.ReactNode;
  onCamera: (key: CameraButtonKey) => void;
  onToggleRehearsal: () => void;
  onLog: () => void;
  onSettings: () => void;
  onToggleLang: () => void;
  lang: string;
  onExit: () => void;
  onClose: () => void;
}

/** The ≡ sheet (v6 11.4, 11.6): everything phone mode hides. Every control stays reachable by keyboard and screen reader. */
export const PhoneMenu: React.FC<PhoneMenuProps> = ({ t, ready, unlocked, inside, speedSelect, storyControls, ticketRail, onCamera, onToggleRehearsal, onLog, onSettings, onToggleLang, lang, onExit, onClose }) => {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = [...(ref.current?.querySelectorAll<HTMLElement>('button, select, input, a[href]') ?? [])].filter((x) => !x.hasAttribute('disabled'));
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
      if (before && document.contains(before)) before.focus?.({ preventScroll: true });
    };
  }, [onClose]);
  const done = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <div className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-[#241916]/45" data-testid="phone-menu-scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={t.phone.menuTitle} data-testid="phone-menu" className="w-[min(88%,520px)] max-h-[86%] overflow-auto rounded-2xl border-2 border-[#2B2440]/30 bg-[#FFFDF9] p-3 text-[#241916] shadow-xl">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold">{t.phone.menuTitle}</h3>
          <button ref={closeRef} type="button" aria-label={t.phone.close} onClick={onClose} className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full" data-testid="phone-menu-close">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <div role="group" aria-label={t.cameraMenu} className="mt-1 flex flex-wrap gap-2" data-testid="phone-menu-camera">
          {CAMERA_ORDER.map((key) => (
            <button key={key} type="button" disabled={!ready} onClick={done(() => onCamera(key))} className={BTN_PLAIN} {...(key === 'interior' ? { 'aria-pressed': inside } : {})}>
              {key === 'interior' && inside ? t.buttons.exterior : t.buttons[key]}
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {speedSelect}
          <button type="button" disabled={!ready || !unlocked} onClick={done(onToggleRehearsal)} className={BTN_PLAIN} data-testid="phone-menu-rehearse">
            <Dumbbell className="w-4 h-4" aria-hidden="true" />
            {t.rehearse}
          </button>
          <button type="button" onClick={done(onLog)} className={BTN_PLAIN} data-testid="phone-menu-log">
            <ScrollText className="w-4 h-4" aria-hidden="true" />
            {t.logToggle}
          </button>
          <button type="button" onClick={done(onSettings)} className={BTN_PLAIN} data-testid="open-settings">
            <Settings className="w-4 h-4" aria-hidden="true" />
            {t.settings}
          </button>
          <button type="button" onClick={onToggleLang} aria-label={t.toggleLangLabel} className={BTN_PLAIN}>
            {lang === 'vi' ? 'EN' : 'VI'}
          </button>
        </div>
        {storyControls}
        {ticketRail}
        <div className="mt-3">
          <button type="button" onClick={done(onExit)} className={`${BTN_PRIMARY} w-full justify-center`} data-testid="phone-exit">
            <LogOut className="w-4 h-4" aria-hidden="true" />
            {t.phone.exit}
          </button>
        </div>
      </div>
    </div>
  );
};
