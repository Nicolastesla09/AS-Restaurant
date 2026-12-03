import React, { useEffect, useRef, useState } from 'react';
import { createMiniPhoenix } from '../../diorama/index.ts';

type Lang = 'vi' | 'en';

const TEXT = {
  vi: {
    title: 'Mini Phoenix',
    subtitle: 'Bản dựng thử — cảnh 3D đang được xây dựng',
    scene: 'Cảnh Mini Phoenix',
    toggleLang: 'English',
    toggleLangLabel: 'Switch to English',
    log: 'Nhật ký hoạt động',
    logEmpty: 'Chưa có hoạt động nào.',
    errorTitle: 'Không thể khởi tạo cảnh 3D',
    buttons: ['Phóng to', 'Thu nhỏ', 'Về giữa', 'Theo dõi bếp', 'Theo dõi làn xe'],
  },
  en: {
    title: 'Mini Phoenix',
    subtitle: 'Preview build — the 3D scene is under construction',
    scene: 'Mini Phoenix scene',
    toggleLang: 'Tiếng Việt',
    toggleLangLabel: 'Chuyển sang tiếng Việt',
    log: 'Activity log',
    logEmpty: 'No activity yet.',
    errorTitle: 'Could not start the 3D scene',
    buttons: ['Zoom in', 'Zoom out', 'Recenter', 'Follow kitchen', 'Follow drive-thru lane'],
  },
} as const;

/** React host for src/diorama plus the empty HUD frame (M0). */
export const MiniPhoenixView: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [lang, setLang] = useState<Lang>('vi');
  const [error, setError] = useState<string | null>(null);
  const t = TEXT[lang];

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    try {
      const handle = createMiniPhoenix(container);
      return () => handle.dispose();
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      queueMicrotask(() => setError(message));
    }
  }, []);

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

      <div ref={containerRef} className="relative w-full h-[420px] bg-[#E9C79A]" data-testid="mini-phoenix-canvas">
        {error && (
          <p role="alert" className="absolute inset-0 flex items-center justify-center p-4 text-sm text-[#241916]">
            {t.errorTitle}: {error}
          </p>
        )}
      </div>

      <nav className="flex flex-wrap gap-2 px-4 py-3 border-t border-[#5E463E]/15" aria-label={t.scene}>
        {t.buttons.map((label) => (
          <button
            key={label}
            type="button"
            disabled
            className="min-h-[44px] px-3 rounded-xl border border-[#5E463E]/20 text-sm text-[#5E463E] disabled:opacity-50"
          >
            {label}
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
          <span className="sr-only">{t.logEmpty}</span>
        </div>
      </div>
    </section>
  );
};
