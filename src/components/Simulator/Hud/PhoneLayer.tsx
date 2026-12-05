import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Camera, DoorClosed, DoorOpen, Menu, Pause, Play, UserRound } from 'lucide-react';
import type { PlayerAction, RoleId, SimSnapshot, SnapshotGuest } from '../../../sim/types.ts';
import { carStep, lanePosition, walkChecklist, type WalkStep } from '../Roles/guestModel.ts';
import type { DockAction } from '../Roles/roleModel.ts';
import type { Toast } from '../Roles/RoleHud.tsx';
import { fmt, ROLE_TEXT } from '../Roles/roleText.ts';
import { CAMERA_ORDER, type CameraButtonKey } from './cameraKeys.ts';
import { PhoneButton, PhoneDrawer, PhoneHud } from './PhoneHud.tsx';
import { PhoneDock } from './PhoneDock.tsx';
import { BTN_PLAIN } from './styles.ts';
import type { HudText, Lang } from './text.ts';

const PHONE_SPEEDS = [4, 8, 15] as const;
const LONG_PRESS_MS = 500;
const CYCLE: Array<'center' | 'kitchen' | 'lane'> = ['center', 'kitchen', 'lane'];

const STEP_KEY: Record<WalkStep, 'stepEnter' | 'stepQueue' | 'stepOrder' | 'stepWait' | 'stepSeat' | 'stepEat'> = {
  enter: 'stepEnter',
  queue: 'stepQueue',
  order: 'stepOrder',
  wait: 'stepWait',
  seat: 'stepSeat',
  eat: 'stepEat',
};

/** Tap runs `onTap`; holding for 500 ms runs `onLong` instead (and swallows the click). */
function useLongPress(onTap: () => void, onLong: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return {
    onPointerDown: () => {
      fired.current = false;
      clear();
      timer.current = setTimeout(() => {
        fired.current = true;
        timer.current = null;
        onLong();
      }, LONG_PRESS_MS);
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => {
      if (fired.current) {
        fired.current = false;
        return;
      }
      onTap();
    },
  };
}

interface PhoneLayerProps {
  /** The compact weather chip (v6.1 7.2): icon and temperature, beside the clock chip. */
  weatherChip?: React.ReactNode;
  t: HudText;
  lang: Lang;
  layout: 'landscape' | 'portrait';
  reducedMotion: boolean;
  ready: boolean;
  unlocked: boolean;
  inside: boolean;
  localTime: string | undefined;
  shopOpen: boolean;
  speed: number;
  snapshot: SimSnapshot | null;
  /** The role being played, null in the overview and the interior view. */
  playedRole: RoleId | null;
  playedGuest: SnapshotGuest | undefined;
  roleLabel: string;
  toast: Toast | null;
  rehearsal: boolean;
  dock: readonly DockAction[];
  cardCount: number;
  drawerOpen: boolean;
  drawerTitle: string;
  /** The role HUD (layout 'phone') shown inside the drawer. */
  drawerContent: React.ReactNode;
  /** Table plan etc. rendered under the dock for the owner is part of drawerContent. */
  onDrawer: (open: boolean) => void;
  onMenu: () => void;
  onBack: () => void;
  onSpeed: (v: number) => void;
  onCamera: (key: CameraButtonKey) => void;
  onToggleInterior: () => void;
  onTryRole: () => void;
  onAct: (a: PlayerAction) => void;
  onDock: (a: DockAction) => void;
  onCardsOverflow: () => void;
  /** Dialogs and prompts drawn over the HUD (rotate prompt, chooser, menu). */
  children?: React.ReactNode;
}

/** Fills the corner clusters of the phone HUD for the current view and role (v6 11.5). Bench and moment rows come later. */
export const PhoneLayer: React.FC<PhoneLayerProps> = (p) => {
  const { t, lang, snapshot, playedRole, playedGuest } = p;
  const rt = ROLE_TEXT[lang];
  const playing = playedRole !== null;
  const [camIdx, setCamIdx] = useState(0);
  const [camList, setCamList] = useState(false);
  const lastSpeed = useRef(8);
  useEffect(() => {
    if (p.speed > 0) lastSpeed.current = p.speed;
  }, [p.speed]);

  const cam = useLongPress(
    () => {
      const next = (camIdx + 1) % CYCLE.length;
      setCamIdx(next);
      p.onCamera(CYCLE[next]);
    },
    () => setCamList(true)
  );
  const speedChip = useLongPress(
    () => {
      const i = PHONE_SPEEDS.indexOf(p.speed as (typeof PHONE_SPEEDS)[number]);
      p.onSpeed(PHONE_SPEEDS[i < 0 ? 1 : (i + 1) % PHONE_SPEEDS.length]);
    },
    () => p.onSpeed(p.speed === 0 ? lastSpeed.current : 0)
  );

  const clock = (
    <span aria-label={`${t.clock}: ${p.localTime ?? '--:--'}`} data-testid="phone-clock" className="inline-flex items-center gap-1 rounded-full bg-[#241916]/85 text-[#FFF4DE] px-2 h-8 text-xs font-bold tabular-nums shadow">
      {p.localTime ?? '--:--'}
      <span aria-hidden="true" className={`inline-block w-2.5 h-2.5 rounded-full ${p.shopOpen ? 'bg-[#4CAF6A]' : 'bg-[#B8A79B]'}`} />
      <span className="sr-only">{p.shopOpen ? t.openChip : t.closedChip}</span>
    </span>
  );

  const topLeft = (
    <>
      <PhoneButton label={t.phone.menu} onClick={p.onMenu} testId="phone-menu-button" tone="dark" expanded={false}>
        <Menu className="w-5 h-5" aria-hidden="true" />
      </PhoneButton>
      {playing && (
        <PhoneButton label={t.phone.back} onClick={p.onBack} testId="role-exit" tone="dark">
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </PhoneButton>
      )}
    </>
  );

  // top centre: the role chip (the Story objective chip replaces it in M20) or the guest checklist, then the toast
  let topCenter: React.ReactNode = null;
  if (playing && playedRole === 'guest_walk' && snapshot && playedGuest) {
    const list = walkChecklist(snapshot, playedGuest);
    topCenter = (
      <ol aria-label={rt.checklist} data-testid="phone-checklist" className="flex items-center gap-1 rounded-full bg-[#241916]/85 px-2 h-8">
        {list.steps.map((s) => (
          <li key={s.id} data-state={s.state} aria-current={s.state === 'current' ? 'step' : undefined} className={`w-2.5 h-2.5 rounded-full ${s.state === 'current' ? 'bg-[#FFD27A]' : s.state === 'done' ? 'bg-[#4CAF6A]' : 'bg-[#FFF4DE]/35'}`}>
            <span className="sr-only">{rt[STEP_KEY[s.id]]}</span>
          </li>
        ))}
      </ol>
    );
  } else if (playing && playedRole === 'guest_car' && snapshot && playedGuest) {
    const pos = lanePosition(snapshot, playedGuest);
    topCenter = (
      <span data-testid="role-chip" className="rounded-full bg-[#2B2440]/90 text-[#FFF4DE] px-3 h-8 inline-flex items-center text-xs font-bold truncate max-w-full">
        {pos !== null ? fmt(rt.carChip, { n: pos }) : p.roleLabel}
      </span>
    );
  } else if (playing) {
    topCenter = (
      <span data-testid="role-chip" aria-label={`${rt.roleChip}: ${p.roleLabel}`} className="rounded-full bg-[#2B2440]/90 text-[#FFF4DE] px-3 h-8 inline-flex items-center text-xs font-bold truncate max-w-full">
        {p.roleLabel}
      </span>
    );
  } else if (p.rehearsal) {
    topCenter = (
      <span data-testid="phone-rehearsal-chip" className="rounded-full bg-[#2B2440]/90 text-[#FFF4DE] px-3 h-8 inline-flex items-center text-xs font-bold">
        {t.phone.rehearsalChip}
      </span>
    );
  }
  const toast = p.toast && (
    <p key={p.toast.key} role="status" data-testid="role-toast" data-kind={p.toast.kind} className={`rounded-xl px-3 py-1 text-[13px] font-bold shadow max-w-full truncate ${p.toast.kind === 'bad' ? 'bg-[#8E2A12] text-white' : p.toast.kind === 'good' ? 'bg-[#FFD27A] text-[#2B2440]' : 'bg-[#2B2440]/90 text-[#FFF4DE]'}`}>
      {p.toast.text}
    </p>
  );

  const topRight = playing ? (
    <>
      {p.weatherChip}
      {clock}
      <PhoneButton label={`${t.phone.speedChip}: ${p.speed === 0 ? t.pause : `×${p.speed}`}`} testId="phone-speed" tone="dark" wide {...speedChip}>
        {p.speed === 0 ? t.pause : `×${p.speed}`}
      </PhoneButton>
      <PhoneButton label={p.speed === 0 ? t.phone.resume : t.phone.pause} testId="phone-pause" tone="dark" onClick={() => p.onSpeed(p.speed === 0 ? lastSpeed.current : 0)}>
        {p.speed === 0 ? <Play className="w-4 h-4" aria-hidden="true" /> : <Pause className="w-4 h-4" aria-hidden="true" />}
      </PhoneButton>
    </>
  ) : (
    <>
      {p.weatherChip}
      {clock}
    </>
  );

  // bottom left: thumb dock
  let bottomLeft: React.ReactNode = null;
  let bottomRight: React.ReactNode = null;
  const drawerButton = (
    <PhoneButton label={p.cardCount > 0 ? fmt(t.phone.drawerOpenN, { n: p.cardCount }) : t.phone.drawerOpen} testId="phone-open-drawer" tone="light" wide expanded={p.drawerOpen} onClick={() => p.onDrawer(!p.drawerOpen)}>
      {p.cardCount > 0 ? fmt(t.phone.drawerOpenN, { n: p.cardCount }) : t.phone.drawerOpen}
    </PhoneButton>
  );
  if (!playing) {
    bottomLeft = (
      <PhoneButton label={t.phone.tryRole} testId="phone-try-role" tone="primary" wide disabled={!p.ready || !p.unlocked} onClick={p.onTryRole}>
        <UserRound className="w-4 h-4" aria-hidden="true" />
        {t.phone.tryRole}
      </PhoneButton>
    );
    bottomRight = (
      <>
        {!p.inside && (
          <PhoneButton label={`${t.phone.camera}: ${t.buttons[CYCLE[camIdx]]}`} testId="phone-camera" tone="light" disabled={!p.ready} {...cam}>
            <Camera className="w-5 h-5" aria-hidden="true" />
          </PhoneButton>
        )}
        <PhoneButton label={p.inside ? t.phone.leaveInside : t.phone.enterInside} testId="phone-interior" tone="light" wide disabled={!p.ready} onClick={p.onToggleInterior}>
          {p.inside ? <DoorClosed className="w-4 h-4" aria-hidden="true" /> : <DoorOpen className="w-4 h-4" aria-hidden="true" />}
          {p.inside ? t.phone.leaveInside : t.phone.enterInside}
        </PhoneButton>
      </>
    );
  } else if (playedRole === 'guest_walk' && playedGuest) {
    const eating = playedGuest.phase === 'eating';
    bottomLeft = eating ? (
      <PhoneButton label={rt.leaveShort} testId="phone-guest-leave" tone="primary" wide onClick={() => p.onAct({ kind: 'leave' })}>
        {rt.leaveShort}
      </PhoneButton>
    ) : (
      <PhoneButton label={rt.orderShort} testId="phone-guest-order" tone="primary" wide onClick={() => p.onDrawer(true)}>
        {rt.orderShort}
      </PhoneButton>
    );
    bottomRight = drawerButton;
  } else if (playedRole === 'guest_car' && playedGuest) {
    const atWindow = carStep(playedGuest.carState) === 'window' && !playedGuest.paid;
    bottomLeft = atWindow ? (
      <PhoneButton label={rt.payShort} testId="phone-car-pay" tone="primary" wide onClick={() => p.onDrawer(true)}>
        {rt.payShort}
      </PhoneButton>
    ) : null;
    bottomRight = (
      <>
        {playedGuest.gate && (
          <button type="button" aria-label={playedGuest.gate === 'window' ? rt.driveAway : rt.driveShort} onClick={() => p.onAct({ kind: 'drive' })} data-testid="phone-car-drive" className="pointer-events-auto touch-manipulation min-h-[72px] min-w-[72px] rounded-full bg-[#C24522] text-[#FFFDF9] px-4 text-sm font-bold shadow">
            {playedGuest.gate === 'window' ? rt.driveAway : rt.driveShort} ▶
          </button>
        )}
        {drawerButton}
      </>
    );
  } else {
    bottomLeft = <PhoneDock lang={lang} actions={p.dock} total={p.dock.length} overflowLabel={t.phone.drawerOpen} onAct={p.onDock} onOverflow={() => p.onDrawer(true)} reducedMotion={p.reducedMotion} />;
    bottomRight = drawerButton;
  }

  return (
    <PhoneHud layout={p.layout} topLeft={topLeft} topCenter={<>{topCenter}{toast}</>} topRight={topRight} bottomLeft={bottomLeft} bottomRight={bottomRight}>
      {camList && (
        <div role="group" aria-label={t.phone.cameraList} data-testid="phone-camera-list" className="pointer-events-auto absolute right-2 bottom-16 z-40 w-56 max-h-[calc(100%-4.5rem)] overflow-y-auto rounded-2xl border border-[#5E463E]/20 bg-[#FFFDF9] p-2 flex flex-col gap-1.5" style={{ right: 'max(8px, var(--sa-r))' }}>
          {CAMERA_ORDER.filter((k) => k !== 'interior').map((key) => (
            <button
              key={key}
              type="button"
              disabled={!p.ready}
              onClick={() => {
                setCamList(false);
                p.onCamera(key);
              }}
              className={`${BTN_PLAIN} justify-start`}
            >
              {t.buttons[key]}
            </button>
          ))}
          <button type="button" onClick={() => setCamList(false)} className={`${BTN_PLAIN} justify-start`}>
            {t.phone.close}
          </button>
        </div>
      )}
      {playing && p.drawerOpen && (
        <PhoneDrawer t={t} title={p.drawerTitle} layout={p.layout} onClose={() => p.onDrawer(false)}>
          {p.drawerContent}
        </PhoneDrawer>
      )}
      {p.children}
    </PhoneHud>
  );
};
