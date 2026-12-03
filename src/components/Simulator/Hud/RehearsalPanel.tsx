import React from 'react';
import { Dices, FastForward, Play, RotateCcw, Square, Zap } from 'lucide-react';
import { recipesContent } from '../../../content/index.ts';
import { LIMITS, SPEEDS, hasEdits, setRecipeValue, type RecipeEdits, type RehearsalForm } from '../../../rehearsal/form.ts';
import { dishName } from '../activityLog.ts';
import type { Channel, StaffId } from '../../../sim/types.ts';

interface RehearsalPanelProps {
  form: RehearsalForm;
  edits: RecipeEdits;
  /** A live rehearsal is on screen. */
  running: boolean;
  /** A finished report exists, so the same guests can be run again with the current numbers. */
  canRerun: boolean;
  onForm: (next: RehearsalForm) => void;
  onEdits: (next: RecipeEdits) => void;
  onStart: () => void;
  onQuick: () => void;
  onStop: () => void;
  onRerun: () => void;
  onNewSeed: () => void;
}

const BTN =
  'min-h-[44px] px-3 rounded-xl border text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C24522]';
const PLAIN = `${BTN} border-[#5E463E]/20 text-[#5E463E] bg-white`;
const PRIMARY = `${BTN} border-[#C24522] bg-[#C24522] text-[#FFFDF9]`;
const FIELD = 'min-h-[44px] w-full rounded-lg border border-[#5E463E]/25 bg-white px-2 text-sm tabular-nums text-[#241916]';

const CHANNELS: { id: Channel; label: string }[] = [
  { id: 'drive_thru', label: 'Xe qua cửa sổ' },
  { id: 'walk_up', label: 'Khách đi bộ' },
  { id: 'dine_in', label: 'Ăn tại sân' },
];
const STEP_NAME: Record<string, string> = {
  prep: 'Chuẩn bị',
  cook: 'Nấu',
  crisp: 'Làm cháy giòn',
  plate: 'Bày món',
  grill: 'Nướng',
  assemble: 'Ráp bánh',
  finish: 'Hoàn thiện',
  roll: 'Cuốn',
  brew: 'Pha',
};
const WHO: Record<StaffId, string> = { anh: 'Chị Anh', son: 'Son' };

const Num: React.FC<{ id: string; label: string; value: number; min: number; max: number; step?: number; disabled?: boolean; unit?: string; onChange: (v: number) => void }> = ({ id, label, value, min, max, step = 1, disabled, unit, onChange }) => (
  <label htmlFor={id} className="block text-xs font-semibold text-[#5E463E]">
    {label}
    {unit ? <span className="font-normal"> ({unit})</span> : null}
    <input id={id} type="number" inputMode="decimal" className={`${FIELD} mt-1`} value={Number.isFinite(value) ? value : ''} min={min} max={max} step={step} disabled={disabled} onChange={(e) => onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))} />
  </label>
);

/** Mini Phoenix rehearsal inputs (M7): everything a person can change before running the same lunch again. */
export const RehearsalPanel: React.FC<RehearsalPanelProps> = ({ form, edits, running, canRerun, onForm, onEdits, onStart, onQuick, onStop, onRerun, onNewSeed }) => {
  const set = <K extends keyof RehearsalForm>(key: K, value: RehearsalForm[K]) => onForm({ ...form, [key]: value });
  const setBreak = (who: StaffId, patch: Partial<RehearsalForm['breaks'][StaffId]>) => onForm({ ...form, breaks: { ...form.breaks, [who]: { ...form.breaks[who], ...patch } } });
  const splitTotal = form.split.drive_thru + form.split.walk_up + form.split.dine_in;
  return (
    <section className="mx-4 mt-3 rounded-2xl border border-[#2B2440]/25 bg-[#F4F0FA] p-3" aria-label="Tập dượt giờ cao điểm" data-testid="rehearsal-panel">
      <h3 className="font-display text-base font-bold text-[#2B2440]">Tập dượt giờ cao điểm</h3>
      <p className="text-xs text-[#5E463E]">Chạy thử một buổi trưa trong cảnh mô phỏng. Quán thật và đơn thật không bị ảnh hưởng.</p>

      <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Num id="rh-arrivals" label="Khách mỗi 10 phút" unit="lúc đông nhất" value={form.arrivalsPer10Min} min={LIMITS.arrivalsPer10Min.min} max={LIMITS.arrivalsPer10Min.max} step={0.5} disabled={running} onChange={(v) => set('arrivalsPer10Min', v)} />
        <Num id="rh-burners" label="Số lò niêu" value={form.burners} min={LIMITS.burners.min} max={LIMITS.burners.max} disabled={running} onChange={(v) => set('burners', v)} />
        <Num id="rh-lane" label="Làn xe chứa được" unit="xe" value={form.laneCapacity} min={LIMITS.laneCapacity.min} max={LIMITS.laneCapacity.max} disabled={running} onChange={(v) => set('laneCapacity', v)} />
        <Num id="rh-quote" label="Hẹn khách trong" unit="phút" value={form.quotedWindowMin} min={LIMITS.quotedWindowMin.min} max={LIMITS.quotedWindowMin.max} disabled={running} onChange={(v) => set('quotedWindowMin', v)} />
        <Num id="rh-portions" label="Phần cơm niêu" unit="nguyên liệu khác tăng theo" value={form.portions} min={LIMITS.portions.min} max={LIMITS.portions.max} disabled={running} onChange={(v) => set('portions', v)} />
      </div>

      <fieldset className="mt-3" disabled={running}>
        <legend className="text-xs font-bold text-[#5E463E]">Khách đến bằng đường nào (%)</legend>
        <div className="mt-1 grid grid-cols-3 gap-3">
          {CHANNELS.map((c) => (
            <Num key={c.id} id={`rh-split-${c.id}`} label={c.label} value={form.split[c.id]} min={0} max={100} onChange={(v) => set('split', { ...form.split, [c.id]: v })} />
          ))}
        </div>
        <p className="mt-1 text-[11px] text-[#5E463E]/80">Tổng {Math.round(splitTotal)}%: tự chia lại cho đủ 100%.</p>
      </fieldset>

      <fieldset className="mt-3" disabled={running}>
        <legend className="text-xs font-bold text-[#5E463E]">Người làm</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[#241916]">
          <label className="inline-flex items-center gap-2 min-h-[44px]">
            <input type="checkbox" className="w-5 h-5" checked={form.sonPresent} onChange={(e) => set('sonPresent', e.target.checked)} />
            Son có mặt ở cửa sổ
          </label>
          <label className="inline-flex items-center gap-2 min-h-[44px]">
            <input type="checkbox" className="w-5 h-5" checked={form.crossCover} onChange={(e) => set('crossCover', e.target.checked)} />
            Đổi tay cho nhau (chậm hơn một chút)
          </label>
        </div>
        <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(['anh', 'son'] as const).map((who) => (
            <div key={who} className="rounded-xl bg-white/70 p-2">
              <label className="inline-flex items-center gap-2 min-h-[44px] text-sm font-semibold text-[#241916]">
                <input type="checkbox" className="w-5 h-5" checked={form.breaks[who].on && (who === 'anh' || form.sonPresent)} disabled={who === 'son' && !form.sonPresent} onChange={(e) => setBreak(who, { on: e.target.checked })} />
                Giờ nghỉ của {WHO[who]}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <Num id={`rh-break-${who}-start`} label="Bắt đầu" unit="phút thứ" value={form.breaks[who].startMin} min={LIMITS.breakStartMin.min} max={LIMITS.breakStartMin.max} disabled={!form.breaks[who].on} onChange={(v) => setBreak(who, { startMin: v })} />
                <Num id={`rh-break-${who}-len`} label="Nghỉ" unit="phút" value={form.breaks[who].durationMin} min={LIMITS.breakDurationMin.min} max={LIMITS.breakDurationMin.max} disabled={!form.breaks[who].on} onChange={(v) => setBreak(who, { durationMin: v })} />
              </div>
            </div>
          ))}
        </div>
      </fieldset>

      <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
        <Num id="rh-seed" label="Seed (khách giống nhau khi seed giống nhau)" value={form.seed} min={0} max={2147483646} disabled={running} onChange={(v) => set('seed', v)} />
        <button type="button" onClick={onNewSeed} disabled={running} className={PLAIN}>
          <Dices className="w-4 h-4" />
          Seed mới
        </button>
        <label htmlFor="rh-speed" className="block text-xs font-semibold text-[#5E463E]">
          Tốc độ xem
          <select id="rh-speed" className={`${FIELD} mt-1`} value={form.speed} onChange={(e) => set('speed', Number(e.target.value))}>
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                ×{s}
              </option>
            ))}
          </select>
        </label>
      </div>

      <details className="mt-3 rounded-xl bg-white/70 p-2" data-testid="recipe-editor">
        <summary className="min-h-[44px] flex items-center cursor-pointer text-sm font-bold text-[#241916]">
          Sửa các bước nấu {hasEdits(edits) ? '(đã chỉnh)' : ''}
        </summary>
        <p className="text-[11px] text-[#5E463E]">“Tay” là thời gian người làm bận tay, “Bếp” là thời gian lò hoặc bàn bị giữ, tính bằng giây.</p>
        {Object.entries(recipesContent.dishes).map(([dishId, recipe]) => (
          <fieldset key={dishId} className="mt-2" disabled={running}>
            <legend className="text-sm font-semibold text-[#C24522]">{dishName(dishId, 'vi')}</legend>
            {recipe.steps.map((step, i) => {
              const e = edits[dishId]?.[i];
              const hands = e?.handsSec ?? step.handsSec;
              const station = e?.stationSec ?? step.stationSec;
              return (
                <div key={`${dishId}-${i}`} className="grid grid-cols-[1fr_5.5rem_5.5rem] gap-2 items-end mt-1">
                  <span className="text-sm text-[#241916] pb-3">{STEP_NAME[step.name] ?? step.name}</span>
                  <Num id={`rc-${dishId}-${i}-h`} label="Tay" value={hands} min={0} max={LIMITS.recipeSec.max} onChange={(v) => onEdits(setRecipeValue(recipesContent, edits, dishId, i, 'handsSec', v))} />
                  <Num id={`rc-${dishId}-${i}-s`} label="Bếp" value={station} min={0} max={LIMITS.recipeSec.max} onChange={(v) => onEdits(setRecipeValue(recipesContent, edits, dishId, i, 'stationSec', v))} />
                </div>
              );
            })}
          </fieldset>
        ))}
        <button type="button" onClick={() => onEdits({})} disabled={running || !hasEdits(edits)} className={`${PLAIN} mt-2`}>
          <RotateCcw className="w-4 h-4" />
          Khôi phục mặc định
        </button>
      </details>

      <div className="mt-3 flex flex-wrap gap-2">
        {running ? (
          <button type="button" onClick={onStop} className={PRIMARY}>
            <Square className="w-4 h-4" />
            Kết thúc tập dượt
          </button>
        ) : (
          <>
            <button type="button" onClick={onStart} className={PRIMARY}>
              <Play className="w-4 h-4" />
              Bắt đầu tập dượt
            </button>
            <button type="button" onClick={onQuick} className={PLAIN}>
              <Zap className="w-4 h-4" />
              Chạy nhanh (xem báo cáo ngay)
            </button>
            {canRerun && (
              <button type="button" onClick={onRerun} className={PLAIN}>
                <FastForward className="w-4 h-4" />
                Chạy lại cùng khách
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
};
