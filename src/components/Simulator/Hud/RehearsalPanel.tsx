import React from 'react';
import { Dices, FastForward, Play, RotateCcw, Square, Zap } from 'lucide-react';
import { recipesContent, staffName } from '../../../content/index.ts';
import { LIMITS, SPEEDS, hasEdits, setRecipeValue, type RecipeEdits, type RehearsalForm } from '../../../rehearsal/form.ts';
import { dishName, type Lang } from '../activityLog.ts';
import type { Channel, StaffId } from '../../../sim/types.ts';
import { WEATHER_IDS } from '../../../sim/weather.ts';
import { weatherText } from './weatherModel.ts';

interface RehearsalPanelProps {
  lang: Lang;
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

const CHANNELS: { id: Channel; vi: string; en: string }[] = [
  { id: 'drive_thru', vi: 'Xe qua cửa sổ', en: 'Drive-thru cars' },
  { id: 'walk_up', vi: 'Khách đi bộ', en: 'Walk-up guests' },
  { id: 'dine_in', vi: 'Ăn tại sân', en: 'Patio guests' },
];
const STEP_NAME: Record<string, [string, string]> = {
  prep: ['Chuẩn bị', 'Prep'],
  cook: ['Nấu', 'Cook'],
  crisp: ['Làm cháy giòn', 'Crisp the crust'],
  plate: ['Bày món', 'Plate'],
  grill: ['Nướng', 'Grill'],
  assemble: ['Ráp bánh', 'Assemble'],
  finish: ['Hoàn thiện', 'Finish'],
  roll: ['Cuốn', 'Roll'],
  brew: ['Pha', 'Brew'],
};
const ROTATION_MODES: { id: RehearsalForm['rotation']['mode']; vi: string; en: string }[] = [
  { id: 'off', vi: 'Không đổi ca', en: 'No swaps' },
  { id: 'interval', vi: 'Theo giờ', en: 'On a timer' },
  { id: 'interval_or_queue', vi: 'Theo giờ + khi bếp dồn', en: 'Timer + when the kitchen backs up' },
];

const Num: React.FC<{ id: string; label: string; value: number; min: number; max: number; step?: number; disabled?: boolean; unit?: string; onChange: (v: number) => void }> = ({ id, label, value, min, max, step = 1, disabled, unit, onChange }) => (
  <label htmlFor={id} className="block text-xs font-semibold text-[#5E463E]">
    {label}
    {unit ? <span className="font-normal"> ({unit})</span> : null}
    <input id={id} type="number" inputMode="decimal" className={`${FIELD} mt-1`} value={Number.isFinite(value) ? value : ''} min={min} max={max} step={step} disabled={disabled} onChange={(e) => onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))} />
  </label>
);

/** Mini Phoenix rehearsal inputs (M7): everything a person can change before running the same lunch again. */
export const RehearsalPanel: React.FC<RehearsalPanelProps> = ({ lang, form, edits, running, canRerun, onForm, onEdits, onStart, onQuick, onStop, onRerun, onNewSeed }) => {
  const set = <K extends keyof RehearsalForm>(key: K, value: RehearsalForm[K]) => onForm({ ...form, [key]: value });
  const setBreak = (who: StaffId, patch: Partial<RehearsalForm['breaks'][StaffId]>) => onForm({ ...form, breaks: { ...form.breaks, [who]: { ...form.breaks[who], ...patch } } });
  const tr = (vi: string, en: string) => (lang === 'vi' ? vi : en);
  const splitTotal = form.split.drive_thru + form.split.walk_up + form.split.dine_in;
  return (
    <section className="mx-4 mt-3 rounded-2xl border border-[#2B2440]/25 bg-[#F4F0FA] p-3" aria-label={tr('Tập dượt giờ cao điểm', 'Rush-hour rehearsal')} data-testid="rehearsal-panel">
      <h3 className="font-display text-base font-bold text-[#2B2440]">{tr('Tập dượt giờ cao điểm', 'Rush-hour rehearsal')}</h3>
      <p className="text-xs text-[#5E463E]">{tr('Chạy thử một buổi trưa trong cảnh mô phỏng. Quán thật và đơn thật không bị ảnh hưởng.', 'Try out a lunch rush in the simulated scene. The real shop and real orders are not affected.')}</p>

      <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Num id="rh-arrivals" label={tr('Khách mỗi 10 phút', 'Guests per 10 minutes')} unit={tr('lúc đông nhất', 'at the peak')} value={form.arrivalsPer10Min} min={LIMITS.arrivalsPer10Min.min} max={LIMITS.arrivalsPer10Min.max} step={0.5} disabled={running} onChange={(v) => set('arrivalsPer10Min', v)} />
        <Num id="rh-burners" label={tr('Số lò niêu', 'Claypot burners')} value={form.burners} min={LIMITS.burners.min} max={LIMITS.burners.max} disabled={running} onChange={(v) => set('burners', v)} />
        <Num id="rh-lane" label={tr('Làn xe chứa được', 'Lane holds')} unit={tr('xe', 'cars')} value={form.laneCapacity} min={LIMITS.laneCapacity.min} max={LIMITS.laneCapacity.max} disabled={running} onChange={(v) => set('laneCapacity', v)} />
        <Num id="rh-quote" label={tr('Hẹn khách trong', 'Quoted wait')} unit={tr('phút', 'minutes')} value={form.quotedWindowMin} min={LIMITS.quotedWindowMin.min} max={LIMITS.quotedWindowMin.max} disabled={running} onChange={(v) => set('quotedWindowMin', v)} />
        <Num id="rh-portions" label={tr('Phần cơm niêu', 'Claypot portions')} unit={tr('nguyên liệu khác tăng theo', 'other ingredients scale with it')} value={form.portions} min={LIMITS.portions.min} max={LIMITS.portions.max} disabled={running} onChange={(v) => set('portions', v)} />
      </div>

      <fieldset className="mt-3" disabled={running}>
        <legend className="text-xs font-bold text-[#5E463E]">{tr('Khách đến bằng đường nào (%)', 'How guests arrive (%)')}</legend>
        <div className="mt-1 grid grid-cols-3 gap-3">
          {CHANNELS.map((c) => (
            <Num key={c.id} id={`rh-split-${c.id}`} label={tr(c.vi, c.en)} value={form.split[c.id]} min={0} max={100} onChange={(v) => set('split', { ...form.split, [c.id]: v })} />
          ))}
        </div>
        <p className="mt-1 text-[11px] text-[#5E463E]/80">{tr(`Tổng ${Math.round(splitTotal)}%: tự chia lại cho đủ 100%.`, `Total ${Math.round(splitTotal)}%: it is rescaled to 100%.`)}</p>
      </fieldset>

      <fieldset className="mt-3" disabled={running}>
        <legend className="text-xs font-bold text-[#5E463E]">{tr('Người làm', 'Who works')}</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[#241916]">
          <label className="inline-flex items-center gap-2 min-h-[44px]">
            <input type="checkbox" className="w-5 h-5" checked={form.sonPresent} onChange={(e) => set('sonPresent', e.target.checked)} />
            {tr(`${staffName('son')} có mặt`, `${staffName('son')} is working`)}
          </label>
          <label className="inline-flex items-center gap-2 min-h-[44px]">
            <input type="checkbox" className="w-5 h-5" checked={form.crossCover} onChange={(e) => set('crossCover', e.target.checked)} />
            {tr('Đổi tay cho nhau (chậm hơn một chút)', 'Cover for each other (a little slower)')}
          </label>
        </div>
        <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(['anh', 'son'] as const).map((who) => (
            <div key={who} className="rounded-xl bg-white/70 p-2">
              <label className="inline-flex items-center gap-2 min-h-[44px] text-sm font-semibold text-[#241916]">
                <input type="checkbox" className="w-5 h-5" checked={form.breaks[who].on && (who === 'anh' || form.sonPresent)} disabled={who === 'son' && !form.sonPresent} onChange={(e) => setBreak(who, { on: e.target.checked })} />
                {tr(`Giờ nghỉ của ${staffName(who)}`, `Break for ${staffName(who)}`)}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <Num id={`rh-break-${who}-start`} label={tr('Bắt đầu', 'Starts')} unit={tr('phút thứ', 'at minute')} value={form.breaks[who].startMin} min={LIMITS.breakStartMin.min} max={LIMITS.breakStartMin.max} disabled={!form.breaks[who].on} onChange={(v) => setBreak(who, { startMin: v })} />
                <Num id={`rh-break-${who}-len`} label={tr('Nghỉ', 'Lasts')} unit={tr('phút', 'minutes')} value={form.breaks[who].durationMin} min={LIMITS.breakDurationMin.min} max={LIMITS.breakDurationMin.max} disabled={!form.breaks[who].on} onChange={(v) => setBreak(who, { durationMin: v })} />
              </div>
            </div>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-3" disabled={running} data-testid="rotation-fieldset">
        <legend className="text-xs font-bold text-[#5E463E]">{tr('Đổi ca', 'Shift swaps')}</legend>
        <p className="text-[11px] text-[#5E463E]/80">{tr(`${staffName('anh')} và ${staffName('son')} đổi chỗ giữa bếp và quầy trước. Mỗi lần đổi mất thời gian đi lại và bàn giao.`, `${staffName('anh')} and ${staffName('son')} switch between the kitchen and the front. Each swap costs walking and hand-over time.`)}</p>
        <div role="radiogroup" aria-label={tr('Cách đổi ca', 'How shifts swap')} className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[#241916]">
          {ROTATION_MODES.map((m) => (
            <label key={m.id} className="inline-flex items-center gap-2 min-h-[44px]">
              <input type="radio" name="rh-rotation-mode" className="w-5 h-5" checked={form.rotation.mode === m.id} onChange={() => set('rotation', { ...form.rotation, mode: m.id })} />
              {tr(m.vi, m.en)}
            </label>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
          <Num id="rh-rot-every" label={tr('Mỗi', 'Every')} unit={tr('phút', 'minutes')} value={form.rotation.everyMin} min={LIMITS.rotationEveryMin.min} max={LIMITS.rotationEveryMin.max} disabled={form.rotation.mode === 'off'} onChange={(v) => set('rotation', { ...form.rotation, everyMin: v })} />
          <Num id="rh-rot-queue" label={tr('Bếp dồn từ', 'Kitchen backed up from')} unit={tr('món chờ', 'waiting dishes')} value={form.rotation.queueThreshold} min={LIMITS.queueThreshold.min} max={LIMITS.queueThreshold.max} disabled={form.rotation.mode !== 'interval_or_queue'} onChange={(v) => set('rotation', { ...form.rotation, queueThreshold: v })} />
          <label htmlFor="rh-rot-first" className="block text-xs font-semibold text-[#5E463E]">
            {tr('Ai nấu trước', 'Who cooks first')}
            <select id="rh-rot-first" className={`${FIELD} mt-1`} value={form.rotation.firstCook} onChange={(e) => set('rotation', { ...form.rotation, firstCook: e.target.value as StaffId })}>
              {(['anh', 'son'] as const).map((id) => (
                <option key={id} value={id}>
                  {staffName(id)}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-[#241916]" htmlFor="rh-drinks">
            {tr('Khách gọi thêm nước', 'Guests who add a drink')}
            <input id="rh-drinks" type="range" min={LIMITS.drinkScale.min} max={LIMITS.drinkScale.max} step={0.1} value={form.drinkScale} disabled={running} onChange={(e) => set('drinkScale', Number(e.target.value))} className="block w-full min-h-[44px]" />
            <span className="text-[11px] font-normal text-[#5E463E]">{tr(`${Math.round(form.drinkScale * 100)}% so với mặc định`, `${Math.round(form.drinkScale * 100)}% of the default`)}</span>
          </label>
          <label className="block text-sm font-semibold text-[#241916]" htmlFor="rh-weather">
            {weatherText(lang).title}
            <select id="rh-weather" data-testid="rh-weather" value={form.weather} disabled={running} onChange={(e) => set('weather', e.target.value as RehearsalForm['weather'])} className="block w-full min-h-[44px] rounded-xl border border-[#5E463E]/30 bg-white px-2 font-normal">
              {WEATHER_IDS.map((id) => (
                <option key={id} value={id}>
                  {weatherText(lang).states[id]}
                </option>
              ))}
            </select>
          </label>
          <label className="inline-flex items-center gap-2 min-h-[44px] text-sm font-semibold text-[#241916]">
            <input type="checkbox" data-testid="rh-couple" className="w-5 h-5" checked={form.couple} disabled={running} onChange={(e) => set('couple', e.target.checked)} />
            {tr(`Khoảnh khắc ${staffName('anh')} & ${staffName('son')}`, `${staffName('anh')} & ${staffName('son')} moments`)}
          </label>
          <Num id="rh-skill-son" label={tr(`${staffName('son')} nấu bếp`, `${staffName('son')} in the kitchen`)} unit={tr('1 = nhanh như công thức, cao hơn = chậm hơn', '1 = as fast as the recipe, higher = slower')} value={form.skill.sonKitchen} min={LIMITS.sonKitchen.min} max={LIMITS.sonKitchen.max} step={0.05} onChange={(v) => set('skill', { sonKitchen: v })} />
        </div>
      </fieldset>

      <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
        <Num id="rh-seed" label={tr('Seed (khách giống nhau khi seed giống nhau)', 'Seed (the same seed brings the same guests)')} value={form.seed} min={0} max={2147483646} disabled={running} onChange={(v) => set('seed', v)} />
        <button type="button" onClick={onNewSeed} disabled={running} className={PLAIN}>
          <Dices className="w-4 h-4" />
          {tr('Seed mới', 'New seed')}
        </button>
        <label htmlFor="rh-speed" className="block text-xs font-semibold text-[#5E463E]">
          {tr('Tốc độ xem', 'Watch speed')}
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
          {tr('Sửa các bước nấu', 'Edit the cooking steps')} {hasEdits(edits) ? tr('(đã chỉnh)', '(edited)') : ''}
        </summary>
        <p className="text-[11px] text-[#5E463E]">{tr('“Tay” là thời gian người làm bận tay, “Bếp” là thời gian lò hoặc bàn bị giữ, tính bằng giây.', '“Hands” is the time a person is busy, “Station” is the time a burner or board is held, in seconds.')}</p>
        {Object.entries(recipesContent.dishes).map(([dishId, recipe]) => (
          <fieldset key={dishId} className="mt-2" disabled={running}>
            <legend className="text-sm font-semibold text-[#C24522]">{dishName(dishId, lang)}</legend>
            {recipe.steps.map((step, i) => {
              const e = edits[dishId]?.[i];
              const hands = e?.handsSec ?? step.handsSec;
              const station = e?.stationSec ?? step.stationSec;
              return (
                <div key={`${dishId}-${i}`} className="grid grid-cols-[1fr_5.5rem_5.5rem] gap-2 items-end mt-1">
                  <span className="text-sm text-[#241916] pb-3">{STEP_NAME[step.name] ? tr(STEP_NAME[step.name][0], STEP_NAME[step.name][1]) : step.label ? tr(step.label.vi, step.label.en) : step.name}</span>
                  <Num id={`rc-${dishId}-${i}-h`} label={tr('Tay', 'Hands')} value={hands} min={0} max={LIMITS.recipeSec.max} onChange={(v) => onEdits(setRecipeValue(recipesContent, edits, dishId, i, 'handsSec', v))} />
                  <Num id={`rc-${dishId}-${i}-s`} label={tr('Bếp', 'Station')} value={station} min={0} max={LIMITS.recipeSec.max} onChange={(v) => onEdits(setRecipeValue(recipesContent, edits, dishId, i, 'stationSec', v))} />
                </div>
              );
            })}
          </fieldset>
        ))}
        <button type="button" onClick={() => onEdits({})} disabled={running || !hasEdits(edits)} className={`${PLAIN} mt-2`}>
          <RotateCcw className="w-4 h-4" />
          {tr('Khôi phục mặc định', 'Restore defaults')}
        </button>
      </details>

      <div className="mt-3 flex flex-wrap gap-2">
        {running ? (
          <button type="button" onClick={onStop} className={PRIMARY}>
            <Square className="w-4 h-4" />
            {tr('Kết thúc tập dượt', 'End the rehearsal')}
          </button>
        ) : (
          <>
            <button type="button" onClick={onStart} className={PRIMARY}>
              <Play className="w-4 h-4" />
              {tr('Bắt đầu tập dượt', 'Start the rehearsal')}
            </button>
            <button type="button" onClick={onQuick} className={PLAIN}>
              <Zap className="w-4 h-4" />
              {tr('Chạy nhanh (xem báo cáo ngay)', 'Quick run (see the report now)')}
            </button>
            {canRerun && (
              <button type="button" onClick={onRerun} className={PLAIN}>
                <FastForward className="w-4 h-4" />
                {tr('Chạy lại cùng khách', 'Run again with the same guests')}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
};
