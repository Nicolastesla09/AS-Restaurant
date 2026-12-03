import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createMiniPhoenix, type MiniPhoenix, type PresetName, type SceneStatus } from '../../diorama/index.ts';
import type { SimEvent, SimSnapshot } from '../../sim/types.ts';
import { describeEvent, railTickets, ticketLabel } from './activityLog.ts';

type Lang = 'vi' | 'en';

const TEXT = {
  vi: {
    title: 'Mini Phoenix',
    subtitle: 'Bản dựng thử — cảnh 3D đang được xây dựng',
    scene: 'Cảnh Mini Phoenix',
    sceneHelp: 'Cảnh Mini Phoenix. Kéo để di chuyển, cuộn hoặc chụm hai ngón để thu phóng. Phím mũi tên để di chuyển, dấu cộng và dấu trừ để thu phóng, số 0 để về giữa.',
    toggleLang: 'English',
    toggleLangLabel: 'Switch to English',
    log: 'Nhật ký hoạt động',
    logEmpty: 'Chưa có hoạt động nào.',
    loading: 'Đang tải cảnh…',
    errorTitle: 'Không thể khởi tạo cảnh 3D',
    missing: 'Thiếu các nút trong mô hình',
    hint: 'Kéo để di chuyển · cuộn hoặc chụm để thu phóng',
    buttons: { zoomIn: 'Phóng to', zoomOut: 'Thu nhỏ', center: 'Về giữa', kitchen: 'Theo dõi bếp', lane: 'Theo dõi làn xe' },
    announce: { zoomIn: 'Đã phóng to', zoomOut: 'Đã thu nhỏ', center: 'Camera về giữa cảnh', kitchen: 'Camera đang theo dõi bếp', lane: 'Camera đang theo dõi làn xe' },
    ready: 'Cảnh đã sẵn sàng',
    rail: 'Phiếu đang làm',
    railEmpty: 'Chưa có phiếu nào.',
    railTap: 'Chạm để xem khách',
    clock: 'Giờ trong quán',
    served: 'Đã phục vụ',
    speed: 'Tốc độ',
    pause: 'Tạm dừng',
    quality: 'Chất lượng',
    qualityAuto: 'Tự động',
  },
  en: {
    title: 'Mini Phoenix',
    subtitle: 'Preview build — the 3D scene is under construction',
    scene: 'Mini Phoenix scene',
    sceneHelp: 'Mini Phoenix scene. Drag to pan, scroll or pinch to zoom. Arrow keys pan, plus and minus zoom, 0 recenters.',
    toggleLang: 'Tiếng Việt',
    toggleLangLabel: 'Chuyển sang tiếng Việt',
    log: 'Activity log',
    logEmpty: 'No activity yet.',
    loading: 'Loading the scene…',
    errorTitle: 'Could not start the 3D scene',
    missing: 'Missing nodes in the model',
    hint: 'Drag to pan · scroll or pinch to zoom',
    buttons: { zoomIn: 'Zoom in', zoomOut: 'Zoom out', center: 'Recenter', kitchen: 'Follow kitchen', lane: 'Follow drive-thru lane' },
    announce: { zoomIn: 'Zoomed in', zoomOut: 'Zoomed out', center: 'Camera recentered', kitchen: 'Camera following the kitchen', lane: 'Camera following the drive-thru lane' },
    ready: 'Scene ready',
    rail: 'Order tickets',
    railEmpty: 'No tickets yet.',
    railTap: 'Tap to find the guest',
    clock: 'Shop time',
    served: 'Served',
    speed: 'Speed',
    pause: 'Pause',
    quality: 'Quality',
    qualityAuto: 'Auto',
  },
} as const;

type ButtonKey = keyof (typeof TEXT)['vi']['buttons'];
const ORDER: ButtonKey[] = ['zoomIn', 'zoomOut', 'center', 'kitchen', 'lane'];
const PRESETS: Record<'center' | 'kitchen' | 'lane', PresetName> = { center: 'center', kitchen: 'kitchen', lane: 'lane' };
const MAX_LOG = 12;

/** React host for src/diorama plus the HUD frame: camera buttons, status and the aria-live activity log. */
export const MiniPhoenixView: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<MiniPhoenix | null>(null);
  const [lang, setLang] = useState<Lang>('vi');
  const [status, setStatus] = useState<SceneStatus>({ phase: 'loading' });
  const [startError, setStartError] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [snapshot, setSnapshot] = useState<SimSnapshot | null>(null);
  const [speed, setSpeed] = useState(15);
  const [focused, setFocused] = useState<string | null>(null);
  const archetypes = useRef(new Map<string, string>());
  const [archetypeNames, setArchetypeNames] = useState<Record<string, string>>({});
  const t = TEXT[lang];
  const langRef = useRef(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  const announce = useCallback((key: keyof (typeof TEXT)['vi']['announce'] | 'ready') => {
    const tx = TEXT[langRef.current];
    const line = key === 'ready' ? tx.ready : tx.announce[key];
    setLog((l) => [line, ...l].slice(0, MAX_LOG));
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    try {
      const handle = createMiniPhoenix(container, {
        simulate: true,
        ariaLabel: TEXT.vi.sceneHelp,
        onSnapshot: (snap) => setSnapshot(snap),
        onEvents: (events: SimEvent[]) => {
          const lines: string[] = [];
          const arrivals: Record<string, string> = {};
          for (const e of events) {
            if (e.type === 'guest_arrived') {
              archetypes.current.set(e.guestId, e.archetype);
              arrivals[e.guestId] = e.archetype;
            }
            const line = describeEvent(e, langRef.current, (id) => archetypes.current.get(id));
            if (line) lines.push(line);
          }
          if (Object.keys(arrivals).length > 0) setArchetypeNames((m) => ({ ...m, ...arrivals }));
          if (lines.length > 0) setLog((l) => [...lines.reverse(), ...l].slice(0, MAX_LOG));
        },
        onStatus: (s) => {
          setStatus(s);
          if (s.phase === 'ready') announce('ready');
        },
      });
      handleRef.current = handle;
      if (import.meta.env.DEV) (window as unknown as { __miniPhoenix?: MiniPhoenix }).__miniPhoenix = handle; // dev-only hook for screenshots
      return () => {
        handleRef.current = null;
        handle.dispose();
      };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      queueMicrotask(() => setStartError(message));
    }
  }, [announce]);

  useEffect(() => {
    containerRef.current?.querySelector('canvas')?.setAttribute('aria-label', t.sceneHelp);
  }, [t, status.phase]);

  const run = (key: ButtonKey) => {
    const h = handleRef.current;
    if (!h) return;
    if (key === 'zoomIn') h.zoomIn();
    else if (key === 'zoomOut') h.zoomOut();
    else h.setPreset(PRESETS[key]);
    announce(key);
  };

  const changeSpeed = (value: number) => {
    setSpeed(value);
    handleRef.current?.setSpeed(value);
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

  const ready = status.phase === 'ready' && !startError;
  const errorText = startError ?? (status.phase === 'error' ? status.message : null);

  return (
    <section
      className="rounded-2xl border border-[#5E463E]/20 bg-[#FFFDF9] overflow-hidden flex flex-col"
      aria-label={t.scene}
      lang={lang}
    >
      <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#5E463E]/15">
        <div>
          <h2 className="font-display text-lg font-bold text-[#241916]">{t.title}</h2>
          <p className="text-xs text-[#5E463E]">{t.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}
          aria-label={t.toggleLangLabel}
          className="min-h-[40px] px-3 rounded-full border border-[#C24522]/30 text-sm font-semibold text-[#C24522]"
        >
          {t.toggleLang}
        </button>
      </header>

      <div
        ref={containerRef}
        className="relative w-full h-[62vh] min-h-[360px] max-h-[760px] bg-[#F6E3C2]"
        data-testid="mini-phoenix-canvas"
      >
        {status.phase === 'loading' && !errorText && (
          <p role="status" className="absolute inset-0 flex items-center justify-center p-4 text-sm text-[#5E463E] pointer-events-none">
            {t.loading}
          </p>
        )}
        {errorText && (
          <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-sm text-[#241916] bg-[#F6E3C2]">
            <p>{t.errorTitle}: {errorText}</p>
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
      </div>
      <p className="px-4 pt-2 text-xs text-[#5E463E]">{t.hint}</p>

      <div className="px-4 pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5E463E]" aria-label={t.clock}>
        <span>
          {t.clock}: <strong>{snapshot?.localTime ?? '--:--'}</strong>
        </span>
        <span>
          {t.served}: <strong>{snapshot?.counts.served ?? 0}</strong>
        </span>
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
          </select>
        </label>
        <label className="flex items-center gap-2">
          {t.quality}
          <select
            defaultValue="auto"
            onChange={(e) => handleRef.current?.setQuality(e.target.value as 'auto' | 'low' | 'medium' | 'high')}
            className="min-h-[36px] rounded-lg border border-[#5E463E]/20 bg-white px-2"
          >
            <option value="auto">{t.qualityAuto}</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </label>
      </div>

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

      <nav className="flex flex-wrap gap-2 px-4 py-3 border-t border-[#5E463E]/15" aria-label={t.scene}>
        {ORDER.map((key) => (
          <button
            key={key}
            type="button"
            disabled={!ready}
            onClick={() => run(key)}
            className="min-h-[44px] px-3 rounded-xl border border-[#5E463E]/20 text-sm text-[#5E463E] disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C24522]"
          >
            {t.buttons[key]}
          </button>
        ))}
      </nav>

      <div className="px-4 pb-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#5E463E] mb-1">{t.log}</h3>
        <div
          role="log"
          aria-live="polite"
          aria-label={t.log}
          className="min-h-[56px] rounded-xl bg-[#F3EAE0]/70 px-3 py-2 text-sm text-[#5E463E]"
        >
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
    </section>
  );
};
