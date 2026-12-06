import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DoorOpen, Flame, Settings, Smartphone } from 'lucide-react';
import { coupleContent, dialogueContent, recipesContent, rolesContent, staffContent } from '../../content/index.ts';
import { staffLabels } from '../../diorama/labels.ts';
import { deviceHints, isPhoneLike } from '../../diorama/quality.ts';
import { createMiniPhoenix, type HotspotId, type MiniPhoenix, type PresetName, type SceneStatus, type SessionKind, type SessionSpec } from '../../diorama/index.ts';
import type { CommandLogEntry } from '../../sim/replay.ts';
import type { PhoenixDate } from '../../diorama/sky.ts';
import { applyRecipeEdits, defaultForm, formToInputs, newSeed, rehearsalPhase, sanitizeForm, type RecipeEdits, type RehearsalForm } from '../../rehearsal/form.ts';
import { isPerfectRush, prepHandoff, type PrepHandoff } from '../../rehearsal/report.ts';
import { runRehearsalReport } from '../../rehearsal/run.ts';
import { cueFor, CueGate } from '../../services/sceneAudio.ts';
import { soundService } from '../../services/soundService.ts';
import { DEFAULT_SIM_INPUTS } from '../../sim/scenario.ts';
import { ambientInputs } from '../../story/ambient.ts';
import type { RoleId, SimEvent, SimReport, SimSnapshot, StaffId } from '../../sim/types.ts';
import { createStoryController, type StoryController } from '../../story/controller.ts';
import { readFirstVisit } from '../../story/firstVisit.ts';
import {
  afterOpeningInputs,
  openingConfigFromRecipes,
  openingModeFor,
  openingSessionInputs,
  type OpeningEffect,
  type OpeningState,
} from '../../story/opening.ts';
import { ApologyModal } from './ApologyModal.tsx';
import { archetypeName, describeEvent, railTickets, roleName } from './activityLog.ts';
import { FirstTicketModal } from './FirstTicketModal.tsx';
import { enterFullscreen, exitFullscreen, onFullscreenChange, type FullscreenMode } from './fullscreen.ts';
import { ActivityLog } from './Hud/ActivityLog.tsx';
import { CameraBar } from './Hud/CameraBar.tsx';
import { CAMERA_ORDER, type CameraButtonKey } from './Hud/cameraKeys.ts';
import { ClockBar } from './Hud/ClockBar.tsx';
import { WeatherChip } from './Hud/WeatherChip.tsx';
import { WeatherPanel } from './Hud/WeatherPanel.tsx';
import { StorePanel } from './Hud/StorePanel.tsx';
import { DeparturesBoard } from './Hud/DeparturesBoard.tsx';
import { FlyCard } from './Hud/FlyCard.tsx';
import { city as cityContent } from '../../story/city.ts';
import { liveKey, observationFrom, LIVE_REFRESH_MS } from './Hud/weatherModel.ts';
import { weatherContent } from '../../content/index.ts';
import { settledWeather } from '../../diorama/weatherLook.ts';
import type { WeatherState } from '../../types/index.ts';
import { addSecondsToClock } from './Hud/clockText.ts';
import { CreditsPanel } from './Hud/CreditsPanel.tsx';
import { MenuPanel } from './Hud/MenuPanel.tsx';
import { FullscreenButton } from './Hud/FullscreenButton.tsx';
import { FullscreenBottomBar, FullscreenTopBar } from './Hud/FullscreenBars.tsx';
import { PhoneChooser, TapToPlay } from './Hud/PhoneChooser.tsx';
import { PhoneLayer } from './Hud/PhoneLayer.tsx';
import { PhoneMenu } from './Hud/PhoneMenu.tsx';
import { RotatePrompt } from './Hud/RotatePrompt.tsx';
import { enterPhoneMode, exitPhoneMode, watchOrientation, type PhoneLayout, type PhoneModeResult } from './phone/phoneMode.ts';
import { JournalPanel } from './Hud/JournalPanel.tsx';
import type { GroundTap } from '../../diorama/walkZones.ts';
import { STORY } from './Story/useGuidance.ts';
import { StoryOverlay } from './Story/StoryOverlay.tsx';
import { ClosingOverlay } from './Story/ClosingOverlay.tsx';
import { useClosingBeat } from './Story/useClosingBeat.ts';
import { MomentCard } from './Roles/MomentCard.tsx';
import { momentModel } from './Roles/momentModel.ts';
import { useGuidance } from './Story/useGuidance.ts';
import { openBuild } from './Roles/benchHooks.ts';
import { loadPrefs, savePrefs, type Prefs, type QualityPref } from './Hud/prefs.ts';
import { RehearsalPanel } from './Hud/RehearsalPanel.tsx';
import { RehearsalReport } from './Hud/RehearsalReport.tsx';
import { SceneHeader } from './Hud/SceneHeader.tsx';
import { SettingsPanel } from './Hud/SettingsPanel.tsx';
import { BTN_PLAIN, BTN_PRIMARY } from './Hud/styles.ts';
import { StoryControls } from './Hud/StoryControls.tsx';
import { TicketRail } from './Hud/TicketRail.tsx';
import { HUD_TEXT, type Lang } from './Hud/text.ts';
import { RolePanel } from './Roles/RolePanel.tsx';
import { CarHud } from './Roles/CarHud.tsx';
import { BenchOverlay } from './Roles/BenchOverlay.tsx';
import { BreadChoice } from './Roles/BreadChoice.tsx';
import { planTables, tableState, walkChecklist } from './Roles/guestModel.ts';
import { ResultCard } from './Roles/ResultCard.tsx';
import { RoleSheet, RoleTopBar } from './Roles/RoleHud.tsx';
import { TablePicker } from './Roles/TablePicker.tsx';
import { WalkInHud } from './Roles/WalkInHud.tsx';
import { describeRoleEvent, dockActions, labelOfTarget, panelEntries, roleOf, type DockAction } from './Roles/roleModel.ts';
import { ROLE_TEXT } from './Roles/roleText.ts';
import { PlacesList } from './Roles/PlacesList.tsx';
import { Joystick } from './Roles/Joystick.tsx';
import { useFreeWalk } from './Roles/useFreeWalk.ts';
import { placesFor, type Place } from './Roles/placesModel.ts';
import { TryRoleDialog } from './Roles/TryRoleDialog.tsx';
import { useRolePlay } from './Roles/useRolePlay.ts';

type ButtonKey = CameraButtonKey;
const PRESETS: Record<'center' | 'kitchen' | 'lane', PresetName> = { center: 'center', kitchen: 'kitchen', lane: 'lane' };
type GroundTapInfo = GroundTap & { px: number; py: number };
const STORY_CANT_GO = STORY.texts.cantGo;
const MAX_LOG = 14;
const SHEET_FS = 'inset-x-0 top-12 bottom-14';
const SHEET_PHONE = 'left-[5%] right-[5%] top-[5%] bottom-[5%] rounded-2xl border-2 border-[#2B2440]/30 shadow-xl';
/** The ambient shop of the gift scene (busier than the rehearsal default; see src/content/ambient.json). */
const STORY_BASE = ambientInputs();
/** A BRB lasts five game minutes unless the person comes back earlier. */
const BRB_SEC = 5 * 60;

/** `?date=YYYY-MM-DD` sets the calendar day of the sun (screenshots, tests); otherwise today in Phoenix. */
function dateFromQuery(query: string): PhoenixDate | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(new URLSearchParams(query).get('date') ?? '');
  return m ? { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) } : undefined;
}

/** The HUD takes a new snapshot at most this often (4 a second). */
const HUD_SNAPSHOT_MS = 250;

/** Seconds of the day from the snapshot's "HH:MM" (noon when there is none yet). */
const clockSec = (t: string | undefined): number => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t ?? '');
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 : 12 * 3600;
};

/** React host for src/diorama plus the HUD: story buttons, camera buttons, status and the aria-live activity log. */
interface MiniPhoenixViewProps {
  /** Read-only hand-off of a rehearsal's dish counts to the Prep Advisor. */
  onPrepHandoff?: (handoff: PrepHandoff) => void;
  /** The app's own live weather (open-meteo, already fetched); the story shop maps it to a sim weather. Never required. */
  liveWeather?: WeatherState;
  onRefreshWeather?: () => void;
}

export const MiniPhoenixView: React.FC<MiniPhoenixViewProps> = ({ onPrepHandoff, liveWeather, onRefreshWeather }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLElement | null>(null);
  const fsBtnRef = useRef<HTMLButtonElement | null>(null);
  const [fsMode, setFsMode] = useState<FullscreenMode>('off');
  // phone mode (v6 11): chosen by the player; full screen + landscape, or the rotate prompt / CSS rotation fallbacks
  const phoneLike = useMemo(() => isPhoneLike(deviceHints()), []);
  const [phone, setPhone] = useState<{ result: PhoneModeResult; layout: PhoneLayout } | null>(null);
  const phoneRef = useRef(phone);
  const [landscapeNow, setLandscapeNow] = useState(() => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(orientation: landscape)').matches : false));
  const [phoneMenuOpen, setPhoneMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [streetOpen, setStreetOpen] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const [downtownInView, setDowntownInView] = useState(false);
  const [flyHome, setFlyHome] = useState<'vn' | 'syd' | null>(null);
  const [placesFor_, setPlacesFor] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [inside, setInside] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const handleRef = useRef<MiniPhoenix | null>(null);
  const [lang, setLang] = useState<Lang>('vi');
  const [status, setStatus] = useState<SceneStatus>({ phase: 'loading' });
  const [startError, setStartError] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [snapshot, setSnapshotNow] = useState<SimSnapshot | null>(null);
  // The sim sends up to 10 snapshots a second; the HUD only re-renders for the newest one at most every HUD_SNAPSHOT_MS (4 a
  // second). The first snapshot and a reset (null) go through at once; actions read the live value from snapshotRef.
  const snapThrottle = useRef<{ last: number; timer: ReturnType<typeof setTimeout> | null; pending: SimSnapshot | null }>({ last: 0, timer: null, pending: null });
  const setSnapshot = useCallback((snap: SimSnapshot | null) => {
    const th = snapThrottle.current;
    if (snap === null) {
      if (th.timer) clearTimeout(th.timer);
      th.timer = null;
      th.pending = null;
      th.last = 0;
      setSnapshotNow(null);
      return;
    }
    const wait = HUD_SNAPSHOT_MS - (performance.now() - th.last);
    if (wait <= 0) {
      if (th.timer) clearTimeout(th.timer);
      th.timer = null;
      th.pending = null;
      th.last = performance.now();
      setSnapshotNow(snap);
      return;
    }
    th.pending = snap;
    th.timer ??= setTimeout(() => {
      th.timer = null;
      const next = th.pending;
      th.pending = null;
      if (next) {
        th.last = performance.now();
        setSnapshotNow(next);
      }
    }, wait);
  }, []);
  useEffect(
    () => () => {
      if (snapThrottle.current.timer) clearTimeout(snapThrottle.current.timer);
    },
    []
  );
  const [speed, setSpeed] = useState(15);
  const [focused, setFocused] = useState<string | null>(null);
  const handleHotspotRef = useRef<(id: HotspotId) => void>(() => undefined);
  const archetypes = useRef(new Map<string, string>());
  const dishes = useRef(new Map<string, string>());
  const roleEventsRef = useRef<(events: SimEvent[], kind: SessionKind) => void>(() => undefined);
  const actorTapRef = useRef<(id: string) => void>(() => undefined);
  const groundTapRef = useRef<(tap: GroundTapInfo) => void>(() => undefined);
  const [tapRing, setTapRing] = useState<{ key: number; px: number; py: number; ok: boolean } | null>(null);
  useEffect(() => {
    if (!tapRing) return;
    const id = window.setTimeout(() => setTapRing(null), 900);
    return () => window.clearTimeout(id);
  }, [tapRing]);
  const followEndRef = useRef<(info: { id: string; reason: 'exit' | 'gone' }) => void>(() => undefined);
  const channels = useRef(new Map<string, string>());
  const [archetypeNames, setArchetypeNames] = useState<Record<string, string>>({});
  const [prefs, setPrefs] = useState<Prefs>(() => loadPrefs());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeTier, setActiveTier] = useState<QualityPref | undefined>(undefined);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [soundLive, setSoundLive] = useState(false);
  /** Table markers of the scene (SPOT_table_N), read once the scene is up; the owner's floor plan is laid out from them. */
  const [tableSpots, setTableSpots] = useState<Array<{ id: string; area: 'indoor' | 'patio'; x: number; z: number }> | null>(null);
  const [reducedMotion, setReducedMotion] = useState(() => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false));
  const prefsRef = useRef(prefs);
  const cueGate = useRef(new CueGate());
  const gestureSeen = useRef(false);
  const t = HUD_TEXT[lang];
  const langRef = useRef(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  // ---- story controller (opening state machine, compliment journal, firstVisitDone)
  const query = typeof window !== 'undefined' ? window.location.search : '';
  const config = useMemo(() => openingConfigFromRecipes(recipesContent), []);
  const [story] = useState<StoryController>(() => {
    const mode = openingModeFor(readFirstVisit().done, query);
    return createStoryController({
      config,
      dialogue: dialogueContent,
      mode,
      startLocalSec: mode === 'opening' ? openingSessionInputs(STORY_BASE, config).startLocalSec : STORY_BASE.startLocalSec,
    });
  });
  const [opening, setOpening] = useState<OpeningState>(story.state);
  const [journalEntries, setJournalEntries] = useState(() => [...story.journal.entries]);
  const [journalOpen, setJournalOpen] = useState(false);
  const [letterOpen, setLetterOpen] = useState(false);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [onBreak, setOnBreak] = useState<Record<SessionKind, StaffId[]>>({ story: [], rehearsal: [] });
  const [shopOpen, setShopOpen] = useState(false);
  const [session, setSession] = useState<SessionKind>('story');
  // rehearsal (M7): its own sim session; the story session keeps waiting underneath
  const [rehearsalOpen, setRehearsalOpen] = useState(false);
  const [form, setForm] = useState<RehearsalForm>(defaultForm);
  const [edits, setEdits] = useState<RecipeEdits>({});
  const [rehearsalFinished, setRehearsalFinished] = useState(false);
  const [report, setReport] = useState<SimReport | null>(null);
  const [reportSeed, setReportSeed] = useState(0);
  const [baseline, setBaseline] = useState<SimReport | null>(null);
  const [handedOff, setHandedOff] = useState(false);
  const lastRunRef = useRef<{ spec: SessionSpec; log: CommandLogEntry[] | null; played: boolean } | null>(null);
  const [canReplay, setCanReplay] = useState(false);
  const rehearsalClosedRef = useRef(false);
  const rehearsalFinishedRef = useRef(false);
  const speedByKind = useRef<Record<SessionKind, number>>({ story: 15, rehearsal: 60 });
  const sessionRef = useRef<SessionKind>('story');
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);
  const snapshotRef = useRef<SimSnapshot | null>(null);
  const finishRehearsalRef = useRef<(snap: SimSnapshot) => void>(() => undefined);

  const lastMoveLine = useRef('');
  const pushLog = useCallback((...lines: string[]) => {
    if (lines.length === 0) return;
    setLog((l) => [...lines.reverse(), ...l].slice(0, MAX_LOG));
  }, []);

  const announce = useCallback(
    (key: keyof (typeof HUD_TEXT)['vi']['announce'] | 'ready') => {
      const tx = HUD_TEXT[langRef.current];
      pushLog(key === 'ready' ? tx.ready : tx.announce[key]);
    },
    [pushLog]
  );

  const changeSpeed = useCallback((value: number) => {
    speedByKind.current[sessionRef.current] = value;
    setSpeed(value);
    handleRef.current?.setSpeed(value);
  }, []);

  /** Applies what the opening state machine asks for: sim commands, speed, lid animation, log lines, unlocking. */
  const applyEffects = useCallback(
    (effects: OpeningEffect[]) => {
      const h = handleRef.current;
      const tx = HUD_TEXT[langRef.current];
      const lines: string[] = [];
      for (const e of effects) {
        switch (e.type) {
          case 'command':
            h?.command(e.command);
            break;
          case 'speed':
            changeSpeed(e.value);
            break;
          case 'lift_lid':
            h?.liftLid(e.ticketId);
            break;
          case 'log':
            lines.push(tx.log_opening[e.key]);
            break;
          case 'complete': {
            h?.setTicketVisible(true);
            if (!e.skipped) {
              const now = snapshotRef.current?.now ?? 0;
              h?.command({ type: 'set_inputs', inputs: afterOpeningInputs(now) });
            }
            break;
          }
        }
      }
      setOpening(story.state);
      pushLog(...lines);
    },
    [changeSpeed, pushLog, story]
  );

  // ---- role play (v5 8): which character is asked about, which one is played, and the feedback for it
  const enterFsRef = useRef<() => void>(() => undefined);
  const dishOfGuest = useCallback((id: string) => dishes.current.get(id), []);
  const role = useRolePlay({
    handleRef,
    snapshotRef,
    langRef,
    sessionRef,
    speedByKind,
    changeSpeed,
    pushLog,
    dishOfGuest,
    archetypeOf: (id) => archetypes.current.get(id),
    enterFullscreen: () => enterFsRef.current(),
    assistSec: prefs.assistSec,
    roleSpeed: () => (prefsRef.current.guidance === 'auto' || prefsRef.current.guidance === 'story' ? 4 : 8),
  }, snapshot, lang);
  const roleCards = role.cards;
  const rp = role.playing;
  const playedWho = rp ? `${rp.target.kind}:${rp.target.id}` : null;
  const progressRef = useRef<(r: RoleId, ids: string[]) => void>(() => {});
  const guidance = useGuidance({
    snapshot,
    role: snapshot && role.playing ? roleOf(snapshot, role.playing.target) : null,
    who: playedWho,
    mode: prefs.guidance,
    speed,
    quiet: drawerOpen || !!snapshot?.couple?.open?.awaitPlayer || !!role.pending || !!(snapshot && role.playing && openBuild(snapshot, roleOf(snapshot, role.playing.target))),
    guestId: role.playing && role.playing.target.kind === 'guest' ? role.playing.target.id : null,
    saved: prefs.storyDone,
    onProgress: (r, ids) => progressRef.current(r, ids),
    say: (kind, text) => pushLog(`${kind === 'goal' ? (langRef.current === 'vi' ? 'Mục tiêu' : 'Goal') : langRef.current === 'vi' ? 'Gợi ý' : 'Hint'}: ${text[langRef.current]}`),
  });
  const closingBeat = useClosingBeat({ speedByKind, changeSpeed, pushLog, langRef });
  const closingPhaseRef = useRef(closingBeat.onPhase);
  useEffect(() => {
    closingPhaseRef.current = closingBeat.onPhase;
  });
  const guidanceEventsRef = useRef(guidance.onEvents);
  const guidanceRepeatRef = useRef(guidance.repeat);
  useEffect(() => {
    guidanceEventsRef.current = guidance.onEvents;
    guidanceRepeatRef.current = guidance.repeat;
  });
  const unlockedRef = useRef(false);
  useEffect(() => {
    roleEventsRef.current = role.onEvents;
    followEndRef.current = role.onFollowEnd;
    groundTapRef.current = (tap) => {
      setTapRing((r) => ({ key: (r?.key ?? 0) + 1, px: tap.px, py: tap.py, ok: tap.ok }));
      if (tap.ok) role.act({ kind: 'move_to', target: tap.target });
      else pushLog(STORY_CANT_GO[langRef.current]);
    };
    actorTapRef.current = (id) => {
      if (unlockedRef.current) role.ask(id, null);
    };
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const mode = story.state.phase === 'done' ? 'skip' : 'opening';
    try {
      const handle = createMiniPhoenix(container, {
        simulate: true,
        ariaLabel: HUD_TEXT.vi.sceneHelp,
        date: dateFromQuery(window.location.search),
        session:
          mode === 'opening'
            ? { inputs: openingSessionInputs(STORY_BASE, config), open: false, speed: 0 }
            : { inputs: STORY_BASE, open: true, speed: 15 },
        onSnapshot: (snap, kind) => {
          if (kind !== sessionRef.current) return;
          snapshotRef.current = snap;
          setSnapshot(snap);
          setTableSpots((cur) => cur ?? handleRef.current?.tablePlan() ?? null);
          setShopOpen(snap.open);
          if (kind === 'story') applyEffects(story.snapshot('story', snap));
          else finishRehearsalRef.current(snap);
        },
        onEvents: (events: SimEvent[], kind) => {
          const lines: string[] = [];
          for (const e of events) {
            if (e.type === 'guest_arrived') {
              archetypes.current.set(e.guestId, e.archetype);
              channels.current.set(e.guestId, e.channel);
              dishes.current.set(e.guestId, e.dishId);
            }
            const line =
              describeEvent(e, langRef.current, (id) => archetypes.current.get(id), (id) => channels.current.get(id)) ??
              describeRoleEvent(e, langRef.current, { snapshot: snapshotRef.current, archetypeOf: (id) => archetypes.current.get(id), dishOfGuest: (id) => dishes.current.get(id) });
            // a held key sends a move every half second: the log says where the walk goes once, not at every step
            const isMove = e.type === 'player_action' && e.action.kind === 'move_to';
            if (isMove && line === lastMoveLine.current) continue;
            if (line) lastMoveLine.current = isMove ? line : '';
            if (line && kind === sessionRef.current) lines.push(line);
            if (e.type === 'staff_break_started' || e.type === 'staff_break_ended') {
              const starting = e.type === 'staff_break_started';
              setOnBreak((b) => ({ ...b, [kind]: starting ? [...new Set([...b[kind], e.staff])] : b[kind].filter((s) => s !== e.staff) }));
            }
          }
          const arrivals: Record<string, string> = {};
          for (const e of events) if (e.type === 'guest_arrived') arrivals[e.guestId] = e.archetype;
          if (Object.keys(arrivals).length > 0) setArchetypeNames((m) => ({ ...m, ...arrivals }));
          if (kind === sessionRef.current && prefsRef.current.soundOn && !soundService.isMuted()) {
            for (const e of events) {
              const cue = cueFor(e);
              if (cue && cueGate.current.allow(cue, performance.now(), speedByKind.current[kind])) soundService.play(cue);
            }
          }
          roleEventsRef.current(events, kind);
          if (kind === sessionRef.current) guidanceEventsRef.current(events);
          const effects = story.events(kind, events);
          if (story.lastJournalEntries.length > 0) setJournalEntries([...story.journal.entries]);
          if (lines.length > 0) pushLog(...lines);
          if (effects.length > 0) applyEffects(effects);
        },
        onWeatherBed: (bed) => soundService.setWeatherBed(bed),
        onThunder: () => {
          if (prefsRef.current.soundOn && !soundService.isMuted() && cueGate.current.allow('thunder', performance.now(), speedByKind.current[sessionRef.current])) soundService.play('thunder');
        },
        onClosingPhase: (phase, info) => closingPhaseRef.current(phase, info),
        onBubble: (b, kind) => {
          if (kind !== sessionRef.current || b.kind === 'couple') return; // a couple line is logged once, with its reply, from the event
          const who = b.speaker === 'son' ? HUD_TEXT[langRef.current].who.son : b.speaker === 'anh' ? HUD_TEXT[langRef.current].who.anh : archetypeName(archetypes.current.get(b.speaker) ?? '', langRef.current) || (langRef.current === 'vi' ? 'Khách' : 'Guest');
          pushLog(`${who}: “${b.text}”`);
        },
        onHotspot: (id) => handleHotspotRef.current(id),
        onActorTap: (id) => actorTapRef.current(id),
        onGroundTap: (tap) => groundTapRef.current(tap),
        onFollowEnd: (info) => followEndRef.current(info),
        onDowntownView: (inView) => setDowntownInView(inView),
        onView: (view) => {
          setInside(view === 'interior');
          announce(view === 'interior' ? 'interior' : 'exterior');
        },
        onSky: (state) => soundService.setNight(state.lights),
        onQuality: (q) => setActiveTier(q.tier),
        onStatus: (s) => {
          setStatus(s);
          if (s.phase === 'ready') {
            announce('ready');
            if (story.state.ticketVisible) handleRef.current?.setTicketVisible(true);
          }
        },
      });
      handleRef.current = handle;
      if (import.meta.env.DEV) (window as unknown as { __miniPhoenix?: MiniPhoenix; __story?: StoryController }).__miniPhoenix = handle; // dev-only hook for screenshots
      if (import.meta.env.DEV) (window as unknown as { __story?: StoryController }).__story = story;
      return () => {
        handleRef.current = null;
        handle.dispose();
        soundService.stopAmbience();
        soundService.setMuted(true);
      };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      queueMicrotask(() => setStartError(message));
    }
  }, [announce, applyEffects, config, pushLog, setSnapshot, story]);

  useEffect(() => {
    containerRef.current?.querySelector('canvas')?.setAttribute('aria-label', t.sceneHelp);
    document.documentElement.lang = lang;
  }, [t, lang, status.phase]);

  const ready = status.phase === 'ready' && !startError;

  // ---- preferences: saved on this device, applied to the scene and to sound
  useEffect(() => {
    prefsRef.current = prefs;
    savePrefs(prefs);
    soundService.setVolume(prefs.volume);
  }, [prefs]);
  /** Applies a changed preference: sound starts or stops at once once the page has had a tap, otherwise it waits for it. */
  const updatePrefs = useCallback((next: Prefs) => {
    setPrefs(next);
    prefsRef.current = next;
    soundService.setVolume(next.volume);
    if (!gestureSeen.current) return;
    if (next.soundOn) {
      soundService.setMuted(false);
      soundService.unlock();
      soundService.startAmbience();
    } else {
      soundService.setMuted(true);
      soundService.stopAmbience();
    }
    setSoundLive(next.soundOn);
  }, []);
  useEffect(() => {
    progressRef.current = (r, ids) => {
      const cur = prefsRef.current;
      if ((cur.storyDone[r as RoleId] ?? []).join() === ids.join()) return;
      const next = { ...cur, storyDone: { ...cur.storyDone, [r]: ids } };
      prefsRef.current = next;
      setPrefs(next);
    };
  });
  const replayStory = () => {
    updatePrefs({ ...prefsRef.current, storyDone: {} });
    guidance.restart();
    pushLog(lang === 'vi' ? 'Cốt truyện được chơi lại từ đầu.' : 'The story starts again from the beginning.');
  };
  useEffect(() => {
    if (!ready) return;
    handleRef.current?.setNameMode(prefs.nameMode);
    handleRef.current?.setQuality(prefs.quality);
  }, [ready, prefs.nameMode, prefs.quality]);
  // v6.1 3.3 / 7.3: the story shop's weather follows the player's mode. One `set_weather` per change, nothing while the data is
  // missing (the sim stays on clear), never a request of its own: the app's weather fetch is the only source.
  const weatherSent = useRef('');
  useEffect(() => {
    const h = handleRef.current;
    const obs = liveWeather ? observationFrom(liveWeather) : null;
    const obsKey = obs ? liveKey(obs, 'clear', weatherContent) : '';
    if (!ready || !h || session !== 'story') return;
    const mode = prefs.weatherMode;
    let key = '';
    let cmd: Parameters<MiniPhoenix['command']>[0] | null = null;
    if (mode === 'clear') {
      key = 'clear';
      cmd = { type: 'set_weather', weather: { kind: 'fixed', id: 'clear', intensity: 0, tempF: 85 } };
    } else if (mode === 'pick') {
      key = `pick:${prefs.weatherPick}`;
      cmd = { type: 'set_weather', weather: { kind: 'fixed', id: prefs.weatherPick } };
    } else if (mode === 'seasonal') {
      key = `season:${prefs.weatherSeason}`;
      cmd = { type: 'set_weather', weather: { kind: 'seasonal', season: prefs.weatherSeason } };
    } else if (obs) {
      key = `live:${obsKey}`;
      cmd = { type: 'set_weather', weather: { kind: 'live', obs } };
    }
    if (!cmd || key === weatherSent.current) return;
    if (weatherSent.current === '' && key === 'clear') {
      weatherSent.current = key; // the sim already starts on clear
      return;
    }
    weatherSent.current = key;
    h.command(cmd);
  }, [ready, session, prefs.weatherMode, prefs.weatherPick, prefs.weatherSeason, liveWeather]);
  const [nightPreview, setNightPreview] = useState(false);
  useEffect(() => {
    if (ready) handleRef.current?.setNightPreview(nightPreview);
  }, [ready, nightPreview]);
  useEffect(() => {
    if (ready) handleRef.current?.setFlashMode(reducedMotion ? 'off' : prefs.flashes);
  }, [ready, reducedMotion, prefs.flashes]);
  const snapWeather = snapshot?.weather ?? null;
  useEffect(() => {
    if (ready && snapWeather) handleRef.current?.setWeatherLook(snapWeather);
  }, [ready, snapWeather]);
  // The scene stops drawing while it is scrolled off screen, so a weather pick made below it would never be seen: bring it back into view.
  useEffect(() => {
    if (!weatherOpen || fsMode !== 'off') return;
    document.querySelector('[data-testid="mini-phoenix-canvas"]')?.scrollIntoView({ block: 'nearest' });
  }, [weatherOpen, fsMode]);
  // Live mode asks the app for a fresh observation every 15 minutes while the tab is visible and online; the app's fetch degrades by itself.
  useEffect(() => {
    if (prefs.weatherMode !== 'live' || !onRefreshWeather) return;
    const id = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      onRefreshWeather();
    }, LIVE_REFRESH_MS);
    return () => window.clearInterval(id);
  }, [prefs.weatherMode, onRefreshWeather]);
  // sound is silent until the first tap or key press anywhere on the page (browser autoplay rules), then follows the preference
  useEffect(() => {
    const arm = () => {
      window.removeEventListener('pointerdown', arm, true);
      window.removeEventListener('keydown', arm, true);
      gestureSeen.current = true;
      if (!prefsRef.current.soundOn) return;
      soundService.setVolume(prefsRef.current.volume);
      soundService.setMuted(false);
      soundService.unlock();
      soundService.startAmbience();
      setSoundLive(true);
    };
    window.addEventListener('pointerdown', arm, true);
    window.addEventListener('keydown', arm, true);
    return () => {
      window.removeEventListener('pointerdown', arm, true);
      window.removeEventListener('keydown', arm, true);
    };
  }, []);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const q = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReducedMotion(q.matches);
    q.addEventListener?.('change', on);
    return () => q.removeEventListener?.('change', on);
  }, []);
  const errorText = startError ?? (status.phase === 'error' ? status.message : null);
  const unlocked = opening.unlocked;
  useEffect(() => {
    unlockedRef.current = unlocked;
  }, [unlocked]);

  // ---- story actions: each has a labeled button and a tap target in the scene, and writes a log line
  const doOpenShop = useCallback(() => {
    const h = handleRef.current;
    if (!h) return;
    if (story.state.phase === 'closed') {
      applyEffects(story.pressOpen());
      return;
    }
    if (!story.state.unlocked) return;
    h.command({ type: 'open_shop' });
    pushLog(HUD_TEXT[langRef.current].log_actions.openShop);
  }, [applyEffects, pushLog, story]);

  const doCloseShop = useCallback(() => {
    if (!story.state.unlocked) return;
    handleRef.current?.command({ type: 'close_shop' });
    pushLog(HUD_TEXT[langRef.current].log_actions.closeShop);
  }, [pushLog, story]);

  const doLiftLid = useCallback(() => {
    const h = handleRef.current;
    if (!h) return;
    if (story.state.phase === 'lid_ready') {
      applyEffects(story.pressLid());
      return;
    }
    if (!story.state.unlocked) return;
    h.liftLid();
    const staffNow = snapshotRef.current?.staff;
    const cook: StaffId = staffNow && staffNow.son.post === 'kitchen' ? 'son' : 'anh';
    pushLog(HUD_TEXT[langRef.current].log_actions.liftLid(HUD_TEXT[langRef.current].who[cook]));
  }, [applyEffects, pushLog, story]);

  const doMailbox = useCallback(() => {
    if (!story.state.unlocked) return;
    setLetterOpen(true);
    pushLog(HUD_TEXT[langRef.current].log_actions.mailbox);
  }, [pushLog, story]);

  const doTicket = useCallback(() => {
    if (!story.state.ticketVisible) return;
    setTicketOpen(true);
    handleRef.current?.setHints([]);
    pushLog(HUD_TEXT[langRef.current].log_actions.firstTicket);
  }, [pushLog, story]);

  const doJournal = useCallback(() => {
    setJournalOpen((o) => {
      pushLog(HUD_TEXT[langRef.current].log_actions[o ? 'journalClose' : 'journalOpen']);
      return !o;
    });
  }, [pushLog]);

  // ---- rehearsal: start, watch, report, rerun the same guests, hand off to the prep sheet
  const endRehearsalSession = useCallback(() => {
    const h = handleRef.current;
    if (!h || sessionRef.current !== 'rehearsal') return;
    role.exit(); // control belongs to the session being left
    h.endRehearsal();
    sessionRef.current = 'story';
    setSession('story');
    setSnapshot(null);
    setSpeed(speedByKind.current.story);
    h.setSpeed(speedByKind.current.story);
    pushLog(HUD_TEXT[langRef.current].log_actions.rehearsalEnd);
  }, [pushLog, role, setSnapshot]);

  useEffect(() => {
    finishRehearsalRef.current = (snap: SimSnapshot) => {
      const h = handleRef.current;
      if (!h || sessionRef.current !== 'rehearsal' || rehearsalFinishedRef.current) return;
      const phase = rehearsalPhase(snap);
      if (phase === 'running') return;
      if (!rehearsalClosedRef.current) {
        rehearsalClosedRef.current = true;
        h.command({ type: 'close_shop' });
      }
      if (phase !== 'finished') return;
      rehearsalFinishedRef.current = true;
      setRehearsalFinished(true);
      void h.requestCommandLog().then((log) => {
        const run = lastRunRef.current;
        if (!run) return;
        run.log = log;
        run.played = log.some((e) => e.cmd.type === 'player' || e.cmd.type === 'take_control');
        setCanReplay(run.played);
      });
      void h.requestReport().then((r) => {
        setReport(r);
        setHandedOff(false);
        pushLog(HUD_TEXT[langRef.current].log_actions.rehearsalReport);
        if (isPerfectRush(r)) {
          h.highFive();
          pushLog(HUD_TEXT[langRef.current].log_actions.highFive);
        }
      });
    };
  });

  /** The earlier report only stays as the side-by-side baseline while the seed is the same (same guests). */
  const baselineFor = useCallback((seed: number): SimReport | null => (report && reportSeed === seed ? report : null), [report, reportSeed]);

  const startRehearsal = useCallback(() => {
    const h = handleRef.current;
    if (!h || !story.state.unlocked) return;
    const f = sanitizeForm(form);
    setForm(f);
    setBaseline(baselineFor(f.seed));
    role.exit();
    if (sessionRef.current === 'rehearsal') h.endRehearsal();
    const spec: SessionSpec = { inputs: formToInputs(f), seed: f.seed, open: true, speed: f.speed, recipes: applyRecipeEdits(recipesContent, edits) };
    const ok = h.beginRehearsal(spec);
    if (!ok) return;
    lastRunRef.current = { spec, log: null, played: false };
    setCanReplay(false);
    rehearsalClosedRef.current = false;
    rehearsalFinishedRef.current = false;
    setRehearsalFinished(false);
    setReport(null);
    sessionRef.current = 'rehearsal';
    setSession('rehearsal');
    setSnapshot(null);
    speedByKind.current.rehearsal = f.speed;
    setSpeed(f.speed);
    setReportSeed(f.seed);
    pushLog(HUD_TEXT[langRef.current].log_actions.rehearsalStart);
  }, [form, edits, baselineFor, setSnapshot, story, pushLog, role]);

  const quickRehearsal = useCallback(() => {
    if (!story.state.unlocked) return;
    const f = sanitizeForm(form);
    setForm(f);
    setBaseline(baselineFor(f.seed));
    setReport(runRehearsalReport(f, edits));
    setReportSeed(f.seed);
    setHandedOff(false);
    pushLog(HUD_TEXT[langRef.current].log_actions.rehearsalQuick);
  }, [form, edits, baselineFor, story, pushLog]);

  /** Chạy lại y hệt: the same seed, inputs, recipes and every recorded command, so the report numbers come out identical. */
  const replayExactly = useCallback(() => {
    const h = handleRef.current;
    const run = lastRunRef.current;
    if (!h || !run || !run.log) return;
    role.exit();
    setBaseline(report);
    if (sessionRef.current === 'rehearsal') h.endRehearsal();
    const ok = h.beginRehearsal({ ...run.spec, replayLog: run.log });
    if (!ok) return;
    rehearsalClosedRef.current = false;
    rehearsalFinishedRef.current = false;
    setRehearsalFinished(false);
    setReport(null);
    sessionRef.current = 'rehearsal';
    setSession('rehearsal');
    setSnapshot(null);
    speedByKind.current.rehearsal = run.spec.speed ?? 60;
    setSpeed(run.spec.speed ?? 60);
    setCanReplay(false);
    pushLog(HUD_TEXT[langRef.current].log_actions.rehearsalStart);
  }, [report, role, pushLog, setSnapshot]);

  const doHandoff = useCallback(() => {
    if (!report) return;
    onPrepHandoff?.(prepHandoff(report, reportSeed));
    setHandedOff(true);
    pushLog(HUD_TEXT[langRef.current].log_actions.rehearsalHandoff);
  }, [onPrepHandoff, pushLog, report, reportSeed]);

  const doBrb = (who: StaffId) => {
    const h = handleRef.current;
    if (!h || !unlocked) return;
    const going = !onBreak[session].includes(who);
    h.command(going ? { type: 'start_break', staff: who, durationSec: BRB_SEC } : { type: 'end_break', staff: who });
    pushLog(HUD_TEXT[langRef.current].log_actions[going ? 'brbStart' : 'brbEnd'](HUD_TEXT[langRef.current].who[who]));
  };

  /** Vào trong quán / Ra ngoài: the button, the I key and a tap on the door all come here. */
  const toggleInterior = useCallback(() => {
    const h = handleRef.current;
    if (!h) return;
    h.setView(h.view === 'interior' ? 'overview' : 'interior');
  }, []);
  useEffect(() => {
    handleHotspotRef.current = (id) => {
      if (id === 'sign') {
        if (story.state.phase === 'closed' || story.state.unlocked) {
          if (story.state.phase !== 'closed' && snapshotRef.current?.open) doCloseShop();
          else doOpenShop();
        }
      } else if (id === 'door') toggleInterior();
      else if (id === 'menu') setMenuOpen(true);
      else if (id === 'pot') doLiftLid();
      else if (id === 'mailbox') doMailbox();
      else if (id === 'ticket') doTicket();
    };
  }, [doCloseShop, doLiftLid, doMailbox, doOpenShop, doTicket, story, toggleInterior]);

  // rings that show what to tap next
  useEffect(() => {
    const h = handleRef.current;
    if (!h || !ready) return;
    if (opening.phase === 'closed') h.setHints(['sign']);
    else if (opening.phase === 'lid_ready') h.setHints(['pot']);
    else if (opening.phase === 'done' && opening.ticketVisible && !ticketOpen && story.firstVisitAt !== null && Date.now() - story.firstVisitAt < 120000) h.setHints(['ticket']);
    else h.setHints([]);
  }, [opening, ready, ticketOpen, story]);

  const run = (key: ButtonKey) => {
    const h = handleRef.current;
    if (!h) return;
    if (key === 'interior') {
      toggleInterior();
      return;
    }
    if (key === 'city') {
      setStreetOpen(true);
      h.focusCity();
      announce(key);
      return;
    }
    if (key === 'downtown') {
      if (h.focusDowntown()) announce(key);
      return;
    }
    if (key === 'airport') {
      setBoardOpen(true);
      h.focusAirport();
      announce(key);
      return;
    }
    if (key === 'menu') {
      setMenuOpen(true);
      announce(key);
      return;
    }
    if (key === 'zoomIn') h.zoomIn();
    else if (key === 'zoomOut') h.zoomOut();
    else h.setPreset(PRESETS[key]);
    announce(key);
  };

  const focusTicket = (guestId: string) => {
    const h = handleRef.current;
    if (!h) return;
    const next = focused === guestId ? null : guestId;
    setFocused(next);
    h.focus(next);
  };
  const rot = snapshot?.rotation;
  const swapText =
    snapshot && rot && rot.mode !== 'off'
      ? snapshot.staff.anh.rotating
        ? ('now' as const)
        : rot.nextAtSec !== null
          ? addSecondsToClock(snapshot.localTime, rot.nextAtSec - snapshot.now)
          : undefined
      : undefined;
  const tickets = snapshot ? railTickets(snapshot.tickets) : [];
  const tableOf = (guestId: string) => snapshot?.guests.find((g) => g.id === guestId)?.tableId ?? null;
  const archetypeOf = (guestId: string) => snapshot?.guests.find((g) => g.id === guestId)?.archetype ?? archetypeNames[guestId];
  const breaking = onBreak[session];
  const openedAtLabel = story.firstVisitAt ? new Date(story.firstVisitAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US') : undefined;

  // ---- full screen (v5 5.1): the whole root goes full screen; the CSS fill mode is the fallback
  const fs = fsMode !== 'off';
  const dialogOpen = ticketOpen || letterOpen || settingsOpen || creditsOpen || menuOpen || journalOpen || role.pending !== null || role.playing !== null;
  const dialogOpenRef = useRef(false);
  const popoverRef = useRef({ cameraOpen: false, moreOpen: false, logOpen: false });
  useEffect(() => {
    dialogOpenRef.current = dialogOpen;
    popoverRef.current = { cameraOpen, moreOpen, logOpen };
  }, [dialogOpen, cameraOpen, moreOpen, logOpen]);
  const fsModeRef = useRef<FullscreenMode>('off');
  const keepFocusRef = useRef(false);

  const leaveFullscreen = useCallback(() => {
    const mode = fsModeRef.current;
    if (mode === 'off') return;
    keepFocusRef.current = true;
    fsModeRef.current = 'off';
    setFsMode('off');
    void exitFullscreen(mode);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (fsModeRef.current !== 'off') {
      leaveFullscreen();
      return;
    }
    const el = rootRef.current;
    if (!el) return;
    keepFocusRef.current = true;
    // the request is issued synchronously inside the click (user activation); a refusal resolves to 'fill'
    void enterFullscreen(el).then((mode) => {
      fsModeRef.current = mode;
      setFsMode(mode);
      setCameraOpen(false);
      setMoreOpen(false);
    });
  }, [leaveFullscreen]);

  useEffect(() => {
    return onFullscreenChange((active) => {
      if (!active && fsModeRef.current === 'native') {
        if (phoneRef.current) {
          // the system back gesture left full screen: phone mode stays on in the fill layout
          fsModeRef.current = 'fill';
          setFsMode('fill');
          return;
        }
        fsModeRef.current = 'off';
        keepFocusRef.current = true;
        setFsMode('off');
      }
    });
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle('mp-fill-lock', fsMode === 'fill');
    handleRef.current?.resize();
    if (keepFocusRef.current) {
      keepFocusRef.current = false;
      fsBtnRef.current?.focus();
    }
    if (fsMode !== 'fill') return;
    const vv = window.visualViewport;
    const onResize = () => handleRef.current?.resize();
    vv?.addEventListener('resize', onResize);
    return () => vv?.removeEventListener('resize', onResize);
  }, [fsMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || fsModeRef.current !== 'fill' || phoneRef.current) return;
      if (dialogOpenRef.current) return; // the dialog's own Escape handler closes it first
      const pop = popoverRef.current;
      if (pop.cameraOpen || pop.moreOpen || pop.logOpen) {
        setCameraOpen(false);
        setMoreOpen(false);
        setLogOpen(false);
        return;
      }
      leaveFullscreen();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('mp-fill-lock');
      const mode = fsModeRef.current;
      fsModeRef.current = 'off';
      void exitFullscreen(mode);
    };
  }, [leaveFullscreen]);

  /** F toggles full screen while the canvas or the view itself has focus (never while typing). */
  const onRootKeyDown = (e: React.KeyboardEvent) => {
    if ((e.key !== 'f' && e.key !== 'F' && e.key !== 'i' && e.key !== 'I') || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement;
    if (target !== e.currentTarget && target.tagName !== 'CANVAS') return;
    e.preventDefault();
    if (e.key === 'i' || e.key === 'I') toggleInterior();
    else toggleFullscreen();
  };

  useEffect(() => {
    enterFsRef.current = () => {
      if (fsModeRef.current === 'off') toggleFullscreen();
    };
  }, [toggleFullscreen]);

  // ---- phone mode (v6 11.2, 11.3): the request runs synchronously inside the click (user activation)
  useEffect(() => {
    phoneRef.current = phone;
  }, [phone]);
  const startPhone = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    updatePrefs({ ...prefsRef.current, phoneMode: 'on' });
    setPhoneMenuOpen(false);
    void enterPhoneMode(el).then((result) => {
      fsModeRef.current = result.fullscreen;
      setFsMode(result.fullscreen);
      setCameraOpen(false);
      setMoreOpen(false);
      setLandscapeNow(typeof window.matchMedia === 'function' ? window.matchMedia('(orientation: landscape)').matches : true);
      setPhone({ result, layout: result.layout });
    });
  }, [updatePrefs]);
  const exitPhone = useCallback(() => {
    const p = phoneRef.current;
    updatePrefs({ ...prefsRef.current, phoneMode: 'off' });
    setPhoneMenuOpen(false);
    setDrawerOpen(false);
    if (!p) return;
    phoneRef.current = null;
    setPhone(null);
    keepFocusRef.current = true;
    fsModeRef.current = 'off';
    setFsMode('off');
    void exitPhoneMode(p.result);
  }, [updatePrefs]);
  const phoneActive = phone !== null;
  useEffect(() => {
    if (!phoneActive) return;
    return watchOrientation((land) => {
      setLandscapeNow(land);
      // turning the phone sideways switches the CSS rotation and the prompt off; turning it back upright brings the prompt back
      setPhone((cur) => (cur ? { ...cur, layout: land ? 'landscape' : cur.result.locked || cur.layout !== 'landscape' ? cur.layout : 'rotate_prompt' } : cur));
    });
  }, [phoneActive]);
  useEffect(() => {
    handleRef.current?.setPhoneCaps(phoneActive);
  }, [phoneActive, ready]);

  // ---- role play: derived state, keyboard, rings
  const playing = role.playing;
  const playedRole = snapshot && playing ? roleOf(snapshot, playing.target) : null;
  const playedLabel = snapshot && playing ? labelOfTarget(snapshot, playing.target, lang, true) : '';
  // the story target: a ring at the objective's marker (an edge arrow when it is off screen)
  // (a place has nothing the AI could do for the player, so its ring is shown from the start of the objective in the story modes)
  const objTarget = guidance.view.objective?.target;
  const targetMarker = playing && objTarget?.kind === 'spot' && (prefs.guidance === 'auto' || prefs.guidance === 'story' || guidance.view.glow === 'spot') ? objTarget.marker : null;
  useEffect(() => {
    const h = handleRef.current;
    h?.setTarget(targetMarker);
    return () => {
      h?.setTarget(null);
    };
  }, [targetMarker, status.phase]);
  const entries = useMemo(() => panelEntries(snapshot, lang), [snapshot, lang]);
  // the moment card (v6 8.5): only for a played person of the shop (a guest has no partner)
  const playedStaff: StaffId | null = playing && playing.target.kind === 'staff' ? playing.target.id : null;
  const moment = useMemo(
    () => momentModel(snapshot, playedStaff, lang, coupleContent, (id) => staffContent.staff[id].name, (id) => (snapshot ? roleName(id, snapshot.staff[id].post, lang) : '')),
    [snapshot, playedStaff, lang]
  );
  const startNewDay = useCallback(() => {
    const h = handleRef.current;
    if (!h) return;
    role.exit();
    closingBeat.clear();
    h.newDay({ inputs: STORY_BASE, open: true, speed: speedByKind.current.story });
    setSnapshot(null);
    pushLog(langRef.current === 'vi' ? 'Một ngày mới ở AS bắt đầu.' : 'A new day at AS begins.');
  }, [closingBeat, pushLog, role, setSnapshot]);
  const rolePlayingRef = useRef(false);
  const playingKeyRef = useRef<string | null>(null);
  const placesToggleRef = useRef<() => void>(() => {});
  const pendingOpenRef = useRef(false);
  useEffect(() => {
    rolePlayingRef.current = playing !== null;
    pendingOpenRef.current = role.pending !== null;
  }, [playing, role.pending]);
  const cardsLive = useRef(roleCards);
  useEffect(() => {
    cardsLive.current = roleCards;
  }, [roleCards]);
  const roleExit = role.exit;
  const roleAct = role.act;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!rolePlayingRef.current || pendingOpenRef.current) return;
      if (e.key === 'Escape') {
        // an open bench takes the key first (it collapses); a second Escape leaves role play
        if (document.querySelector('[data-testid="banhmi-bench"][data-collapsed="false"]')) return;
        e.preventDefault();
        roleExit();
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) return;
      if ((e.key === 'h' || e.key === 'H') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        guidanceRepeatRef.current();
        return;
      }
      if ((e.key === 'g' || e.key === 'G') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        placesToggleRef.current();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || !/^[1-9]$/.test(e.key)) return;
      const card = cardsLive.current[Number(e.key) - 1];
      if (card?.action) {
        e.preventDefault();
        roleAct(card.action);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [roleExit, roleAct]);
  // a guest the player created is followed as soon as its actor is in the scene (a car only enters the scene at the lane)
  useEffect(() => {
    const h = handleRef.current;
    if (!h || !snapshot || !playing || playing.target.kind !== 'guest' || playing.target.id === '' || !snapshot.player) return;
    if (h.following !== playing.target.id) h.follow(playing.target.id);
  }, [snapshot, playing]);
  const roleSetAssist = role.setAssist;
  useEffect(() => {
    if (rolePlayingRef.current) roleSetAssist(prefs.assistSec);
  }, [prefs.assistSec, roleSetAssist]);
  // progress rings over the burners while a player cooks
  useEffect(() => {
    const h = handleRef.current;
    if (!h) return;
    if (!snapshot || !playing || playedRole !== 'cook') {
      h.setBurnerRings([]);
      return;
    }
    const grace = DEFAULT_SIM_INPUTS.crustGraceSec;
    const ready = roleCards.filter((c) => c.urgentLeftSec !== null);
    const units = new Set<number>();
    const rings: Array<{ unit: number; state: 'free' | 'cooking' | 'ready'; pct: number | null; text: string }> = [];
    const tx = ROLE_TEXT[langRef.current];
    for (const c of ready) {
      const unit = c.ticketId ? h.burnerUnitOf(c.ticketId) : undefined;
      if (unit === undefined) continue;
      units.add(unit);
      rings.push({ unit, state: 'ready', pct: Math.min(1, (c.urgentLeftSec ?? 0) / grace), text: String(Math.ceil((c.urgentLeftSec ?? 0) / Math.max(1, speed))) });
    }
    let cooking = Math.max(0, snapshot.burners.busy - 0);
    for (let unit = 0; unit < Math.min(2, snapshot.burners.total); unit++) {
      if (units.has(unit)) continue;
      if (cooking > 0) {
        cooking -= 1;
        rings.push({ unit, state: 'cooking', pct: null, text: tx.burnerCooking.slice(0, 4) });
      } else rings.push({ unit, state: 'free', pct: 0, text: tx.burnerFree });
    }
    h.setBurnerRings(rings);
  }, [snapshot, playing, playedRole, roleCards, speed]);

  const roleDialog = role.pending && snapshot ? role.pending : null;
  const dialogLabel = roleDialog && snapshot ? (roleDialog.spawn ? rolesContent.ui[roleDialog.spawn === 'on_foot' ? 'newWalkGuest' : 'newCarGuest'][lang] : labelOfTarget(snapshot, roleDialog.target, lang)) : '';
  const dialogRole = roleDialog && snapshot ? (roleDialog.spawn ? (roleDialog.spawn === 'on_foot' ? 'guest_walk' : 'guest_car') : roleOf(snapshot, roleDialog.target)) : null;
  const narrow = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 639px)').matches : false;
  const roleButton = unlocked ? { label: ROLE_TEXT[lang].tryRoleButton, open: role.panelOpen, onToggle: () => role.setPanelOpen((o) => !o) } : undefined;
  const rolePanel =
    unlocked && role.panelOpen ? (
      <RolePanel lang={lang} entries={entries} onPick={(id, opener) => role.ask(id, opener)} onPickNew={(ch, opener) => role.askNew(ch, opener)} onSwapNow={role.swapNow} onClose={() => role.setPanelOpen(false)} />
    ) : null;
  // owner: the party chosen for a table, and the table plan from the SPOT_table_* markers
  const [seatChoice, setSeatFor] = useState<string | null>(null);
  const seatFor = seatChoice && (snapshot?.guests.some((g) => g.id === seatChoice && g.phase === 'waiting_seat') ?? false) ? seatChoice : null;
  const snapshotTables = snapshot?.tables;
  const plan = useMemo(() => (snapshotTables ? planTables(snapshotTables, tableSpots) : []), [snapshotTables, tableSpots]);
  const onTable = (tb: { id: string }) => {
    if (!snapshot) return;
    if (seatFor) {
      role.act({ kind: 'seat', guestId: seatFor, tableId: tb.id });
      return;
    }
    const rec = snapshot.tables.find((x) => x.id === tb.id);
    if (!rec) return;
    const st = tableState(rec);
    if (st === 'dirty') role.act({ kind: 'bus', tableId: tb.id });
    else if (st === 'taken') role.act({ kind: 'check_table', tableId: tb.id });
  };
  const playedGuest = snapshot && playing && playing.target.kind === 'guest' ? snapshot.guests.find((g) => g.id === playing.target.id) : undefined;
  const phoneLayoutProp = phoneActive ? ('phone' as const) : ('desktop' as const);
  const guestProps = { lang, fs, layout: phoneLayoutProp, snapshot: snapshot!, speed, assistSec: prefs.assistSec, onSpeed: changeSpeed, onAssist: (sec: number) => updatePrefs({ ...prefs, assistSec: sec }), onAct: role.act };
  useEffect(() => {
    playingKeyRef.current = playing ? `${playing.target.kind}:${playing.target.id}` : null;
    placesToggleRef.current = () => {
      setPlacesFor((cur) => (cur === playingKeyRef.current ? null : playingKeyRef.current));
      if (phoneActive) setDrawerOpen(true);
    };
  });
  const goTo = (place: Place) => {
    const h = handleRef.current;
    const res = h && playedRole ? h.placeTarget(playedRole, place.marker) : null;
    if (res && res.ok) role.act({ kind: 'move_to', target: res.target });
    else pushLog(STORY_CANT_GO[lang]);
  };
  // free walking (v7 fix): keys and the stick walk anywhere walkable; the story is guidance, not a lock
  const coarsePointer = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const walkActive = !!playing && !!playedRole && playedRole !== 'guest_car' && role.pending === null && !roleDialog && ready;
  const freeWalk = useFreeWalk({
    active: walkActive,
    handle: () => handleRef.current,
    act: role.act,
    onBlocked: () => pushLog(ROLE_TEXT[langRef.current].cantStep),
  });
  const lastGuidance = useRef<Prefs['guidance']>('auto');
  useEffect(() => {
    if (prefs.guidance !== 'off') lastGuidance.current = prefs.guidance;
  }, [prefs.guidance]);
  const storyOn = prefs.guidance !== 'off';
  const setStoryOn = (on: boolean) => {
    updatePrefs({ ...prefs, guidance: on ? lastGuidance.current : 'off' });
    pushLog(on ? ROLE_TEXT[lang].walkStoryOn : ROLE_TEXT[lang].walkFreeOn);
  };
  const stickOn = walkActive && (phoneActive || coarsePointer);
  const places = playedRole && playedRole !== 'guest_car' ? placesFor(playedRole, lang, plan) : [];
  const playingKey = playing ? `${playing.target.kind}:${playing.target.id}` : null;
  const placesShown = playingKey !== null && placesFor_ === playingKey && places.length > 0;
  const roleSheetCore =
    snapshot && playing && playedRole ? (
      playedRole === 'guest_walk' ? (
        playedGuest ? <WalkInHud {...guestProps} guest={playedGuest} /> : null
      ) : playedRole === 'guest_car' ? (
        playedGuest ? <CarHud {...guestProps} guest={playedGuest} laneBlocked={role.laneBlocked} /> : null
      ) : (
        <RoleSheet
          lang={lang}
          fs={fs}
          layout={phoneLayoutProp}
          snapshot={snapshot}
          role={playedRole}
          label={playedLabel}
          cards={roleCards}
          speed={speed}
          assistSec={prefs.assistSec}
          reducedMotion={reducedMotion}
          rejected={role.rejected}
          onSpeed={changeSpeed}
          onAssist={(sec) => updatePrefs({ ...prefs, assistSec: sec })}
          onAct={role.act}
          onSwap={() => handleRef.current?.command({ type: 'rotate_now' })}
          seatFor={seatFor}
          onSeatFor={setSeatFor}
          belowHeader={playedRole === 'owner' ? <TablePicker lang={lang} tables={plan} seating={seatFor !== null} onTable={onTable} /> : undefined}
        />
      )
    ) : null;
  const roleSheet = roleSheetCore ? (
    <>
      <PlacesList lang={lang} places={places} open={placesShown} onOpen={(o) => setPlacesFor(o ? playingKey : null)} onGo={goTo} storyOn={playedRole === 'guest_car' ? undefined : storyOn} onStory={playedRole === 'guest_car' ? undefined : setStoryOn} walkHint={walkActive && !stickOn ? ROLE_TEXT[lang].freeKeys : null} />
      {roleSheetCore}
    </>
  ) : null;
  const roleBottom = role.result ? <ResultCard lang={lang} fs={fs} layout={phoneLayoutProp} result={role.result} onClose={role.closeResult} /> : phoneActive ? null : roleSheet;

  // phone layout: data-phone on the root, the dock, the drawer and the ≡ menu
  const phoneLayout: PhoneLayout | null = phone ? (landscapeNow || phone.layout === 'landscape' ? 'landscape' : phone.layout) : null;
  const phoneAttr = !phoneLayout ? 'off' : phoneLayout === 'landscape' ? 'landscape' : phoneLayout === 'css_rotated' ? 'rotated' : 'portrait';
  const hudLayout = phoneAttr === 'portrait' ? ('portrait' as const) : ('landscape' as const);
  const dock = useMemo(() => (phoneActive ? dockActions(roleCards, playedRole) : []), [phoneActive, roleCards, playedRole]);
  const [breadFor, setBreadFor] = useState<string | null>(null);
  const breadStillOpen = breadFor !== null && roleCards.some((c) => c.ticketId === breadFor && c.breadChoice);
  const onDock = (a: DockAction) => {
    if (a.needs === 'bread' && a.ticketId) setBreadFor(a.ticketId);
    else if (a.action) role.act(a.action);
    else setDrawerOpen(true);
  };
  const phoneToggle = () => {
    if (phoneActive) exitPhone();
    else startPhone();
  };

  const fsButton = (compact: boolean) => <FullscreenButton ref={fsBtnRef} t={t} active={fs} compact={compact} onToggle={toggleFullscreen} />;
  const toggleLang = () => setLang((l) => (l === 'vi' ? 'en' : 'vi'));

  const canvasChildren = (
    <>
      {downtownInView && (
        <p data-testid="osm-credit" className="pointer-events-none absolute bottom-0.5 left-1/2 -translate-x-1/2 z-[5] select-none whitespace-nowrap rounded bg-[#FFFDF9]/75 px-1 text-[9px] leading-4 text-[#5E463E] sm:text-[10px]">
          © OpenStreetMap contributors
        </p>
      )}
      {stickOn && !drawerOpen && !phoneMenuOpen && (
        <div className={`absolute z-[6] ${phoneActive ? 'bottom-[84px]' : 'bottom-3'}`} style={{ left: 'max(12px, var(--sa-l, 0px))' }}>
          <Joystick label={ROLE_TEXT[lang].stick} onChange={freeWalk.stick} />
        </div>
      )}
      {tapRing && (
        <span
          key={tapRing.key}
          aria-hidden="true"
          data-testid="tap-marker"
          data-ok={tapRing.ok ? 'true' : 'false'}
          className={`tap-marker pointer-events-none absolute z-10 h-9 w-9 -ml-[18px] -mt-[18px] rounded-full border-[3px] ${tapRing.ok ? 'border-[#FFD27A] bg-[#FFD27A]/25' : 'border-[#D6453D] bg-[#D6453D]/20'}`}
          style={{ left: tapRing.px, top: tapRing.py }}
        />
      )}
      {status.phase === 'loading' && !errorText && (
        <p role="status" className="absolute inset-0 flex items-center justify-center p-4 text-sm text-[#5E463E] pointer-events-none">
          {t.loading}
        </p>
      )}
      {errorText && (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-sm text-[#241916] bg-[#F6E3C2]">
          <p>
            {t.errorTitle}: {errorText}
          </p>
          {status.phase === 'error' && status.problems.length > 0 && (
            <>
              <p className="font-semibold">{t.missing}:</p>
              <ul className="list-disc text-left text-xs max-h-40 overflow-auto">
                {status.problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {session === 'rehearsal' && !phoneActive && (
        <div data-testid="rehearsal-banner" className={`absolute left-2 right-2 rounded-xl bg-[#2B2440]/90 text-[#FFF4DE] px-3 py-2 text-sm font-bold pointer-events-none ${playing ? 'top-28' : fs ? 'top-14' : 'top-2'}`}>
          {t.rehearsalBanner}
          <span className="block text-[11px] font-medium opacity-90">{t.rehearsalBannerNote}</span>
        </div>
      )}
    </>
  );

  const openingPanel =
    opening.phase !== 'done' ? (
      <div className={phoneActive ? 'absolute left-1/2 -translate-x-1/2 bottom-[72px] z-10 w-[min(70%,520px)] rounded-2xl bg-[#FFFDF9]/95 border border-[#5E463E]/20 p-3' : fs ? 'absolute left-2 right-2 bottom-16 z-10 rounded-2xl bg-[#FFFDF9]/95 border border-[#5E463E]/20 p-3' : 'px-4 pt-2'} data-testid="opening-panel">
        <p role="status" className="text-sm font-semibold text-[#241916]">
          {t.story[opening.phase]}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {opening.phase === 'closed' && (
            <button type="button" disabled={!ready} onClick={doOpenShop} className={BTN_PRIMARY}>
              <DoorOpen className="w-4 h-4" />
              {t.openShop}
            </button>
          )}
          {opening.phase === 'lid_ready' && (
            <button type="button" onClick={doLiftLid} className={BTN_PRIMARY}>
              <Flame className="w-4 h-4" />
              {t.liftLid}
            </button>
          )}
        </div>
        <p className="mt-1 text-[11px] text-[#5E463E]/80">{t.locked}</p>
      </div>
    ) : null;

  const storyControls = (omitRehearse: boolean) =>
    unlocked ? (
      <StoryControls
        t={t}
        ready={ready}
        shopOpen={shopOpen}
        ticketVisible={opening.ticketVisible}
        journalOpen={journalOpen}
        journalCount={journalEntries.length}
        rehearsalOpen={rehearsalOpen}
        rehearsing={session === 'rehearsal'}
        breaking={breaking}
        omitRehearse={omitRehearse}
        onOpenShop={doOpenShop}
        onCloseShop={doCloseShop}
        onLiftLid={doLiftLid}
        onMailbox={doMailbox}
        onTicket={doTicket}
        onJournal={doJournal}
        onToggleRehearsal={() => setRehearsalOpen((o) => !o)}
        onBackToShop={endRehearsalSession}
        onBrb={doBrb}
      />
    ) : null;

  const rehearsalRegion = (
    <>
      {unlocked && rehearsalOpen && (
        <RehearsalPanel
          lang={lang}
          form={form}
          edits={edits}
          running={session === 'rehearsal' && !rehearsalFinished}
          canRerun={report !== null}
          onForm={setForm}
          onEdits={setEdits}
          onStart={startRehearsal}
          onQuick={quickRehearsal}
          onStop={endRehearsalSession}
          onRerun={() => (session === 'rehearsal' ? startRehearsal() : quickRehearsal())}
          onNewSeed={() => setForm((f) => ({ ...f, seed: newSeed(f.seed) }))}
        />
      )}
      {unlocked && report && <RehearsalReport lang={lang} report={report} baseline={baseline} seed={reportSeed} handedOff={handedOff} onHandoff={doHandoff} onClose={() => setReport(null)} onReplay={canReplay ? replayExactly : undefined} />}
    </>
  );

  // the chip and the panel show the pick at once (the sim ramps the real temperature over game time, which a frozen clock never finishes)
  const shownWeather = snapshot ? settledWeather(snapshot.weather) : null;
  const weatherChipNode = (compact: boolean) => (
    <WeatherChip
      weather={shownWeather}
      mode={prefs.weatherMode}
      source={liveWeather ? { source: liveWeather.source, weatherAvailable: liveWeather.weatherAvailable } : null}
      unit={prefs.tempUnit}
      lang={lang}
      compact={compact}
      night={nightPreview}
      onOpen={() => setWeatherOpen((o) => !o)}
    />
  );
  const settingsRegion = (
    <>
      <DeparturesBoard
        open={boardOpen}
        lang={lang}
        localSec={clockSec(snapshot?.localTime)}
        weather={snapshot?.weather.id ?? 'clear'}
        onFly={(home) => {
          setFlyHome(home);
          handleRef.current?.bonusTakeoff();
          pushLog(cityContent.flyMoments[home].log[langRef.current]);
        }}
        onClose={() => setBoardOpen(false)}
      />
      <FlyCard home={flyHome} lang={lang} onClose={() => setFlyHome(null)} />
      <StorePanel
        open={streetOpen}
        lang={lang}
        localSec={clockSec(snapshot?.localTime)}
        rainy={snapshot ? !snapshot.weather.patioOpen : false}
        onShow={(id) => handleRef.current?.focusCity(id)}
        onClose={() => setStreetOpen(false)}
      />
      <WeatherPanel
        open={weatherOpen}
        lang={lang}
        prefs={prefs}
        weather={shownWeather}
        floating={!fs}
        localTime={snapshot?.localTime}
        nowSec={snapshot?.now ?? 0}
        source={liveWeather ? { source: liveWeather.source, weatherAvailable: liveWeather.weatherAvailable } : null}
        reducedMotion={reducedMotion}
        onPrefs={updatePrefs}
        onRetry={() => onRefreshWeather?.()}
        nightPreview={nightPreview}
        onNightPreview={setNightPreview}
        onClose={() => setWeatherOpen(false)}
      />
      <SettingsPanel
        open={settingsOpen}
        prefs={prefs}
        t={t}
        reducedMotion={reducedMotion}
        soundLive={soundLive}
        activeQuality={activeTier}
        onPrefs={updatePrefs}
        onReplayStory={replayStory}
        onOpenCredits={() => setCreditsOpen(true)}
        onClose={() => setSettingsOpen(false)}
        phone={{ active: phoneActive, simulate: !phoneLike, onToggle: phoneToggle }}
      />
      <CreditsPanel open={creditsOpen} t={t} onClose={() => setCreditsOpen(false)} />
      <MenuPanel open={menuOpen} t={t} lang={lang} onClose={() => setMenuOpen(false)} />
    </>
  );
  const journalPanel = <JournalPanel open={journalOpen} entries={journalEntries} persisted={story.journal.persisted} lang={lang} t={t} onClose={() => setJournalOpen(false)} />;

  const rehearsalSheetOpen = unlocked && (rehearsalOpen || report !== null);
  const panelSheetOpen = boardOpen || flyHome !== null || streetOpen || weatherOpen || settingsOpen || creditsOpen || menuOpen || journalOpen;

  return (
    <section
      ref={rootRef}
      data-testid="mini-phoenix-root"
      data-story-glow={guidance.view.glow ?? undefined}
      data-fullscreen={fsMode}
      data-phone={phoneAttr}
      tabIndex={-1}
      onKeyDown={onRootKeyDown}
      className={fs ? `${fsMode === 'fill' ? 'mp-fill ' : ''}overflow-hidden flex flex-col outline-none` : 'rounded-2xl border border-[#5E463E]/20 bg-[#FFFDF9] overflow-hidden flex flex-col outline-none'}
      aria-label={t.scene}
      lang={lang}
    >
      {!fs && (
        <SceneHeader
          t={t}
          onToggleLang={toggleLang}
          actions={
            <>
              {phoneLike && (
                <button type="button" onClick={startPhone} aria-label={t.phone.setting} data-testid="phone-toggle" className={BTN_PLAIN}>
                  <Smartphone className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              {fsButton(false)}
            </>
          }
        />
      )}

      <div className={fs ? 'relative flex-1 min-h-0' : 'relative'}>
        <div
          ref={containerRef}
          className={fs ? 'absolute inset-0 bg-[#F6E3C2]' : 'relative w-full h-[62vh] min-h-[360px] max-h-[760px] bg-[#F6E3C2]'}
          data-testid="mini-phoenix-canvas"
        >
          {canvasChildren}
        </div>

        {playedStaff && <MomentCard lang={lang} model={moment} now={snapshot?.now ?? 0} phone={phoneActive} reduced={reducedMotion} onAct={role.act} />}
        <ClosingOverlay
          lang={lang}
          view={closingBeat.view}
          dayEnd={coupleContent.dayEnd}
          hasReport={report !== null}
          phone={phoneActive}
          cardOpen={closingBeat.cardOpen}
          onSkip={() => handleRef.current?.skipClosing()}
          onNewDay={startNewDay}
          onReport={() => setRehearsalOpen(true)}
          onStay={() => closingBeat.setCardOpen(false)}
        />
        {playing && playedRole && <StoryOverlay lang={lang} view={guidance.view} phone={phoneActive} hidden={phoneActive && moment.card !== null} dots={phoneActive && playedRole === 'guest_walk' && snapshot && playedGuest ? walkChecklist(snapshot, playedGuest).steps : undefined} dotsLabel={ROLE_TEXT[lang].checklist} onDismiss={guidance.dismiss} />}
        <BenchOverlay lang={lang} snapshot={snapshot} role={snapshot && playing ? playedRole : null} phoneMode={phoneActive} portrait={phoneActive ? phoneAttr === 'portrait' : narrow} reducedMotion={reducedMotion} onAct={role.act} />
        {playing && playedRole && !phoneActive && <RoleTopBar lang={lang} label={playedLabel} fs={fs} toast={role.toast} onExit={() => role.exit()} />}
        {fs && (phoneActive ? role.result : playing || role.result) && roleBottom}

        {fs && (
          <>
            {/* top bar: exit, clock, open chip, served, speed, language */}
            {!phoneActive && (
            <FullscreenTopBar
              t={t}
              lang={lang}
              fsButton={fsButton(true)}
              localTime={snapshot?.localTime}
              shopOpen={shopOpen}
              served={snapshot?.counts.served ?? 0}
              showSpeed={unlocked && !playing}
              speed={speed}
              onSpeed={changeSpeed}
              onToggleLang={toggleLang}
            />
            )}

            {unlocked && !playing && !phoneActive && tickets.length > 0 && (
              <div className="absolute top-12 inset-x-0 z-20 bg-[#FFFDF9]/85 pb-1" data-testid="fs-rail">
                <TicketRail t={t} lang={lang} tickets={tickets} focused={focused} archetypeOf={archetypeOf} tableOf={tableOf} onFocus={focusTicket} />
              </div>
            )}

            {openingPanel}

            {cameraOpen && (
              <div role="group" aria-label={t.cameraMenu} data-testid="fs-camera-menu" className="absolute left-2 bottom-16 z-30 w-56 rounded-2xl border border-[#5E463E]/20 bg-[#FFFDF9] p-2 flex flex-col gap-1.5">
                {CAMERA_ORDER.map((key) => (
                  <button key={key} type="button" disabled={!ready} onClick={() => run(key)} className={`${BTN_PLAIN} justify-start`} {...(key === 'interior' ? { 'aria-pressed': inside, 'data-testid': 'fs-camera-interior' } : {})}>
                    {key === 'interior' && inside ? t.buttons.exterior : t.buttons[key]}
                  </button>
                ))}
              </div>
            )}

            {moreOpen && (
              <div
                id="more-sheet"
                data-testid="fs-more-sheet"
                className="absolute inset-x-2 bottom-16 z-30 max-h-[60%] overflow-auto rounded-2xl border border-[#5E463E]/20 bg-[#FFFDF9] pb-3"
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('button')) setMoreOpen(false);
                }}
              >
                {storyControls(true)}
                <div className="px-4 pt-2">
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    aria-expanded={settingsOpen}
                    aria-controls="settings-region"
                    data-testid="open-settings"
                    className={BTN_PLAIN}
                  >
                    <Settings className="w-4 h-4" aria-hidden="true" />
                    {t.settings}
                  </button>
                </div>
              </div>
            )}

            {rolePanel && !playing && (
              <div id="role-region" data-testid="fs-role-sheet" className={`absolute z-30 overflow-auto bg-[#FFFDF9] pb-4 ${phoneActive ? SHEET_PHONE : SHEET_FS}`}>
                {rolePanel}
              </div>
            )}

            {rehearsalSheetOpen && (
              <div id="rehearsal-region" data-testid="fs-rehearsal-sheet" className={`absolute z-30 overflow-auto bg-[#FFFDF9] pb-4 ${phoneActive ? SHEET_PHONE : SHEET_FS}`}>
                {rehearsalRegion}
              </div>
            )}

            {panelSheetOpen && (
              <div id="settings-region" data-testid="fs-panel-sheet" className={`absolute z-30 overflow-auto bg-[#FFFDF9] pb-4 ${phoneActive ? SHEET_PHONE : SHEET_FS}`}>
                {settingsRegion}
                {journalPanel}
              </div>
            )}

            {/* the log stays mounted and live in every mode; the drawer only hides it visually */}
            <div id="log-drawer" className={logOpen ? `absolute z-30 overflow-auto rounded-2xl border border-[#5E463E]/20 bg-[#FFFDF9] p-2 ${phoneActive ? 'left-[5%] right-[5%] top-[10%] max-h-[80%]' : 'inset-x-2 bottom-16 max-h-[45%]'}` : 'sr-only'}>
              {logOpen && phoneActive && (
                <button type="button" onClick={() => setLogOpen(false)} className={`${BTN_PLAIN} mb-1`} data-testid="phone-log-close">
                  {t.phone.close}
                </button>
              )}
              <ActivityLog t={t} lines={log} />
            </div>

            {/* bottom bar: camera menu, rehearsal, role, log drawer, more (the role sheet takes its place while playing) */}
            {!playing && !phoneActive && (
            <FullscreenBottomBar
              t={t}
              ready={ready}
              unlocked={unlocked}
              cameraOpen={cameraOpen}
              rehearsalOpen={rehearsalOpen}
              logOpen={logOpen}
              moreOpen={moreOpen}
              roleButton={roleButton}
              onCamera={() => { setCameraOpen((o) => !o); setMoreOpen(false); setLogOpen(false); }}
              onRehearsal={() => setRehearsalOpen((o) => !o)}
              onCloseOthers={() => { setCameraOpen(false); setMoreOpen(false); setLogOpen(false); }}
              onLog={() => { setLogOpen((o) => !o); setCameraOpen(false); setMoreOpen(false); }}
              onMore={() => { setMoreOpen((o) => !o); setCameraOpen(false); setLogOpen(false); }}
            />
            )}

            {phoneActive && (
              <PhoneLayer
                t={t}
                lang={lang}
                layout={hudLayout}
                reducedMotion={reducedMotion}
                ready={ready}
                unlocked={unlocked}
                inside={inside}
                localTime={snapshot?.localTime}
                weatherChip={weatherChipNode(true)}
                shopOpen={shopOpen}
                speed={speed}
                snapshot={snapshot}
                playedRole={snapshot && playing ? playedRole : null}
                playedGuest={playedGuest}
                roleLabel={playedLabel}
                toast={moment.card !== null ? null : role.toast}
                rehearsal={session === 'rehearsal'}
                dock={dock}
                cardCount={roleCards.length}
                drawerOpen={drawerOpen}
                drawerTitle={playedLabel}
                drawerContent={roleSheet}
                onDrawer={setDrawerOpen}
                onMenu={() => setPhoneMenuOpen(true)}
                onBack={() => role.exit()}
                onSpeed={changeSpeed}
                onCamera={run}
                onToggleInterior={toggleInterior}
                onTryRole={() => role.setPanelOpen((o) => !o)}
                onAct={role.act}
                onDock={onDock}
                onCardsOverflow={() => setDrawerOpen(true)}
              >
                {breadStillOpen && breadFor && <BreadChoice lang={lang} ticketId={breadFor} onAct={role.act} onClose={() => setBreadFor(null)} />}
                {phoneMenuOpen && (
                  <PhoneMenu
                    t={t}
                    ready={ready}
                    unlocked={unlocked}
                    inside={inside}
                    lang={lang}
                    speedSelect={
                      unlocked && !playing ? (
                        <select aria-label={t.speed} value={speed} onChange={(e) => changeSpeed(Number(e.target.value))} className="min-h-[44px] rounded-lg border border-[#5E463E]/20 bg-white px-1 text-[#241916]">
                          <option value={0}>{t.pause}</option>
                          {[...new Set([15, 30, 60, 120, 300, speed])].filter((v) => v > 0).sort((a, b) => a - b).map((v) => (
                            <option key={v} value={v}>
                              ×{v}
                            </option>
                          ))}
                        </select>
                      ) : null
                    }
                    storyControls={storyControls(true)}
                    ticketRail={unlocked && !playing && tickets.length > 0 ? <TicketRail t={t} lang={lang} tickets={tickets} focused={focused} archetypeOf={archetypeOf} tableOf={tableOf} onFocus={focusTicket} /> : null}
                    onCamera={run}
                    onToggleRehearsal={() => setRehearsalOpen((o) => !o)}
                    onLog={() => setLogOpen(true)}
                    onSettings={() => setSettingsOpen(true)}
                    onToggleLang={toggleLang}
                    onExit={exitPhone}
                    onClose={() => setPhoneMenuOpen(false)}
                  />
                )}
                {phoneLayout === 'rotate_prompt' && <RotatePrompt t={t} reducedMotion={reducedMotion} onRotateForMe={() => setPhone((c) => (c ? { ...c, layout: 'css_rotated' } : c))} onPlayUpright={() => setPhone((c) => (c ? { ...c, layout: 'portrait' } : c))} />}
              </PhoneLayer>
            )}
          </>
        )}
      </div>

      {!fs && (
        <>
          {roleBottom}

          {!playing && !role.result && <p className="px-4 pt-2 text-xs text-[#5E463E]">{t.hint}</p>}

          {/* story status and the one big action of the opening */}
          {openingPanel}

          <ul className="sr-only" aria-label={t.staffRoles} data-testid="staff-roles">
            {staffLabels(snapshot, staffContent.staff, rolesContent, lang).map((l) => (
              <li key={l.id}>{l.text}</li>
            ))}
          </ul>

          <ClockBar chip={weatherChipNode(false)} t={t} localTime={snapshot?.localTime} served={snapshot?.counts.served ?? 0} unlocked={unlocked} speed={speed} swap={swapText} onSpeed={changeSpeed} />

          {unlocked && <TicketRail t={t} lang={lang} tickets={tickets} focused={focused} archetypeOf={archetypeOf} tableOf={tableOf} onFocus={focusTicket} />}

          {/* the control bar: every tappable thing in the scene is also a labeled button here */}
          {storyControls(false)}

          <div id="rehearsal-region">{rehearsalRegion}</div>

          <CameraBar t={t} ready={ready} inside={inside} settingsOpen={settingsOpen} onCamera={run} onToggleSettings={() => setSettingsOpen((o) => !o)} role={roleButton} />

          <div id="role-region">{rolePanel}</div>

          <div id="settings-region">{settingsRegion}</div>

          {journalPanel}

          <div className="px-4 pb-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#5E463E] mb-1">{t.log}</h3>
            <ActivityLog t={t} lines={log} />
          </div>
        </>
      )}

      {phoneLike && prefs.phoneMode === null && !phoneActive && <PhoneChooser t={t} onYes={startPhone} onNo={() => updatePrefs({ ...prefs, phoneMode: 'off' })} />}
      {prefs.phoneMode === 'on' && !phoneActive && <TapToPlay t={t} onTap={startPhone} />}

      {roleDialog && dialogRole && (
        <TryRoleDialog
          lang={lang}
          label={dialogLabel}
          role={dialogRole}
          offerFullscreen={narrow && !fs}
          onYes={role.confirm}
          onNo={role.cancel}
        />
      )}

      <FirstTicketModal open={ticketOpen} openedAtLabel={openedAtLabel} onClose={() => setTicketOpen(false)} />
      <ApologyModal open={letterOpen} onClose={() => setLetterOpen(false)} />
    </section>
  );
};
