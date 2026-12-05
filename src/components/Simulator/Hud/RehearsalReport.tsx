import React from 'react';
import { ClipboardList, Heart, RefreshCw } from 'lucide-react';
import { compareReports, formatReport, sameGuests, type CompareRow, type QueuePoint } from '../../../rehearsal/report.ts';
import type { SimReport } from '../../../sim/types.ts';
import type { WeatherId } from '../../../sim/weather.ts';
import { weatherText } from './weatherModel.ts';
import type { Lang } from '../activityLog.ts';

interface RehearsalReportProps {
  lang: Lang;
  report: SimReport;
  /** The earlier report of the same guests, for the side-by-side view. */
  baseline: SimReport | null;
  seed: number;
  handedOff: boolean;
  onHandoff: () => void;
  onClose: () => void;
  /** Set when the rehearsal was played by hand: starts the same run again with the recorded commands. */
  onReplay?: () => void;
}

const BTN =
  'min-h-[44px] px-3 rounded-xl border text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C24522]';
const PLAIN = `${BTN} border-[#5E463E]/20 text-[#5E463E] bg-white`;

const W = 320;
const H = 140;
const PAD = { l: 28, r: 8, t: 8, b: 22 };

/** Queue per minute as two lines (open tickets solid, cars in the lane dashed); the table below carries the same numbers. */
const QueueChart: React.FC<{ points: QueuePoint[]; summary: string; lang: Lang }> = ({ points, summary, lang }) => {
  if (points.length === 0) return null;
  const tr = (vi: string, en: string) => (lang === 'vi' ? vi : en);
  const maxMin = Math.max(1, points[points.length - 1].minute);
  const maxY = Math.max(2, ...points.map((p) => Math.max(p.openTickets, p.lane)));
  const x = (m: number) => PAD.l + (m / maxMin) * (W - PAD.l - PAD.r);
  const y = (v: number) => H - PAD.b - (v / maxY) * (H - PAD.t - PAD.b);
  const line = (pick: (p: QueuePoint) => number) => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.minute).toFixed(1)} ${y(pick(p)).toFixed(1)}`).join(' ');
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${tr('Hàng đợi theo từng phút.', 'The queue, minute by minute.')} ${summary}`} className="w-full h-auto rounded-lg bg-white">
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(maxY * f)} y2={y(maxY * f)} stroke="#5E463E" strokeOpacity="0.15" />
            <text x={PAD.l - 4} y={y(maxY * f) + 3} textAnchor="end" fontSize="9" fill="#5E463E">
              {Math.round(maxY * f)}
            </text>
          </g>
        ))}
        <path d={line((p) => p.openTickets)} fill="none" stroke="#C24522" strokeWidth="2" />
        <path d={line((p) => p.lane)} fill="none" stroke="#2B2440" strokeWidth="2" strokeDasharray="5 3" />
        <text x={PAD.l} y={H - 6} fontSize="9" fill="#5E463E">
          0
        </text>
        <text x={W - PAD.r} y={H - 6} fontSize="9" textAnchor="end" fill="#5E463E">
          {tr('phút', 'min')} {maxMin}
        </text>
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-x-4 text-[11px] text-[#5E463E]">
        <span>
          <span aria-hidden="true" className="inline-block w-4 border-t-2 border-[#C24522] align-middle mr-1" />
          {tr('Phiếu đang làm', 'Open tickets')}
        </span>
        <span>
          <span aria-hidden="true" className="inline-block w-4 border-t-2 border-dashed border-[#2B2440] align-middle mr-1" />
          {tr('Xe trong làn', 'Cars in the lane')}
        </span>
      </figcaption>
    </figure>
  );
};

const verdictClass = (r: CompareRow): string => (!r.changed ? '' : r.verdict === 'better' ? 'bg-[#E3F2E1] font-bold text-[#1F5F2A]' : r.verdict === 'worse' ? 'bg-[#FBE3DD] font-bold text-[#9A2D12]' : 'bg-[#FFF1CC] font-bold text-[#6B4A00]');
const verdictWord = (r: CompareRow, lang: Lang): string =>
  lang === 'vi'
    ? !r.changed ? 'như nhau' : r.verdict === 'better' ? 'tốt hơn' : r.verdict === 'worse' ? 'tệ hơn' : 'khác'
    : !r.changed ? 'same' : r.verdict === 'better' ? 'better' : r.verdict === 'worse' ? 'worse' : 'different';

const Compare: React.FC<{ before: SimReport; after: SimReport; lang: Lang }> = ({ before, after, lang }) => {
  const tr = (vi: string, en: string) => (lang === 'vi' ? vi : en);
  const rows = compareReports(before, after, lang);
  const same = sameGuests(before, after);
  return (
    <section className="mt-4" aria-label={tr('So sánh hai lần chạy', 'Comparing the two runs')} data-testid="rehearsal-compare">
      <h4 className="text-sm font-bold text-[#241916]">{tr('Hai lần chạy, cùng khách', 'Two runs, the same guests')}</h4>
      <p className="text-[11px] text-[#5E463E]">{same ? tr('Khách đến giống hệt nhau ở hai lần chạy. Chỉ khác những gì bạn đã chỉnh.', 'The same guests arrive in both runs. Only what you changed is different.') : tr('Khách ở hai lần chạy không hoàn toàn giống nhau (seed khác hoặc lượng khách khác).', 'The guests are not exactly the same in both runs (a different seed or number of guests).')}</p>
      <table className="mt-2 w-full text-sm border-collapse">
        <caption className="sr-only">{tr('Lần trước và lần này, chỗ khác nhau được tô màu', 'The previous run and this run; differences are highlighted')}</caption>
        <thead>
          <tr className="text-left text-xs text-[#5E463E]">
            <th scope="col" className="py-1 pr-2">{tr('Chỉ số', 'Measure')}</th>
            <th scope="col" className="py-1 px-2">{tr('Lần trước', 'Before')}</th>
            <th scope="col" className="py-1 px-2">{tr('Lần này', 'Now')}</th>
            <th scope="col" className="py-1 pl-2">{tr('Khác biệt', 'Change')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-[#5E463E]/10">
              <th scope="row" className="py-1 pr-2 text-left font-medium text-[#241916]">{r.label}</th>
              <td className="py-1 px-2 tabular-nums">{r.a}</td>
              <td className={`py-1 px-2 tabular-nums ${verdictClass(r)}`}>{r.b}</td>
              <td className={`py-1 pl-2 ${verdictClass(r)}`}>{verdictWord(r, lang)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
};

/** Rehearsal report in plain Vietnamese or English (M7, M8): what held the shop back, how busy people and stoves were, the queue, the compliments. */
export const RehearsalReport: React.FC<RehearsalReportProps> = ({ lang, report, baseline, seed, handedOff, onHandoff, onClose, onReplay }) => {
  const tr = (vi: string, en: string) => (lang === 'vi' ? vi : en);
  const v = formatReport(report, lang);
  return (
    <section className="mx-4 mt-3 rounded-2xl border border-[#2B2440]/25 bg-white p-3" aria-label={tr('Báo cáo tập dượt', 'Rehearsal report')} data-testid="rehearsal-report">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-display text-base font-bold text-[#2B2440]">{tr('Báo cáo tập dượt · mô phỏng', 'Rehearsal report · simulated')}</h3>
        <button type="button" onClick={onClose} className={PLAIN}>{tr('Đóng báo cáo', 'Close the report')}</button>
      </div>
      <p role="status" className={`mt-1 text-sm font-semibold ${v.perfect ? 'text-[#1F5F2A]' : 'text-[#241916]'}`}>{v.headline}</p>
      <p className="text-[11px] text-[#5E463E]">{tr(`Seed ${seed}. Cùng seed thì khách đến giống hệt nhau.`, `Seed ${seed}. The same seed brings exactly the same guests.`)}</p>

      {report.weather.secondsBy && Object.keys(report.weather.secondsBy).some((k) => k !== 'clear') && (
        <div className="mt-3" data-testid="report-weather">
          <h4 className="text-sm font-bold text-[#241916]">{weatherText(lang).title}</h4>
          <p className="text-sm">
            {(Object.entries(report.weather.secondsBy) as [WeatherId, number][])
              .filter(([, sec]) => sec > 0)
              .map(([id, sec]) => `${weatherText(lang).states[id]} ${Math.round(sec / 60)} ${tr('phút', 'min')}`)
              .join(' · ')}
          </p>
          <p className="text-[11px] text-[#5E463E]">
            {tr(
              `Hiên đóng ${Math.round(report.weather.patioClosedSec / 60)} phút · bổ sung đá và nước ${report.weather.restocks} lần · nước đá ${report.weather.drinksByTag.iced}, nước ép ${report.weather.drinksByTag.juice}, nóng ${report.weather.drinksByTag.hot_drink} · món nước ${report.weather.soups}`,
              `Patio closed ${Math.round(report.weather.patioClosedSec / 60)} min · restocks ${report.weather.restocks} · iced ${report.weather.drinksByTag.iced}, juice ${report.weather.drinksByTag.juice}, hot ${report.weather.drinksByTag.hot_drink} · soups ${report.weather.soups}`
            )}
          </p>
        </div>
      )}

      <div className="mt-3" data-testid="report-menu">
        <h4 className="text-sm font-bold text-[#241916]">{v.menu.title}</h4>
        {v.menu.rows.length > 0 && (
          <ol className="mt-1 text-sm">
            {v.menu.rows.map((row) => (
              <li key={row.id} className="flex justify-between gap-3" data-dish={row.id}>
                <span>{row.name}</span>
                <span className="font-semibold tabular-nums">{row.count}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="text-[11px] text-[#5E463E]">{v.menu.drinksText}</p>
        <p className="text-[11px] text-[#5E463E]">{v.menu.salesText}</p>
        {v.menu.banhMi && (
          <div className="mt-2 rounded-xl bg-[#FFF4DE] px-3 py-2 text-sm" data-testid="report-banhmi">
            <strong>{v.menu.banhMi.title}</strong>
            <span className="block">{v.menu.banhMi.builtText}</span>
            <span className="block">{v.menu.banhMi.rightText}</span>
            <span className="block">{v.menu.banhMi.missedText}</span>
            <span className="block">{v.menu.banhMi.reactionsText}</span>
          </div>
        )}
      </div>

      <h4 className="mt-3 text-sm font-bold text-[#241916]">{tr('Chỗ nghẽn', 'What held the shop back')}</h4>
      {v.limiting.length === 0 ? (
        <p className="text-sm text-[#5E463E]">{tr('Không có chỗ nào làm khách chờ lâu. Bếp chạy trơn tru.', 'Nothing made guests wait long. The kitchen ran smoothly.')}</p>
      ) : (
        <ol className="mt-1 space-y-2" data-testid="limiting-list">
          {v.limiting.map((l, i) => (
            <li key={l.resource} className="rounded-xl bg-[#F4F0FA] px-3 py-2 text-sm">
              <strong className="text-[#2B2440]">{i === 0 ? tr('Đầu tiên: ', 'First: ') : ''}{l.name}</strong>
              <span className="text-[#5E463E]"> · {tr(`từ ${l.firstAt}, cộng dồn ${l.blocked}`, `from ${l.firstAt}, ${l.blocked} in total`)}</span>
              <span className="block text-[#241916]">{l.plain}</span>
            </li>
          ))}
        </ol>
      )}

      <h4 className="mt-3 text-sm font-bold text-[#241916]">{tr('Ai và lò bận bao nhiêu', 'How busy people and stoves were')}</h4>
      <ul className="mt-1 space-y-1" aria-label={tr('Mức độ bận', 'Busy levels')}>
        {v.utilization.map((u) => (
          <li key={u.id} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-2 text-sm">
            <span className="text-[#241916]">{u.label}</span>
            <span className="h-3 rounded-full bg-[#5E463E]/10 overflow-hidden" role="meter" aria-label={tr(`${u.label} bận`, `${u.label} busy`)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={u.pct}>
              <span className="block h-full rounded-full" style={{ width: `${u.pct}%`, background: u.pct >= 85 ? '#C24522' : '#2B2440' }} />
            </span>
            <span className="tabular-nums text-right text-[#5E463E]">{u.pct}%</span>
          </li>
        ))}
      </ul>

      <p className="mt-3 text-sm text-[#241916]" data-testid="dining-summary">
        {v.seatsText} · {v.checksText}
      </p>

      <section className="mt-3" aria-label={tr('Đổi ca', 'Shift swaps')} data-testid="rotation-block">
        <h4 className="text-sm font-bold text-[#241916]">{tr('Đổi ca', 'Shift swaps')}</h4>
        <p className="text-sm text-[#241916]" data-testid="rotation-summary">{v.rotation.summary}</p>
        {(v.rotation.skipped > 0 || v.rotation.deferred > 0) && (
          <p className="text-[11px] text-[#5E463E]">
            {tr(`${v.rotation.skipped} lần hoãn vì có người nghỉ hoặc vắng, ${v.rotation.deferred} lần chờ vì niêu sắp cần người.`, `${v.rotation.skipped} postponed (a break or an absence), ${v.rotation.deferred} waited for a claypot.`)}
          </p>
        )}
        <ul className="mt-1 space-y-1" aria-label={tr('Mỗi người ở đâu', 'Where each person worked')}>
          {v.rotation.people.map((p) => (
            <li key={p.id} className="grid grid-cols-[7rem_1fr] items-center gap-2 text-sm">
              <span className="text-[#241916]">{p.name}</span>
              <span className="flex flex-col gap-0.5">
                <span className="flex h-3 rounded-full overflow-hidden bg-[#5E463E]/10" role="img" aria-label={tr(`${p.name}: ${p.kitchenPct}% ở bếp, ${p.frontPct}% ở quầy`, `${p.name}: ${p.kitchenPct}% in the kitchen, ${p.frontPct}% at the front`)}>
                  <span style={{ width: `${p.kitchenPct}%`, background: '#C24522' }} />
                  <span style={{ width: `${p.frontPct}%`, background: '#2B2440' }} />
                </span>
                <span className="text-[11px] text-[#5E463E]">{tr(`Bếp ${p.kitchenPct}% · Quầy ${p.frontPct}%`, `Kitchen ${p.kitchenPct}% · Front ${p.frontPct}%`)}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <h4 className="mt-3 text-sm font-bold text-[#241916]">{tr('Hàng đợi từng phút', 'The queue, minute by minute')}</h4>
      <QueueChart points={v.queue} summary={v.queueSummary} lang={lang} />
      <details className="mt-1">
        <summary className="min-h-[44px] flex items-center cursor-pointer text-sm font-semibold text-[#C24522]">{tr('Xem bảng số liệu', 'Show the table of numbers')}</summary>
        <div className="max-h-56 overflow-auto">
          <table className="w-full text-xs border-collapse" data-testid="queue-table">
            <caption className="sr-only">{tr('Phiếu đang làm, xe trong làn và khách ở quầy theo từng phút', 'Open tickets, cars in the lane and guests at the counter, by minute')}</caption>
            <thead>
              <tr className="text-left">
                <th scope="col" className="py-1 pr-2">{tr('Phút', 'Minute')}</th>
                <th scope="col" className="py-1 px-2">{tr('Phiếu đang làm', 'Open tickets')}</th>
                <th scope="col" className="py-1 px-2">{tr('Xe trong làn', 'Cars in the lane')}</th>
                <th scope="col" className="py-1 pl-2">{tr('Khách ở quầy', 'Guests at the counter')}</th>
              </tr>
            </thead>
            <tbody>
              {v.queue.map((q) => (
                <tr key={q.minute} className="border-t border-[#5E463E]/10">
                  <th scope="row" className="py-0.5 pr-2 text-left font-medium">{q.minute}</th>
                  <td className="py-0.5 px-2 tabular-nums">{q.openTickets}</td>
                  <td className="py-0.5 px-2 tabular-nums">{q.lane}</td>
                  <td className="py-0.5 pl-2 tabular-nums">{q.counter}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      {v.channels.length > 0 && (
        <p className="mt-3 text-sm text-[#241916]">
          {tr('Chờ lâu nhất', 'Longest wait')}: <strong>{v.longestWait}</strong>.{' '}
          {v.channels.map((c) => tr(`${c.name}: ${c.count} khách, chờ lâu nhất ${c.longest}`, `${c.name}: ${c.count} guests, longest wait ${c.longest}`)).join(' · ')}.
        </p>
      )}

      <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-[#241916]">
        <Heart className="w-4 h-4 text-[#C24522]" aria-hidden="true" />
        {tr('Lời khen nhận được', 'Compliments received')}: {v.complimentsText}
      </p>

      {baseline && <Compare before={baseline} after={report} lang={lang} />}

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onHandoff} disabled={handedOff} className={PLAIN}>
          <ClipboardList className="w-4 h-4" />
          {handedOff ? tr('Đã gửi sang Bảng chuẩn bị', 'Sent to the Prep sheet') : tr('Gửi sang Bảng chuẩn bị', 'Send to the Prep sheet')}
        </button>
        {onReplay && (
          <button type="button" onClick={onReplay} className={PLAIN} data-testid="replay-exact">
            <RefreshCw className="w-4 h-4" />
            {tr('Chạy lại y hệt', 'Replay exactly')}
          </button>
        )}
        <span className="inline-flex items-center gap-1 text-[11px] text-[#5E463E]">
          <RefreshCw className="w-3 h-3" aria-hidden="true" />
          {tr('Chỉ đọc: không đổi số liệu của quán thật.', 'Read only: the real shop’s numbers do not change.')}
        </span>
      </div>
    </section>
  );
};
