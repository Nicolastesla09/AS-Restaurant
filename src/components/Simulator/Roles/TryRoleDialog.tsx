import React, { useEffect, useRef, useState } from 'react';
import { rolesContent } from '../../../content/index.ts';
import type { RoleId } from '../../../sim/types.ts';
import { BTN_PLAIN, BTN_PRIMARY } from '../Hud/styles.ts';
import type { Lang } from '../Hud/text.ts';
import { roleDescription } from './roleModel.ts';
import { ROLE_TEXT } from './roleText.ts';

interface TryRoleDialogProps {
  lang: Lang;
  /** The label of the character: "Son · Thu ngân". */
  label: string;
  role: RoleId;
  /** Guest roles arrive in M15: until then the dialog only offers to close. */
  guestSoon: boolean;
  /** Narrow screens offer the full-screen checkbox (checked by default). */
  offerFullscreen: boolean;
  /** Called inside the click so the Fullscreen API still has user activation. */
  onYes: (fullscreen: boolean) => void;
  onNo: () => void;
}

const other = (lang: Lang): Lang => (lang === 'vi' ? 'en' : 'vi');

/** "Bạn có muốn thử vai này không?" (v5 8.6): modal, focus trap, Escape = No, focus returns to the opener (done by the caller). */
export const TryRoleDialog: React.FC<TryRoleDialogProps> = ({ lang, label, role, guestSoon, offerFullscreen, onYes, onNo }) => {
  const t = ROLE_TEXT[lang];
  const ui = rolesContent.ui;
  const primaryRef = useRef<HTMLButtonElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [fullscreen, setFullscreen] = useState(true);
  useEffect(() => {
    primaryRef.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onNo();
        return;
      }
      if (e.key !== 'Tab') return;
      const nodes = [...(boxRef.current?.querySelectorAll<HTMLElement>('button, input, [href], select, [tabindex]:not([tabindex="-1"])') ?? [])].filter((n) => !n.hasAttribute('disabled'));
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !boxRef.current?.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !boxRef.current?.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onNo]);
  const o = other(lang);
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[#241916]/55 p-3" data-testid="try-role-backdrop">
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="try-role-title"
        aria-describedby="try-role-body"
        data-testid="try-role-dialog"
        className="w-full max-w-sm rounded-2xl border-2 border-[#2B2440]/30 bg-[#FFFDF9] p-4 text-[#241916] shadow-xl"
      >
        <h3 id="try-role-title" className="font-display text-xl font-bold">
          {label}
        </h3>
        <div id="try-role-body" className="mt-2 space-y-2">
          {guestSoon ? (
            <>
              <p className="text-base font-semibold">{t.guestSoon}</p>
              <p className="text-sm text-[#5E463E]">{t.guestSoonBody}</p>
            </>
          ) : (
            <>
              <p className="text-base font-semibold" lang={lang}>
                {ui.tryRole[lang]}
              </p>
              <p className="text-sm text-[#5E463E]" lang={o}>
                {ui.tryRole[o]}
              </p>
              <p className="text-sm">{roleDescription(role, lang)}</p>
              <p className="text-xs text-[#5E463E]">{ui.assistHint[lang]}</p>
            </>
          )}
        </div>
        {!guestSoon && offerFullscreen && (
          <label className="mt-3 flex items-center gap-3 min-h-[44px] text-sm font-semibold">
            <input type="checkbox" className="w-5 h-5" checked={fullscreen} onChange={(e) => setFullscreen(e.target.checked)} data-testid="try-role-fullscreen" />
            {t.fullscreenCheck}
          </label>
        )}
        <div className="mt-3 flex flex-wrap gap-2 justify-end">
          {guestSoon ? (
            <button ref={primaryRef} type="button" onClick={onNo} className={BTN_PRIMARY} data-testid="try-role-no">
              {t.dialogClose}
            </button>
          ) : (
            <>
              <button type="button" onClick={onNo} className={BTN_PLAIN} data-testid="try-role-no">
                {ui.tryNo[lang]}
                <span className="font-normal text-xs" lang={o}>
                  · {ui.tryNo[o]}
                </span>
              </button>
              <button ref={primaryRef} type="button" onClick={() => onYes(offerFullscreen && fullscreen)} className={BTN_PRIMARY} data-testid="try-role-yes">
                {ui.tryYes[lang]}
                <span className="font-normal text-xs" lang={o}>
                  · {ui.tryYes[o]}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
