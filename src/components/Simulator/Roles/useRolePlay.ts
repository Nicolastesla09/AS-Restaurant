// The role-play session of the view: who is being asked about, who is played, toasts, speed handling and the log lines.
// The sim does the work; this hook sends commands and turns events into feedback.
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { rolesContent } from '../../../content/index.ts';
import type { MiniPhoenix, SessionKind } from '../../../diorama/index.ts';
import { DEFAULT_SIM_INPUTS } from '../../../sim/scenario.ts';
import type { ControlTarget, PlayerAction, SimEvent, SimSnapshot, StaffId } from '../../../sim/types.ts';
import type { Lang } from '../Hud/text.ts';
import { cardsFor, describeRoleEvent, labelOfTarget, newCardsSummary, panelEntries, rejectText, roleName, roleOf, type RoleCard } from './roleModel.ts';
import { fmt, ROLE_TEXT } from './roleText.ts';
import type { GuestResult } from './ResultCard.tsx';
import type { Toast } from './RoleHud.tsx';

/** Game seconds per real second while playing (the HUD offers 4 / 8 / 15 / pause). */
export const ROLE_DEFAULT_SPEED = 8;
const TOAST_MS = 2600;
const SUMMARY_GAP_MS = 2000;

export interface RolePlayDeps {
  handleRef: MutableRefObject<MiniPhoenix | null>;
  snapshotRef: MutableRefObject<SimSnapshot | null>;
  langRef: MutableRefObject<Lang>;
  sessionRef: MutableRefObject<SessionKind>;
  speedByKind: MutableRefObject<Record<SessionKind, number>>;
  changeSpeed: (v: number) => void;
  pushLog: (...lines: string[]) => void;
  /** Dish a guest asked for, learned from their arrival event. */
  dishOfGuest: (guestId: string) => string | undefined;
  archetypeOf: (guestId: string) => string | undefined;
  /** Enters full screen; called synchronously inside the Yes click. */
  enterFullscreen: () => void;
  assistSec: number;
  /** The role-play speed default (4 in Story mode, 8 otherwise, v6 6.1). */
  roleSpeed?: () => number;
}

export interface Playing {
  target: ControlTarget;
  session: SessionKind;
  prevSpeed: number;
}

export interface Pending {
  /** The character asked about; for a brand-new guest the id is empty until the sim says who it is. */
  target: ControlTarget;
  /** A new guest to create when the player says yes. */
  spawn: 'on_foot' | 'drive_thru' | null;
  opener: HTMLElement | null;
}

const targetOf = (id: string): ControlTarget => (id === 'anh' || id === 'son' ? { kind: 'staff', id: id as StaffId } : { kind: 'guest', id });

export function useRolePlay(deps: RolePlayDeps, snapshot: SimSnapshot | null, lang: Lang) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [playing, setPlaying] = useState<Playing | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [rejected, setRejected] = useState<{ key: number; target: string | null } | null>(null);
  const [result, setResult] = useState<GuestResult | null>(null);
  /** A `drive` was refused because the lane is full: the lane-full card stays until the car moves or leaves. */
  const [laneBlocked, setLaneBlocked] = useState(false);
  const finished = useRef<{ guestId: string; waitSec: number; satisfaction: number } | null>(null);
  const crispOf = useRef<boolean | null>(null);
  const walkedAway = useRef(false);
  const playingRef = useRef<Playing | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  const depsRef = useRef(deps);
  const toastTimer = useRef<number | null>(null);
  const keyN = useRef(0);
  const swapFor = useRef<string | null>(null);
  const crispWatch = useRef(new Map<string, boolean>());
  const cardsRef = useRef<RoleCard[]>([]);
  const lastSummary = useRef(0);
  const dishOf = deps.dishOfGuest;
  const cards = useMemo(() => (snapshot && playing && snapshot.player ? cardsFor(snapshot, lang, { dishOfGuest: dishOf }) : []), [snapshot, playing, lang, dishOf]);
  useEffect(() => {
    if (!playing) return;
    const line = newCardsSummary(cardsRef.current, cards, lang);
    cardsRef.current = cards;
    if (line && performance.now() - lastSummary.current >= SUMMARY_GAP_MS) {
      lastSummary.current = performance.now();
      depsRef.current.pushLog(line);
    }
  }, [cards, playing, lang]);
  useEffect(() => {
    depsRef.current = deps;
  });
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  const showToast = useCallback((text: string, kind: Toast['kind']) => {
    keyN.current += 1;
    setToast({ key: keyN.current, text, kind });
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  }, []);
  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    []
  );

  /** Stops playing: release_control to the session being left, camera back, speed restored. */
  const exit = useCallback((opts: { send?: boolean } = {}) => {
    const p = playingRef.current;
    setResult(null);
    if (!p) return;
    const d = depsRef.current;
    const h = d.handleRef.current;
    playingRef.current = null;
    setPlaying(null);
    if (opts.send !== false) h?.command({ type: 'release_control' });
    h?.endFollow();
    h?.setBurnerRings([]);
    crispWatch.current.clear();
    cardsRef.current = [];
    setLaneBlocked(false);
    finished.current = null;
    walkedAway.current = false;
    crispOf.current = null;
    d.changeSpeed(p.prevSpeed);
  }, []);

  /** The guest's visit is over: the result card appears and the camera stays on the guest until it leaves or the card is closed. */
  const finishGuest = useCallback(() => {
    const p = playingRef.current;
    if (!p) return;
    const d = depsRef.current;
    playingRef.current = null;
    setPlaying(null);
    setLaneBlocked(false);
    const f = finished.current;
    setResult({
      waitSec: f ? f.waitSec : null,
      quoteSec: DEFAULT_SIM_INPUTS.quotedWindowSec,
      satisfaction: f ? f.satisfaction : null,
      crispy: crispOf.current,
      walkedAway: walkedAway.current || !f,
    });
    finished.current = null;
    walkedAway.current = false;
    crispOf.current = null;
    d.changeSpeed(p.prevSpeed);
  }, []);

  /** Closes the result card and returns to the view the player came from. */
  const closeResult = useCallback(() => {
    setResult(null);
    depsRef.current.handleRef.current?.endFollow();
  }, []);

  // the crust flag of the played guest's own dish, for the result card
  useEffect(() => {
    if (!playing || playing.target.kind !== 'guest' || !snapshot) return;
    const g = snapshot.guests.find((x) => x.id === playing.target.id);
    const ticket = g?.ticketId ? snapshot.tickets.find((x) => x.id === g.ticketId) : undefined;
    if (ticket && ticket.crispy !== null) crispOf.current = ticket.crispy;
  }, [snapshot, playing]);

  const ask = useCallback((id: string, opener: HTMLElement | null = null) => {
    const d = depsRef.current;
    const h = d.handleRef.current;
    const snap = d.snapshotRef.current;
    if (!h || !snap) return;
    const target = targetOf(id);
    h.focus(id);
    const next: Pending = { target, spawn: null, opener: opener ?? (document.activeElement as HTMLElement | null) };
    pendingRef.current = next;
    setPending(next);
  }, []);

  /** Khách mới: a guest that does not exist yet. */
  const askNew = useCallback((channel: 'on_foot' | 'drive_thru', opener: HTMLElement | null = null) => {
    const next: Pending = { target: { kind: 'guest', id: '' }, spawn: channel, opener: opener ?? (document.activeElement as HTMLElement | null) };
    pendingRef.current = next;
    setPending(next);
  }, []);

  const cancel = useCallback(() => {
    const d = depsRef.current;
    const p = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    p?.opener?.focus?.();
    if (!playingRef.current && !p?.spawn) d.handleRef.current?.focus(null);
  }, []);

  const confirm = useCallback(
    (fullscreen: boolean) => {
      const d = depsRef.current;
      const h = d.handleRef.current;
      const p = pendingRef.current;
      if (!h || !p) return;
      if (fullscreen) d.enterFullscreen();
      pendingRef.current = null;
      setPending(null);
      setPanelOpen(false);
      const snap = d.snapshotRef.current;
      const lang = d.langRef.current;
      const label = p.spawn ? rolesContent.ui[p.spawn === 'on_foot' ? 'newWalkGuest' : 'newCarGuest'][lang] : snap ? labelOfTarget(snap, p.target, lang) : '';
      const prev = playingRef.current;
      setResult(null);
      if (prev) h.command({ type: 'release_control' });
      h.command({ type: 'set_inputs', inputs: { assistAfterSec: d.assistSec } });
      if (p.spawn) h.command({ type: 'spawn_player_guest', channel: p.spawn });
      else h.command({ type: 'take_control', target: p.target });
      // a new guest is followed as soon as its actor exists (see the retry in the view)
      const ok = p.spawn ? true : h.follow(p.target.id);
      const prevSpeed = prev ? prev.prevSpeed : d.speedByKind.current[d.sessionRef.current];
      if (!prev) d.changeSpeed(d.roleSpeed ? d.roleSpeed() : ROLE_DEFAULT_SPEED);
      const next: Playing = { target: p.target, session: d.sessionRef.current, prevSpeed };
      playingRef.current = next;
      setPlaying(next);
      d.pushLog(fmt(ROLE_TEXT[lang].chose, { label }));
      if (!ok) showToast(ROLE_TEXT[lang].gone, 'bad');
    },
    [showToast]
  );

  const act = useCallback((action: PlayerAction) => {
    const d = depsRef.current;
    const card = cardsRef.current.find((c) => (action.kind === 'cook_step' || action.kind === 'service_step' ? c.ticketId === action.ticketId : false));
    if (action.kind === 'cook_step' && card && card.urgentLeftSec !== null) crispWatch.current.set(action.ticketId, card.urgentLeftSec > 0);
    d.handleRef.current?.command({ type: 'player', action });
  }, []);

  const setAssist = useCallback((sec: number) => {
    depsRef.current.handleRef.current?.command({ type: 'set_inputs', inputs: { assistAfterSec: sec } });
  }, []);

  /** Đổi ca ngay on the not-live front role: the swap runs, then the dialog opens for that person. */
  const swapNow = useCallback((id: string) => {
    swapFor.current = id;
    setPanelOpen(false);
    depsRef.current.handleRef.current?.command({ type: 'rotate_now' });
  }, []);

  /** Events of the session on screen: rejections, assists, crisp results, releases, the swap that was asked for. */
  const onEvents = useCallback(
    (events: SimEvent[], kind: SessionKind) => {
      const d = depsRef.current;
      const lang = d.langRef.current;
      const t = ROLE_TEXT[lang];
      for (const e of events) {
        if (e.type === 'staff_rotated' && swapFor.current) {
          const id = swapFor.current;
          swapFor.current = null;
          if (kind === d.sessionRef.current) ask(id);
        }
        const p = playingRef.current;
        if (!p || p.session !== kind) continue;
        switch (e.type) {
          case 'player_action_rejected': {
            const a = e.action;
            if (a.kind === 'drive' && e.reason === 'busy') setLaneBlocked(true);
            const target = a.kind === 'cook_step' || a.kind === 'service_step' ? a.ticketId : 'guestId' in a ? a.guestId : 'tableId' in a ? a.tableId : null;
            keyN.current += 1;
            setRejected({ key: keyN.current, target });
            showToast(rejectText(e.reason, lang), 'bad');
            break;
          }
          case 'order_mistake':
            showToast(rejectText('wrong_dish', lang), 'bad');
            break;
          case 'control_rejected': {
            showToast(rejectText(e.reason, lang), 'bad');
            exit({ send: false });
            break;
          }
          case 'auto_assist':
            showToast(fmt(rolesContent.ui.assisted[lang], { task: e.ticketId ?? e.task }), 'info');
            break;
          case 'player_action': {
            if (e.action.kind === 'drive') setLaneBlocked(false);
            if (e.action.kind === 'cook_step' && crispWatch.current.has(e.action.ticketId)) {
              const crisp = crispWatch.current.get(e.action.ticketId)!;
              crispWatch.current.delete(e.action.ticketId);
              showToast(crisp ? rolesContent.ui.crispy[lang] : rolesContent.ui.soggy[lang], crisp ? 'good' : 'bad');
              d.pushLog(crisp ? t.crisp : t.soggy);
            }
            break;
          }
          case 'control_taken':
            if (e.target.kind === 'guest' && p.target.kind === 'guest' && p.target.id === '') {
              const next: Playing = { ...p, target: e.target };
              playingRef.current = next;
              setPlaying(next);
            }
            break;
          case 'guest_finished':
            if (p.target.kind === 'guest' && e.guestId === p.target.id) finished.current = { guestId: e.guestId, waitSec: e.waitSec, satisfaction: e.satisfaction };
            break;
          case 'car_balked':
            if (p.target.kind === 'guest' && e.guestId === p.target.id) walkedAway.current = true;
            break;
          case 'staff_rotated':
            if (p.target.kind === 'staff') {
              const snapNow = d.snapshotRef.current;
              const roleNow = snapNow?.staff[p.target.id]?.role ?? null;
              if (roleNow && !swapFor.current) showToast(fmt(t.rotatedTo, { role: roleName(roleNow, lang) }), 'info');
            }
            break;
          case 'control_released':
            if (e.reason === 'guest_done' && p.target.kind === 'guest') finishGuest();
            else if (e.reason !== 'player') exit({ send: false });
            break;
          default:
            break;
        }
      }
    },
    [ask, exit, finishGuest, showToast]
  );

  /** The followed guest left the scene (the camera ended on its own). */
  const onFollowEnd = useCallback(
    (info: { id: string; reason: 'exit' | 'gone' }) => {
      if (info.reason !== 'gone') return;
      const p = playingRef.current;
      if (!p || p.target.kind === 'guest') return; // a guest's visit ends with its own control_released and the result card
      showToast(ROLE_TEXT[depsRef.current.langRef.current].gone, 'info');
      exit();
    },
    [exit, showToast]
  );

  return { panelOpen, setPanelOpen, pending, playing, toast, rejected, result, closeResult, laneBlocked, ask, askNew, cancel, confirm, exit, act, setAssist, swapNow, onEvents, onFollowEnd, cards };
}

export { describeRoleEvent, labelOfTarget, panelEntries, roleOf };
