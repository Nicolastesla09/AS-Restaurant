import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createMiniPhoenix, type MiniPhoenix, type PresetName, type SceneStatus } from '../../diorama/index.ts';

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
        ariaLabel: TEXT.vi.sceneHelp,
        onStatus: (s) => {
          setStatus(s);
          if (s.phase === 'ready') announce('ready');
        },
      });
      handleRef.current = handle;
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
