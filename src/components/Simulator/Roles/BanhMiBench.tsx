import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import { banhMiContent } from '../../../content/index.ts';
import type { BanhMiPart, BanhMiSpec, PlayerAction } from '../../../sim/types.ts';
import type { Lang } from '../Hud/text.ts';
import { BENCH_COLOURS, drawnLayers, phieuChips, stepTrays, suggestedStep, trayOn, trayValue, type BenchTray } from './benchModel.ts';
import { fmt, ROLE_TEXT } from './roleText.ts';

export interface BanhMiBenchProps {
  lang: Lang;
  ticketId: string;
  /** What has been set on the bread so far (parts nobody touched are undefined). */
  parts: Partial<BanhMiSpec>;
  /** The phiếu: what the guest asked for (null for a legacy ticket). */
  want: BanhMiSpec | null;
  /** The guest's own words, shown under the chips on the desktop card (phone: tap the chips). */
  guestWords?: string | null;
  onAct: (a: PlayerAction) => void;
  /** `phone`: a compact strip docked to the right edge (the scene stays full screen behind it); `desktop`: a card over the lower part of the scene. */
  layout?: 'desktop' | 'phone';
  reducedMotion?: boolean;
  /** Reports collapse changes (the view keeps the camera and the keys in sync). */
  onCollapsedChange?: (collapsed: boolean) => void;
}

const C = BENCH_COLOURS;

/** The 2D cross-section: bread, then the layers in canonical order as they are added. Inline SVG, no external art. */
export const Sandwich: React.FC<{ parts: Partial<BanhMiSpec>; label: string; height: number; reducedMotion: boolean }> = ({ parts, label, height, reducedMotion }) => {
  const layers = drawnLayers(parts);
  const lift = Math.min(layers.length, 9) * 5;
  return (
    <svg role="img" aria-label={label} viewBox="0 0 120 78" height={height} className="shrink-0" data-testid="bench-sandwich" data-layers={layers.length}>
      <ellipse cx="60" cy="72" rx="50" ry="4" fill="#00000022" />
      <path d="M12 66 Q12 58 24 58 H96 Q108 58 108 66 Q108 70 100 70 H20 Q12 70 12 66 Z" fill="#D9A55B" stroke="#8A5A24" strokeWidth="1.5" />
      {layers.map((l, i) => (
        <g key={l.id} className={reducedMotion || i !== layers.length - 1 ? undefined : 'mp-pop'} style={{ transformOrigin: '60px 50px' }}>
          <rect x={l.id === 'filling' ? 16 : 18} y={53 - i * 5} width={l.id === 'filling' ? 88 : 84} height="5" rx="2.5" fill={l.colour} stroke="#00000033" strokeWidth="0.6" />
          {l.id === 'egg' && <circle cx="60" cy={55.5 - i * 5} r="2" fill="#F2B21B" />}
        </g>
      ))}
      <path d={`M12 ${48 - lift} Q12 ${30 - lift} 60 ${30 - lift} Q108 ${30 - lift} 108 ${48 - lift} Q108 ${52 - lift} 100 ${52 - lift} H20 Q12 ${52 - lift} 12 ${48 - lift} Z`} fill="#E8B96A" stroke="#8A5A24" strokeWidth="1.5" />
    </svg>
  );
};

/** The bench of an open build (v6 3.6): phiếu chips, the sandwich, the 7-step stepper with the trays of the current step, Gói xong. */
export const BanhMiBench: React.FC<BanhMiBenchProps> = ({ lang, ticketId, parts, want, guestWords, onAct, layout = 'desktop', reducedMotion = false, onCollapsedChange }) => {
  const t = ROLE_TEXT[lang];
  const phone = layout === 'phone';
  const [collapsed, setCollapsed] = useState(false);
  const [manual, setManual] = useState<number | null>(null);
  const [peek, setPeek] = useState(false);
  const peekTimer = useRef<number | null>(null);
  const filling = want?.filling ?? null;
  const suggested = suggestedStep(parts, banhMiContent, filling);
  const step = manual ?? suggested;
  const trays = useMemo(() => stepTrays(step, banhMiContent, filling), [step, filling]);
  const chips = useMemo(() => (want ? phieuChips(want, lang, banhMiContent) : []), [want, lang]);
  const stepsContent = banhMiContent.steps;
  const wantLabel = (tray: BenchTray) => (lang === 'vi' ? tray.vi : tray.en);

  const set = (c: boolean) => {
    setCollapsed(c);
    onCollapsedChange?.(c);
  };
  const add = (tray: BenchTray) => onAct({ kind: 'build_add', ticketId, part: tray.part as BanhMiPart, value: trayValue(tray, parts) });
  const wrap = () => onAct({ kind: 'build_done', ticketId });
  const go = (n: number) => setManual(Math.min(7, Math.max(1, n)));

  const latest = useRef({ trays, step, collapsed, add, wrap });
  useEffect(() => {
    latest.current = { trays, step, collapsed, add, wrap };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const cur = latest.current;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
      if (typing) return;
      if (e.key === 'Escape') {
        if (document.querySelector('[data-testid="phone-drawer"], [data-testid="try-role-dialog"]')) return;
        if (!cur.collapsed) {
          e.preventDefault();
          set(true);
        }
        return;
      }
      if (cur.collapsed) return;
      if (/^[1-9]$/.test(e.key)) {
        const tray = cur.trays[Number(e.key) - 1];
        if (tray) {
          e.preventDefault();
          cur.add(tray);
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setManual(Math.min(7, cur.step + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setManual(Math.max(1, cur.step - 1));
      } else if (e.key === 'Enter' && !(el && (el.tagName === 'BUTTON' || el.tagName === 'A'))) {
        e.preventDefault();
        cur.wrap();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(
    () => () => {
      if (peekTimer.current !== null) window.clearTimeout(peekTimer.current);
    },
    []
  );

  const trayClass = () =>
    `shrink-0 touch-manipulation rounded-2xl border-2 text-center font-bold leading-tight px-1 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-1 focus-visible:outline-[#C24522] ${phone ? 'w-[60px] h-[58px] text-[11px]' : 'w-[88px] h-[64px] text-[13px]'}`;
  const trayStyle = (on: boolean): React.CSSProperties => ({
    background: on ? C.lit.bg : C.unlit.bg,
    color: on ? C.lit.fg : C.unlit.fg,
    borderColor: on ? C.lit.ring : C.unlit.ring,
    boxShadow: on ? `inset 0 0 0 2px ${C.lit.bg}` : undefined,
  });
  const chipStyle: React.CSSProperties = { background: C.want.bg, color: C.want.fg };

  const phieu = (
    <button
      type="button"
      data-testid="bench-phieu"
      aria-label={`${fmt(t.benchPhieu, { id: ticketId })}: ${chips.join(', ')}`}
      onClick={() => {
        setPeek(true);
        if (peekTimer.current !== null) window.clearTimeout(peekTimer.current);
        peekTimer.current = window.setTimeout(() => setPeek(false), 4000);
      }}
      className="min-w-0 flex-1 flex items-center gap-1 overflow-x-auto text-left min-h-[44px]"
    >
      <span className="shrink-0 text-[11px] font-extrabold text-[#3B2B26]">{ticketId}</span>
      {chips.map((c, i) => (
        <span key={`${c}:${i}`} data-testid="bench-chip" className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap" style={chipStyle}>
          {c}
        </span>
      ))}
    </button>
  );

  const collapseBtn = (
    <button type="button" data-testid="bench-toggle" aria-expanded={!collapsed} aria-label={collapsed ? t.benchExpand : t.benchCollapse} onClick={() => set(!collapsed)} className="shrink-0 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C24522]">
      {phone ? collapsed ? <ChevronLeft className="w-5 h-5" aria-hidden="true" /> : <ChevronRight className="w-5 h-5" aria-hidden="true" /> : collapsed ? <ChevronUp className="w-5 h-5" aria-hidden="true" /> : <ChevronDown className="w-5 h-5" aria-hidden="true" />}
    </button>
  );

  const frame = `pointer-events-auto rounded-2xl border-2 border-[#C24522] shadow-2xl text-[#241916]`;
  const dots = (
    <ol aria-label={t.benchSteps} className="flex items-center gap-1" data-testid="bench-steps">
      {stepsContent.map((s) => {
        const mark = <span className={`block rounded-full ${step === s.n ? 'w-3 h-3 bg-[#C24522]' : s.n === suggested ? 'w-2.5 h-2.5 bg-[#1E1633]' : 'w-2 h-2 bg-[#6B5148]/60'}`} />;
        const name = `${fmt(t.benchStepOf, { n: s.n })}: ${lang === 'vi' ? s.vi : s.en}`;
        // phone: the dots only show where you are (the arrows move); desktop: every dot jumps to its step
        return (
          <li key={s.n} className="list-none" aria-current={step === s.n ? 'step' : undefined}>
            {phone ? (
              <>
                <span className="inline-flex items-center justify-center w-3.5 h-6">{mark}</span>
                <span className="sr-only">{name}</span>
              </>
            ) : (
              <button type="button" aria-label={name} data-step={s.n} onClick={() => go(s.n)} className="min-h-[44px] min-w-[20px] px-1 inline-flex items-center justify-center">
                {mark}
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );

  const trayRow = (
    <div role="group" aria-label={t.benchTrays} data-testid="bench-trays" className={`flex gap-1.5 ${phone ? 'overflow-x-auto py-0.5 px-0.5' : 'flex-wrap'}`}>
      {step === 1 && <p className="text-[12px] font-semibold text-[#3B2B26] py-2">{t.benchToasted}{want ? `: ${banhMiContent.breads[want.bread][lang]}` : ''}</p>}
      {step === 7 && <p className="text-[12px] font-semibold text-[#3B2B26] py-2">{t.benchHint}</p>}
      {trays.map((tray, i) => {
        const on = trayOn(tray, parts);
        return (
          <button
            key={tray.id}
            type="button"
            aria-pressed={on}
            aria-keyshortcuts={String(i + 1)}
            data-bench-part={tray.part}
            data-bench-value={String(tray.value)}
            data-tray={tray.id}
            onClick={() => add(tray)}
            className={trayClass()}
            style={trayStyle(on)}
          >
            {!phone && <span className="block text-[10px] font-semibold opacity-80" aria-hidden="true">{i + 1}</span>}
            {wantLabel(tray)}
          </button>
        );
      })}
    </div>
  );

  const wrapBtn = (
    <button type="button" onClick={wrap} data-testid="bench-wrap" aria-keyshortcuts="Enter" className={`shrink-0 touch-manipulation rounded-2xl bg-[#B03A18] text-white font-extrabold focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#1E1633] ${phone ? 'min-h-[48px] px-2.5 text-[12px] whitespace-nowrap' : 'min-h-[52px] px-6 text-base'}`}>
      {phone ? t.benchWrapShort : t.benchWrap}
    </button>
  );

  if (collapsed) {
    return (
      <div data-testid="banhmi-bench" data-layout={layout} data-collapsed="true" className={`${frame} bg-[#FFF8EC] flex items-center gap-1 pl-3 pr-1`} role="region" aria-label={t.benchTitle}>
        <span className="text-[12px] font-bold truncate">{t.benchTitle} · {ticketId}</span>
        {collapseBtn}
        <button type="button" onClick={wrap} data-testid="bench-wrap" className="min-h-[44px] px-3 rounded-xl bg-[#B03A18] text-white text-[12px] font-extrabold">
          {t.benchWrapShort}
        </button>
      </div>
    );
  }

  if (phone) {
    return (
      <div data-testid="banhmi-bench" data-layout="phone" data-collapsed="false" data-step={step} role="region" aria-label={t.benchTitle} className={`${frame} bg-[#FFF8EC] p-1.5 flex flex-col gap-0.5`}>
        <div className="flex items-center gap-1">
          {phieu}
          {collapseBtn}
        </div>
        {peek && guestWords && (
          <p data-testid="bench-said" className="text-[11px] italic text-[#3B2B26] px-1">
            {t.benchSaid}: “{guestWords}”
          </p>
        )}
        <div className="flex items-center gap-1.5">
          <Sandwich parts={parts} label={t.benchSandwich} height={52} reducedMotion={reducedMotion} />
          {trayRow}
        </div>
        <div className="flex items-center justify-between gap-1">
          <button type="button" aria-label={t.benchPrev} onClick={() => go(step - 1)} className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full" data-testid="bench-prev">
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          {dots}
          <button type="button" aria-label={t.benchNext} onClick={() => go(step + 1)} className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full" data-testid="bench-next">
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
          {wrapBtn}
        </div>
      </div>
    );
  }

  return (
    <div data-testid="banhmi-bench" data-layout="desktop" data-collapsed="false" data-step={step} role="region" aria-label={t.benchTitle} className={`${frame} bg-[#FFF8EC] p-3 flex flex-col gap-2 max-h-full overflow-auto`}>
      <div className="flex items-center gap-2">
        <h4 className="text-sm font-extrabold shrink-0">{t.benchTitle}</h4>
        {phieu}
        {collapseBtn}
      </div>
      {guestWords && (
        <p data-testid="bench-said" className="text-xs italic text-[#3B2B26]">
          {t.benchSaid}: “{guestWords}”
        </p>
      )}
      <div className="flex gap-4 items-start">
        <Sandwich parts={parts} label={t.benchSandwich} height={120} reducedMotion={reducedMotion} />
        <div className="min-w-0 flex-1 flex flex-col gap-2">
          <div className="flex items-center gap-1">
            <button type="button" aria-label={t.benchPrev} onClick={() => go(step - 1)} className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-[#6B5148]/40" data-testid="bench-prev">
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            {dots}
            <button type="button" aria-label={t.benchNext} onClick={() => go(step + 1)} className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-[#6B5148]/40" data-testid="bench-next">
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
            <span className="text-xs font-bold ml-2" data-testid="bench-step-name">
              {fmt(t.benchStepOf, { n: step })} · {lang === 'vi' ? stepsContent[step - 1].vi : stepsContent[step - 1].en}
            </span>
          </div>
          {trayRow}
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-[#3B2B26]">{t.benchHint} (1–9 · ←/→ · Enter · Esc)</p>
            {wrapBtn}
          </div>
        </div>
      </div>
    </div>
  );
};
