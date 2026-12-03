import React from 'react';
import { ClipboardList, Heart, RefreshCw } from 'lucide-react';
import { compareReports, formatReport, sameGuests, type CompareRow, type QueuePoint } from '../../../rehearsal/report.ts';
import type { SimReport } from '../../../sim/types.ts';

interface RehearsalReportProps {
  report: SimReport;
  /** The earlier report of the same guests, for the side-by-side view. */
  baseline: SimReport | null;
  seed: number;
  handedOff: boolean;
  onHandoff: () => void;
  onClose: () => void;
}

const BTN =
  'min-h-[44px] px-3 rounded-xl border text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C24522]';
const PLAIN = `${BTN} border-[#5E463E]/20 text-[#5E463E] bg-white`;

const W = 320;
const H = 140;
const PAD = { l: 28, r: 8, t: 8, b: 22 };

/** Queue per minute as two lines (open tickets solid, cars in the lane dashed); the table below carries the same numbers. */
const QueueChart: React.FC<{ points: QueuePoint[]; summary: string }> = ({ points, summary }) => {
  if (points.length === 0) return null;
  const maxMin = Math.max(1, points[points.length - 1].minute);
  const maxY = Math.max(2, ...points.map((p) => Math.max(p.openTickets, p.lane)));
  const x = (m: number) => PAD.l + (m / maxMin) * (W - PAD.l - PAD.r);
  const y = (v: number) => H - PAD.b - (v / maxY) * (H - PAD.t - PAD.b);
  const line = (pick: (p: QueuePoint) => number) => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.minute).toFixed(1)} ${y(pick(p)).toFixed(1)}`).join(' ');
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Hàng đợi theo từng phút. ${summary}`} className="w-full h-auto rounded-lg bg-white">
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
          phút {maxMin}
        </text>
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-x-4 text-[11px] text-[#5E463E]">
        <span>
          <span aria-hidden="true" className="inline-block w-4 border-t-2 border-[#C24522] align-middle mr-1" />
          Phiếu đang làm
        </span>
        <span>
          <span aria-hidden="true" className="inline-block w-4 border-t-2 border-dashed border-[#2B2440] align-middle mr-1" />
          Xe trong làn
        </span>
      </figcaption>
    </figure>
  );
};

const verdictClass = (r: CompareRow): string => (!r.changed ? '' : r.verdict === 'better' ? 'bg-[#E3F2E1] font-bold text-[#1F5F2A]' : r.verdict === 'worse' ? 'bg-[#FBE3DD] font-bold text-[#9A2D12]' : 'bg-[#FFF1CC] font-bold text-[#6B4A00]');
const verdictWord = (r: CompareRow): string => (!r.changed ? 'như nhau' : r.verdict === 'better' ? 'tốt hơn' : r.verdict === 'worse' ? 'tệ hơn' : 'khác');

const Compare: React.FC<{ before: SimReport; after: SimReport }> = ({ before, after }) => {
  const rows = compareReports(before, after);
  const same = sameGuests(before, after);
  return (
    <section className="mt-4" aria-label="So sánh hai lần chạy" data-testid="rehearsal-compare">
      <h4 className="text-sm font-bold text-[#241916]">Hai lần chạy, cùng khách</h4>
      <p className="text-[11px] text-[#5E463E]">{same ? 'Khách đến giống hệt nhau ở hai lần chạy. Chỉ khác những gì bạn đã chỉnh.' : 'Khách ở hai lần chạy không hoàn toàn giống nhau (seed khác hoặc lượng khách khác).'}</p>
      <table className="mt-2 w-full text-sm border-collapse">
        <caption className="sr-only">Lần trước và lần này, chỗ khác nhau được tô màu</caption>
        <thead>
          <tr className="text-left text-xs text-[#5E463E]">
            <th scope="col" className="py-1 pr-2">Chỉ số</th>
            <th scope="col" className="py-1 px-2">Lần trước</th>
            <th scope="col" className="py-1 px-2">Lần này</th>
            <th scope="col" className="py-1 pl-2">Khác biệt</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-[#5E463E]/10">
              <th scope="row" className="py-1 pr-2 text-left font-medium text-[#241916]">{r.label}</th>
              <td className="py-1 px-2 tabular-nums">{r.a}</td>
              <td className={`py-1 px-2 tabular-nums ${verdictClass(r)}`}>{r.b}</td>
              <td className={`py-1 pl-2 ${verdictClass(r)}`}>{verdictWord(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
};

/** Rehearsal report in plain Vietnamese (M7): what held the shop back, how busy people and stoves were, the queue, the compliments. */
export const RehearsalReport: React.FC<RehearsalReportProps> = ({ report, baseline, seed, handedOff, onHandoff, onClose }) => {
  const v = formatReport(report);
  return (
    <section className="mx-4 mt-3 rounded-2xl border border-[#2B2440]/25 bg-white p-3" aria-label="Báo cáo tập dượt" data-testid="rehearsal-report">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-display text-base font-bold text-[#2B2440]">Báo cáo tập dượt · mô phỏng</h3>
        <button type="button" onClick={onClose} className={PLAIN}>Đóng báo cáo</button>
      </div>
      <p role="status" className={`mt-1 text-sm font-semibold ${v.perfect ? 'text-[#1F5F2A]' : 'text-[#241916]'}`}>{v.headline}</p>
      <p className="text-[11px] text-[#5E463E]">Seed {seed}. Cùng seed thì khách đến giống hệt nhau.</p>

      <h4 className="mt-3 text-sm font-bold text-[#241916]">Chỗ nghẽn</h4>
      {v.limiting.length === 0 ? (
        <p className="text-sm text-[#5E463E]">Không có chỗ nào làm khách chờ lâu. Bếp chạy trơn tru.</p>
      ) : (
        <ol className="mt-1 space-y-2" data-testid="limiting-list">
          {v.limiting.map((l, i) => (
            <li key={l.resource} className="rounded-xl bg-[#F4F0FA] px-3 py-2 text-sm">
              <strong className="text-[#2B2440]">{i === 0 ? 'Đầu tiên: ' : ''}{l.name}</strong>
              <span className="text-[#5E463E]"> · từ {l.firstAt}, cộng dồn {l.blocked}</span>
              <span className="block text-[#241916]">{l.plain}</span>
            </li>
          ))}
        </ol>
      )}

      <h4 className="mt-3 text-sm font-bold text-[#241916]">Ai và lò bận bao nhiêu</h4>
      <ul className="mt-1 space-y-1" aria-label="Mức độ bận">
        {v.utilization.map((u) => (
          <li key={u.id} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-2 text-sm">
            <span className="text-[#241916]">{u.label}</span>
            <span className="h-3 rounded-full bg-[#5E463E]/10 overflow-hidden" role="meter" aria-label={`${u.label} bận`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={u.pct}>
              <span className="block h-full rounded-full" style={{ width: `${u.pct}%`, background: u.pct >= 85 ? '#C24522' : '#2B2440' }} />
            </span>
            <span className="tabular-nums text-right text-[#5E463E]">{u.pct}%</span>
          </li>
        ))}
      </ul>

      <h4 className="mt-3 text-sm font-bold text-[#241916]">Hàng đợi từng phút</h4>
      <QueueChart points={v.queue} summary={v.queueSummary} />
      <details className="mt-1">
        <summary className="min-h-[44px] flex items-center cursor-pointer text-sm font-semibold text-[#C24522]">Xem bảng số liệu</summary>
        <div className="max-h-56 overflow-auto">
          <table className="w-full text-xs border-collapse" data-testid="queue-table">
            <caption className="sr-only">Phiếu đang làm, xe trong làn và khách ở quầy theo từng phút</caption>
            <thead>
              <tr className="text-left">
                <th scope="col" className="py-1 pr-2">Phút</th>
                <th scope="col" className="py-1 px-2">Phiếu đang làm</th>
                <th scope="col" className="py-1 px-2">Xe trong làn</th>
                <th scope="col" className="py-1 pl-2">Khách ở quầy</th>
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
          Chờ lâu nhất: <strong>{v.longestWait}</strong>.{' '}
          {v.channels.map((c) => `${c.name}: ${c.count} khách, chờ lâu nhất ${c.longest}`).join(' · ')}.
        </p>
      )}

      <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-[#241916]">
        <Heart className="w-4 h-4 text-[#C24522]" aria-hidden="true" />
        Lời khen nhận được: {v.complimentsText}
      </p>

      {baseline && <Compare before={baseline} after={report} />}

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onHandoff} disabled={handedOff} className={PLAIN}>
          <ClipboardList className="w-4 h-4" />
          {handedOff ? 'Đã gửi sang Bảng chuẩn bị' : 'Gửi sang Bảng chuẩn bị'}
        </button>
        <span className="inline-flex items-center gap-1 text-[11px] text-[#5E463E]">
          <RefreshCw className="w-3 h-3" aria-hidden="true" />
          Chỉ đọc: không đổi số liệu của quán thật.
        </span>
      </div>
    </section>
  );
};
