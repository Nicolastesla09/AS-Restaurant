import React from 'react';
import { Camera, Dumbbell, MoreHorizontal, ScrollText, UserRound, UtensilsCrossed } from 'lucide-react';
import { BTN_PLAIN } from './styles.ts';
import type { HudText, Lang } from './text.ts';

interface TopBarProps {
  t: HudText;
  lang: Lang;
  /** The full screen toggle button (built by the view, which owns the fullscreen state). */
  fsButton: React.ReactNode;
  localTime: string | undefined;
  shopOpen: boolean;
  served: number;
  /** The speed menu shows only after the opening and while nobody is played. */
  showSpeed: boolean;
  speed: number;
  onSpeed: (v: number) => void;
  onToggleLang: () => void;
}

/** Full screen top bar: exit, clock, open chip, served, speed, language (v5 5.1). */
export const FullscreenTopBar: React.FC<TopBarProps> = ({ t, lang, fsButton, localTime, shopOpen, served, showSpeed, speed, onSpeed, onToggleLang }) => (
  <div data-testid="fs-topbar" className="absolute top-0 inset-x-0 z-30 h-12 px-2 flex items-center gap-1.5 bg-[#241916]/85 text-[#FFF4DE] text-sm">
    {fsButton}
    <span aria-label={`${t.clock}: ${localTime ?? '--:--'}`} className="font-bold tabular-nums">
      {localTime ?? '--:--'}
    </span>
    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${shopOpen ? 'bg-[#2E6B3F] text-white' : 'bg-[#5E463E] text-white'}`}>{shopOpen ? t.openChip : t.closedChip}</span>
    <span aria-label={`${t.served}: ${served}`} title={t.served} className="inline-flex items-center gap-1 tabular-nums">
      <UtensilsCrossed className="w-4 h-4" aria-hidden="true" />
      {served}
    </span>
    <span className="flex-1" />
    {showSpeed && (
      <select aria-label={t.speed} value={speed} onChange={(e) => onSpeed(Number(e.target.value))} className="min-h-[44px] rounded-lg border border-[#5E463E]/20 bg-white px-1 text-[#241916]">
        <option value={0}>{t.pause}</option>
        {[...new Set([15, 30, 60, 120, 300, speed])].filter((v) => v > 0).sort((a, b) => a - b).map((v) => (
          <option key={v} value={v}>
            ×{v}
          </option>
        ))}
      </select>
    )}
    <button type="button" onClick={onToggleLang} aria-label={t.toggleLangLabel} className="min-h-[44px] min-w-[44px] rounded-full border border-[#FFF4DE]/40 text-xs font-bold">
      {lang === 'vi' ? 'EN' : 'VI'}
    </button>
  </div>
);

interface BottomBarProps {
  t: HudText;
  ready: boolean;
  unlocked: boolean;
  cameraOpen: boolean;
  rehearsalOpen: boolean;
  logOpen: boolean;
  moreOpen: boolean;
  roleButton?: { label: string; open: boolean; onToggle: () => void };
  onCamera: () => void;
  onRehearsal: () => void;
  onCloseOthers: () => void;
  onLog: () => void;
  onMore: () => void;
}

/** Full screen bottom bar: camera menu, rehearsal, role, log drawer, more (v5 5.1). */
export const FullscreenBottomBar: React.FC<BottomBarProps> = ({ t, ready, unlocked, cameraOpen, rehearsalOpen, logOpen, moreOpen, roleButton, onCamera, onRehearsal, onCloseOthers, onLog, onMore }) => (
  <div data-testid="fs-bottombar" className="absolute bottom-0 inset-x-0 z-40 h-14 px-2 flex items-center justify-center gap-1.5 bg-[#241916]/85">
    <button type="button" onClick={() => { onCamera(); }} aria-expanded={cameraOpen} aria-haspopup="true" className={`${BTN_PLAIN} flex-1 max-w-[180px] justify-center !px-1 !gap-1 !text-[13px] whitespace-nowrap`}>
      <Camera className="w-4 h-4" aria-hidden="true" />
      {t.cameraMenu}
    </button>
    <button type="button" disabled={!ready || !unlocked} onClick={() => onRehearsal()} aria-expanded={rehearsalOpen} aria-controls="rehearsal-region" className={`${BTN_PLAIN} flex-1 max-w-[180px] justify-center !px-1 !gap-1 !text-[13px] whitespace-nowrap`}>
      <Dumbbell className="w-4 h-4" aria-hidden="true" />
      {t.rehearse}
    </button>
    {roleButton && (
      <button type="button" disabled={!ready} onClick={() => { roleButton.onToggle(); onCloseOthers(); }} aria-expanded={roleButton.open} aria-controls="role-region" data-testid="fs-open-role-panel" className={`${BTN_PLAIN} flex-1 max-w-[180px] justify-center !px-1 !gap-1 !text-[13px] whitespace-nowrap`}>
        <UserRound className="w-4 h-4" aria-hidden="true" />
        {roleButton.label}
      </button>
    )}
    <button type="button" onClick={() => { onLog(); }} aria-expanded={logOpen} aria-controls="log-drawer" className={`${BTN_PLAIN} flex-1 max-w-[180px] justify-center !px-1 !gap-1 !text-[13px] whitespace-nowrap`}>
      <ScrollText className="w-4 h-4" aria-hidden="true" />
      {t.logToggle}
    </button>
    <button type="button" onClick={() => { onMore(); }} aria-expanded={moreOpen} aria-controls="more-sheet" className={`${BTN_PLAIN} flex-1 max-w-[180px] justify-center !px-1 !gap-1 !text-[13px] whitespace-nowrap`}>
      <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
      {t.moreMenu}
    </button>
  </div>
);
