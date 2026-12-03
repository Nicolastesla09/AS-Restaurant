import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookHeart, DoorClosed, DoorOpen, Dumbbell, Flame, Home, Mailbox, Receipt, Settings, Timer } from 'lucide-react';
import { dialogueContent, recipesContent } from '../../content/index.ts';
import { createMiniPhoenix, type HotspotId, type MiniPhoenix, type PresetName, type SceneStatus, type SessionKind } from '../../diorama/index.ts';
import type { PhoenixDate } from '../../diorama/sky.ts';
import { applyRecipeEdits, defaultForm, formToInputs, newSeed, rehearsalPhase, sanitizeForm, type RecipeEdits, type RehearsalForm } from '../../rehearsal/form.ts';
import { isPerfectRush, prepHandoff, type PrepHandoff } from '../../rehearsal/report.ts';
import { runRehearsalReport } from '../../rehearsal/run.ts';
import { cueFor, CueGate } from '../../services/sceneAudio.ts';
import { soundService } from '../../services/soundService.ts';
import { ambientInputs } from '../../story/ambient.ts';
import type { SimEvent, SimReport, SimSnapshot, StaffId } from '../../sim/types.ts';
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
import { archetypeName, describeEvent, railTickets, ticketLabel } from './activityLog.ts';
import { FirstTicketModal } from './FirstTicketModal.tsx';
import { CreditsPanel } from './Hud/CreditsPanel.tsx';
import { JournalPanel } from './Hud/JournalPanel.tsx';
import { loadPrefs, savePrefs, type Prefs } from './Hud/prefs.ts';
import { RehearsalPanel } from './Hud/RehearsalPanel.tsx';
import { RehearsalReport } from './Hud/RehearsalReport.tsx';
import { SettingsPanel } from './Hud/SettingsPanel.tsx';
import { HUD_TEXT, type Lang } from './Hud/text.ts';

type ButtonKey = keyof (typeof HUD_TEXT)['vi']['buttons'];
const ORDER: ButtonKey[] = ['zoomIn', 'zoomOut', 'center', 'kitchen', 'lane'];
const PRESETS: Record<'center' | 'kitchen' | 'lane', PresetName> = { center: 'center', kitchen: 'kitchen', lane: 'lane' };
const MAX_LOG = 14;
/** The ambient shop of the gift scene (busier than the rehearsal default; see src/content/ambient.json). */
const STORY_BASE = ambientInputs();
/** A BRB lasts five game minutes unless Anh or Son comes back earlier. */
const BRB_SEC = 5 * 60;

const BTN =
  'min-h-[44px] px-3 rounded-xl border text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C24522]';
const BTN_PLAIN = `${BTN} border-[#5E463E]/20 text-[#5E463E] bg-white`;
const BTN_PRIMARY = `${BTN} border-[#C24522] bg-[#C24522] text-[#FFFDF9]`;

/** `?date=YYYY-MM-DD` sets the calendar day of the sun (screenshots, tests); otherwise today in Phoenix. */
function dateFromQuery(query: string): PhoenixDate | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(new URLSearchParams(query).get('date') ?? '');
  return m ? { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) } : undefined;
}

/** React host for src/diorama plus the HUD: story buttons, camera buttons, status and the aria-live activity log. */
interface MiniPhoenixViewProps {
  /** Read-only hand-off of a rehearsal's dish counts to the Prep Advisor. */
  onPrepHandoff?: (handoff: PrepHandoff) => void;
}

export const MiniPhoenixView: React.FC<MiniPhoenixViewProps> = ({ onPrepHandoff }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<MiniPhoenix | null>(null);
  const [lang, setLang] = useState<Lang>('vi');
  const [status, setStatus] = useState<SceneStatus>({ phase: 'loading' });
  const [startError, setStartError] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [snapshot, setSnapshot] = useState<SimSnapshot | null>(null);
  const [speed, setSpeed] = useState(15);
  const [focused, setFocused] = useState<string | null>(null);
  const handleHotspotRef = useRef<(id: HotspotId) => void>(() => undefined);
  const archetypes = useRef(new Map<string, string>());
  const [archetypeNames, setArchetypeNames] = useState<Record<string, string>>({});
  const [prefs, setPrefs] = useState<Prefs>(() => loadPrefs());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [soundLive, setSoundLive] = useState(false);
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
  const rehearsalClosedRef = useRef(false);
  const rehearsalFinishedRef = useRef(false);
  const speedByKind = useRef<Record<SessionKind, number>>({ story: 15, rehearsal: 60 });
  const sessionRef = useRef<SessionKind>('story');
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);
  const snapshotRef = useRef<SimSnapshot | null>(null);
  const finishRehearsalRef = useRef<(snap: SimSnapshot) => void>(() => undefined);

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
          setShopOpen(snap.open);
          if (kind === 'story') applyEffects(story.snapshot('story', snap));
          else finishRehearsalRef.current(snap);
        },
        onEvents: (events: SimEvent[], kind) => {
          const lines: string[] = [];
          for (const e of events) {
            if (e.type === 'guest_arrived') archetypes.current.set(e.guestId, e.archetype);
            const line = describeEvent(e, langRef.current, (id) => archetypes.current.get(id));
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
          const effects = story.events(kind, events);
          if (story.lastJournalEntries.length > 0) setJournalEntries([...story.journal.entries]);
          if (lines.length > 0) pushLog(...lines);
          if (effects.length > 0) applyEffects(effects);
        },
        onBubble: (b, kind) => {
          if (kind !== sessionRef.current) return;
          const who = b.speaker === 'son' ? HUD_TEXT[langRef.current].who.son : b.speaker === 'anh' ? HUD_TEXT[langRef.current].who.anh : archetypeName(archetypes.current.get(b.speaker) ?? '', langRef.current) || (langRef.current === 'vi' ? 'Khách' : 'Guest');
          pushLog(`${who}: “${b.text}”`);
        },
        onHotspot: (id) => handleHotspotRef.current(id),
        onSky: (state) => soundService.setNight(state.lights),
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
  }, [announce, applyEffects, config, pushLog, story]);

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
    if (!ready) return;
    handleRef.current?.setNameTags(prefs.nameTags);
    handleRef.current?.setQuality(prefs.quality);
  }, [ready, prefs.nameTags, prefs.quality]);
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
    pushLog(HUD_TEXT[langRef.current].log_actions.liftLid);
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
    h.endRehearsal();
    sessionRef.current = 'story';
    setSession('story');
    setSnapshot(null);
    setSpeed(speedByKind.current.story);
    h.setSpeed(speedByKind.current.story);
    pushLog(HUD_TEXT[langRef.current].log_actions.rehearsalEnd);
  }, [pushLog]);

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
  const baselineFor = (seed: number): SimReport | null => (report && reportSeed === seed ? report : null);

  const startRehearsal = useCallback(() => {
    const h = handleRef.current;
    if (!h || !story.state.unlocked) return;
    const f = sanitizeForm(form);
    setForm(f);
    setBaseline(baselineFor(f.seed));
    if (sessionRef.current === 'rehearsal') h.endRehearsal();
    const ok = h.beginRehearsal({ inputs: formToInputs(f), seed: f.seed, open: true, speed: f.speed, recipes: applyRecipeEdits(recipesContent, edits) });
    if (!ok) return;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, edits, report, reportSeed, story, pushLog]);

  const quickRehearsal = useCallback(() => {
    if (!story.state.unlocked) return;
    const f = sanitizeForm(form);
    setForm(f);
    setBaseline(baselineFor(f.seed));
    setReport(runRehearsalReport(f, edits));
    setReportSeed(f.seed);
    setHandedOff(false);
    pushLog(HUD_TEXT[langRef.current].log_actions.rehearsalQuick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, edits, report, reportSeed, story, pushLog]);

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

  useEffect(() => {
    handleHotspotRef.current = (id) => {
      if (id === 'sign') {
        if (story.state.phase === 'closed' || story.state.unlocked) {
          if (story.state.phase !== 'closed' && snapshotRef.current?.open) doCloseShop();
          else doOpenShop();
        }
      } else if (id === 'pot') doLiftLid();
      else if (id === 'mailbox') doMailbox();
      else if (id === 'ticket') doTicket();
    };
  }, [doCloseShop, doLiftLid, doMailbox, doOpenShop, doTicket, story]);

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
  const tickets = snapshot ? railTickets(snapshot.tickets) : [];
  const archetypeOf = (guestId: string) => snapshot?.guests.find((g) => g.id === guestId)?.archetype ?? archetypeNames[guestId];
  const breaking = onBreak[session];
  const openedAtLabel = story.firstVisitAt ? new Date(story.firstVisitAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US') : undefined;

  return (
    <section className="rounded-2xl border border-[#5E463E]/20 bg-[#FFFDF9] overflow-hidden flex flex-col" aria-label={t.scene} lang={lang}>
      <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#5E463E]/15">
        <div>
          <h2 className="font-display text-lg font-bold text-[#241916]">{t.title}</h2>
          <p className="text-xs text-[#5E463E]">{t.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}
          aria-label={t.toggleLangLabel}
          className="min-h-[44px] px-3 rounded-full border border-[#C24522]/30 text-sm font-semibold text-[#C24522]"
        >
          {t.toggleLang}
        </button>
      </header>

      <div ref={containerRef} className="relative w-full h-[62vh] min-h-[360px] max-h-[760px] bg-[#F6E3C2]" data-testid="mini-phoenix-canvas">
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
        {session === 'rehearsal' && (
          <div data-testid="rehearsal-banner" className="absolute top-2 left-2 right-2 rounded-xl bg-[#2B2440]/90 text-[#FFF4DE] px-3 py-2 text-sm font-bold pointer-events-none">
            {t.rehearsalBanner}
            <span className="block text-[11px] font-medium opacity-90">{t.rehearsalBannerNote}</span>
          </div>
        )}
      </div>
      <p className="px-4 pt-2 text-xs text-[#5E463E]">{t.hint}</p>

      {/* story status and the one big action of the opening */}
      {opening.phase !== 'done' && (
        <div className="px-4 pt-2" data-testid="opening-panel">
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
      )}

      <div className="px-4 pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5E463E]" aria-label={t.clock}>
        <span>
          {t.clock}: <strong>{snapshot?.localTime ?? '--:--'}</strong>
        </span>
        <span>
          {t.served}: <strong>{snapshot?.counts.served ?? 0}</strong>
        </span>
        {unlocked && (
          <>
            <label className="flex items-center gap-2">
              {t.speed}
              <select
                value={speed}
                onChange={(e) => changeSpeed(Number(e.target.value))}
                className="min-h-[36px] rounded-lg border border-[#5E463E]/20 bg-white px-2"
              >
                <option value={0}>{t.pause}</option>
                <option value={15}>×15</option>
                <option value={30}>×30</option>
                <option value={60}>×60</option>
                <option value={120}>×120</option>
                <option value={300}>×300</option>
              </select>
            </label>
          </>
        )}
      </div>

      {unlocked && (
        <div className="px-4 pt-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#5E463E] mb-1">{t.rail}</h3>
          {tickets.length === 0 ? (
            <p className="text-xs text-[#5E463E]/80">{t.railEmpty}</p>
          ) : (
            <ul className="flex gap-2 overflow-x-auto pb-1" aria-label={t.rail}>
              {tickets.map((ticket) => (
                <li key={ticket.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => focusTicket(ticket.guestId)}
                    aria-pressed={focused === ticket.guestId}
                    aria-label={`${ticketLabel(ticket, archetypeOf(ticket.guestId), lang)}. ${t.railTap}`}
                    className={`min-h-[44px] max-w-[15rem] px-3 py-1 rounded-xl border text-left text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C24522] ${
                      focused === ticket.guestId ? 'border-[#C24522] bg-[#FFF4DE]' : 'border-[#5E463E]/20 bg-white'
                    }`}
                  >
                    {ticketLabel(ticket, archetypeOf(ticket.guestId), lang)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* the control bar: every tappable thing in the scene is also a labeled button here */}
      {unlocked && (
        <nav className="flex flex-wrap gap-2 px-4 pt-3" aria-label={t.scene} data-testid="story-controls">
          {shopOpen ? (
            <button type="button" disabled={!ready} onClick={doCloseShop} className={BTN_PLAIN}>
              <DoorClosed className="w-4 h-4" />
              {t.closeShop}
            </button>
          ) : (
            <button type="button" disabled={!ready} onClick={doOpenShop} className={BTN_PRIMARY}>
              <DoorOpen className="w-4 h-4" />
              {t.openShop}
            </button>
          )}
          <button type="button" disabled={!ready} onClick={doLiftLid} className={BTN_PLAIN}>
            <Flame className="w-4 h-4" />
            {t.liftLid}
          </button>
          <button type="button" disabled={!ready} onClick={doMailbox} className={BTN_PLAIN}>
            <Mailbox className="w-4 h-4" />
            {t.mailbox}
          </button>
          {opening.ticketVisible && (
            <button type="button" disabled={!ready} onClick={doTicket} className={BTN_PLAIN}>
              <Receipt className="w-4 h-4" />
              {t.firstTicket}
            </button>
          )}
          <button type="button" disabled={!ready} onClick={doJournal} aria-expanded={journalOpen} className={BTN_PLAIN}>
            <BookHeart className="w-4 h-4" />
            {t.journal}
            <span className="tabular-nums text-xs text-[#C24522]">{journalEntries.length}</span>
          </button>
          <button type="button" disabled={!ready} onClick={() => setRehearsalOpen((o) => !o)} aria-expanded={rehearsalOpen} aria-controls="rehearsal-region" className={BTN_PLAIN}>
            <Dumbbell className="w-4 h-4" />
            {t.rehearse}
          </button>
          {session === 'rehearsal' && (
            <button type="button" onClick={endRehearsalSession} className={BTN_PRIMARY}>
              <Home className="w-4 h-4" />
              {t.backToShop}
            </button>
          )}
          {(['anh', 'son'] as const).map((who) => {
            const away = breaking.includes(who);
            return (
              <button key={who} type="button" disabled={!ready} onClick={() => doBrb(who)} aria-pressed={away} className={BTN_PLAIN}>
                <Timer className="w-4 h-4" />
                {who === 'anh' ? (away ? t.backAnh : t.brbAnh) : away ? t.backSon : t.brbSon}
              </button>
            );
          })}
        </nav>
      )}

      <div id="rehearsal-region">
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
        {unlocked && report && <RehearsalReport lang={lang} report={report} baseline={baseline} seed={reportSeed} handedOff={handedOff} onHandoff={doHandoff} onClose={() => setReport(null)} />}
      </div>

      <nav className="flex flex-wrap gap-2 px-4 py-3 border-t border-[#5E463E]/15 mt-3" aria-label={t.scene}>
        {ORDER.map((key) => (
          <button key={key} type="button" disabled={!ready} onClick={() => run(key)} className={BTN_PLAIN}>
            {t.buttons[key]}
          </button>
        ))}
        <button type="button" onClick={() => setSettingsOpen((o) => !o)} aria-expanded={settingsOpen} aria-controls="settings-region" className={BTN_PLAIN} data-testid="open-settings">
          <Settings className="w-4 h-4" aria-hidden="true" />
          {t.settings}
        </button>
      </nav>

      <div id="settings-region">
        <SettingsPanel
          open={settingsOpen}
          prefs={prefs}
          t={t}
          reducedMotion={reducedMotion}
          soundLive={soundLive}
          onPrefs={updatePrefs}
          onOpenCredits={() => setCreditsOpen(true)}
          onClose={() => setSettingsOpen(false)}
        />
        <CreditsPanel open={creditsOpen} t={t} onClose={() => setCreditsOpen(false)} />
      </div>

      <JournalPanel open={journalOpen} entries={journalEntries} persisted={story.journal.persisted} lang={lang} t={t} onClose={() => setJournalOpen(false)} />

      <div className="px-4 pb-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#5E463E] mb-1">{t.log}</h3>
        <div role="log" aria-live="polite" aria-label={t.log} className="min-h-[56px] rounded-xl bg-[#F3EAE0]/70 px-3 py-2 text-sm text-[#5E463E]">
          {log.length === 0 ? (
            <span className="sr-only">{t.logEmpty}</span>
          ) : (
            <ul>
              {log.map((line, i) => (
                <li key={`${i}-${line}`}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <FirstTicketModal open={ticketOpen} openedAtLabel={openedAtLabel} onClose={() => setTicketOpen(false)} />
      <ApologyModal open={letterOpen} onClose={() => setLetterOpen(false)} />
    </section>
  );
};
