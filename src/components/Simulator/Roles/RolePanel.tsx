import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { rolesContent } from '../../../content/index.ts';
import { BTN_PLAIN } from '../Hud/styles.ts';
import type { Lang } from '../Hud/text.ts';
import type { PanelEntries } from './roleModel.ts';
import { fmt, ROLE_TEXT } from './roleText.ts';

interface RolePanelProps {
  lang: Lang;
  entries: PanelEntries;
  onPick: (id: string, opener: HTMLElement | null) => void;
  onPickNew: (channel: 'on_foot' | 'drive_thru', opener: HTMLElement | null) => void;
  onSwapNow: (id: string) => void;
  onClose: () => void;
}

/** The accessible equivalent of tapping a character: staff with live labels, the not-live front role, up to 8 guests. */
export const RolePanel: React.FC<RolePanelProps> = ({ lang, entries, onPick, onPickNew, onSwapNow, onClose }) => {
  const t = ROLE_TEXT[lang];
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    closeRef.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[data-testid="try-role-dialog"]')) onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <section role="region" aria-labelledby="role-panel-title" data-testid="role-panel" className="mx-4 mt-3 rounded-2xl border-2 border-[#2B2440]/25 paper-surface p-4 text-[#241916]">
      <div className="flex items-start justify-between gap-2">
        <h3 id="role-panel-title" className="font-display text-lg font-bold">
          {t.panelTitle}
        </h3>
        <button ref={closeRef} type="button" onClick={onClose} aria-label={t.panelClose} className="min-h-[44px] min-w-[44px] rounded-xl border border-[#5E463E]/20 bg-white inline-flex items-center justify-center">
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <p className="mt-1 text-xs text-[#5E463E]">{t.panelHint}</p>

      <h4 className="mt-3 text-xs font-bold uppercase tracking-wider text-[#5E463E]">{t.panelStaff}</h4>
      <ul className="mt-1 flex flex-col gap-2">
        {entries.staff.map((e) => (
          <li key={e.id}>
            <button type="button" onClick={(ev) => onPick(e.id, ev.currentTarget)} className={`${BTN_PLAIN} w-full justify-start`} data-testid={`role-pick-${e.id}`}>
              {e.label}
            </button>
          </li>
        ))}
        {entries.notLive && (
          <li className="rounded-xl border border-dashed border-[#5E463E]/40 p-2 flex flex-wrap items-center gap-2" data-testid="role-not-live">
            <span className="text-sm font-semibold flex-1 min-w-[10rem]">
              {entries.notLive.label}
              {entries.notLive.swap?.time && <span className="block text-xs font-normal text-[#5E463E]">{fmt(t.swapAt, { time: entries.notLive.swap.time })}</span>}
            </span>
            <button type="button" onClick={() => onSwapNow(entries.notLive!.id)} className={BTN_PLAIN} data-testid="role-swap-now">
              {rolesContent.ui.rotateNow[lang]}
            </button>
          </li>
        )}
      </ul>

      <h4 className="mt-3 text-xs font-bold uppercase tracking-wider text-[#5E463E]">{t.panelGuests}</h4>
      <ul className="mt-1 flex flex-col gap-2" data-testid="role-new-guests">
        {entries.newGuests.map((n) => (
          <li key={n.channel}>
            <button type="button" onClick={(ev) => onPickNew(n.channel, ev.currentTarget)} className={`${BTN_PLAIN} w-full justify-start`} data-testid={`role-new-${n.channel}`}>
              {n.label}
            </button>
          </li>
        ))}
      </ul>
      {entries.guests.length === 0 ? (
        <p className="mt-1 text-sm text-[#5E463E]">{t.panelNone}</p>
      ) : (
        <ul className="mt-1 flex flex-col gap-2" data-testid="role-guests">
          {entries.guests.map((g) => (
            <li key={g.id}>
              <button type="button" onClick={(ev) => onPick(g.id, ev.currentTarget)} className={`${BTN_PLAIN} w-full justify-start`} data-testid={`role-pick-${g.id}`}>
                {g.label} <span className="font-normal">· {g.status}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
