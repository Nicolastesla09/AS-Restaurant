// Rehearsal report formatting (M7): turns a SimReport into plain Vietnamese for the screen. Pure, so it is tested without a browser.
import type { Channel, LimitingResourceId, SimReport, StationId } from '../sim/types.ts';

/** Names of the limiting resources, as the owner says them in the kitchen. */
export const RESOURCE_NAME: Record<LimitingResourceId, string> = {
  burner: 'Lò niêu',
  anh: 'Tay Anh',
  son: 'Son ở cửa sổ',
  lane: 'Làn xe đầy',
  seats: 'Hết bàn',
  portions: 'Hết nguyên liệu',
  break: 'Giờ nghỉ',
};

/** One plain sentence per resource: what it means for the shop. */
export const RESOURCE_PLAIN: Record<LimitingResourceId, string> = {
  burner: 'Cả hai lò niêu đều đang bận, đơn mới phải chờ lò trống.',
  anh: 'Tay Anh không rảnh: Anh còn đang làm món khác nên đơn kế tiếp phải chờ.',
  son: 'Son còn bận ở cửa sổ nên món đã xong phải chờ mới được đưa ra.',
  lane: 'Làn xe đã đầy, xe mới không vào được hoặc bỏ đi.',
  seats: 'Hết bàn ở sân, khách ăn tại chỗ phải chờ hoặc bỏ về.',
  portions: 'Hết nguyên liệu nên có món không làm được.',
  break: 'Có người đang nghỉ nên bếp hoặc cửa sổ thiếu một tay.',
};

export const CHANNEL_NAME: Record<Channel, string> = { drive_thru: 'Xe qua cửa sổ', walk_up: 'Khách đi bộ', dine_in: 'Ăn tại sân' };

const STATION_NAME: Record<StationId, string> = {
  burner: 'Lò niêu',
  grill: 'Vỉ nướng',
  banh_mi_board: 'Bàn bánh mì',
  rolls: 'Bàn cuốn',
  drinks: 'Quầy nước',
  pack: 'Bàn gói',
  window: 'Cửa sổ',
};

export const resourceName = (id: LimitingResourceId | 'none'): string => (id === 'none' ? 'Không có điểm nghẽn' : RESOURCE_NAME[id]);

/** "3 phút 20 giây" style duration. */
export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m === 0) return `${r} giây`;
  return r === 0 ? `${m} phút` : `${m} phút ${r} giây`;
}

export const percent = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * 100);

export interface UtilizationRow {
  id: string;
  label: string;
  pct: number;
}

export function utilizationRows(report: SimReport): UtilizationRow[] {
  const rows: UtilizationRow[] = [
    { id: 'anh', label: 'Tay Anh', pct: percent(report.staffUtilization.anh) },
    { id: 'son', label: 'Son', pct: percent(report.staffUtilization.son) },
  ];
  for (const [id, v] of Object.entries(report.stationUtilization) as [StationId, number][]) {
    if (v === undefined) continue;
    rows.push({ id, label: STATION_NAME[id] ?? id, pct: percent(v) });
  }
  return rows;
}

export interface LimitingRow {
  resource: LimitingResourceId;
  name: string;
  plain: string;
  firstAt: string;
  blocked: string;
}

/** Time of day label for a game-second (minutes into the rehearsal, "phút thứ N"). */
const atMinute = (sec: number): string => `phút thứ ${Math.floor(sec / 60)}`;

export function limitingRows(report: SimReport): LimitingRow[] {
  return report.limiting.map((l) => ({
    resource: l.resource,
    name: RESOURCE_NAME[l.resource],
    plain: RESOURCE_PLAIN[l.resource],
    firstAt: atMinute(l.firstAtSec),
    blocked: formatDuration(l.blockedSec),
  }));
}

export interface QueuePoint {
  minute: number;
  lane: number;
  counter: number;
  openTickets: number;
}

export const queueSeries = (report: SimReport): QueuePoint[] => report.queueByMinute.map((q) => ({ ...q }));

/** One-sentence accessible description of the queue chart. */
export function queueSummary(report: SimReport): string {
  const q = report.queueByMinute;
  if (q.length === 0) return 'Chưa có dữ liệu hàng đợi.';
  let peak = q[0];
  for (const p of q) if (p.openTickets > peak.openTickets) peak = p;
  return `Cao nhất ${peak.openTickets} phiếu đang làm ở phút thứ ${peak.minute}, ${peak.lane} xe trong làn.`;
}

/** Perfect rush: everything served, every ticket inside the quoted window, nobody lost. */
export function isPerfectRush(report: SimReport): boolean {
  return report.servedCount > 0 && report.ticketsWithinQuote === report.servedCount && report.balked === 0 && report.abandoned === 0 && report.stockedOut === 0;
}

export function headline(report: SimReport): string {
  if (report.guests === 0) return 'Chưa có khách nào trong buổi tập dượt này.';
  if (isPerfectRush(report)) return `Buổi tập hoàn hảo: ${report.servedCount} khách đều nhận món trong ${formatDuration(report.quotedWindowSec)}.`;
  const lost = report.balked + report.abandoned;
  const late = report.servedCount - report.ticketsWithinQuote;
  const parts = [`${report.servedCount}/${report.guests} khách đã nhận món`];
  if (late > 0) parts.push(`${late} khách chờ quá ${formatDuration(report.quotedWindowSec)}`);
  if (lost > 0) parts.push(`${lost} khách bỏ đi`);
  if (report.stockedOut > 0) parts.push(`${report.stockedOut} đơn hết nguyên liệu`);
  const first = report.firstLimitingResource === 'none' ? '' : ` Chỗ nghẽn đầu tiên: ${RESOURCE_NAME[report.firstLimitingResource]}.`;
  return `${parts.join(', ')}.${first}`;
}

export interface ReportView {
  headline: string;
  perfect: boolean;
  firstLimiting: string;
  limiting: LimitingRow[];
  utilization: UtilizationRow[];
  queue: QueuePoint[];
  queueSummary: string;
  compliments: number;
  complimentsText: string;
  channels: { channel: Channel; name: string; count: number; longest: string; average: string }[];
  longestWait: string;
}

export function formatReport(report: SimReport): ReportView {
  return {
    headline: headline(report),
    perfect: isPerfectRush(report),
    firstLimiting: resourceName(report.firstLimitingResource),
    limiting: limitingRows(report),
    utilization: utilizationRows(report),
    queue: queueSeries(report),
    queueSummary: queueSummary(report),
    compliments: report.compliments,
    complimentsText: report.compliments === 0 ? 'Chưa có lời khen nào.' : `${report.compliments} lời khen`,
    channels: report.longestWaitByChannel.map((c) => ({
      channel: c.channel,
      name: CHANNEL_NAME[c.channel],
      count: c.count,
      longest: formatDuration(c.longestWaitSec),
      average: formatDuration(c.averageWaitSec),
    })),
    longestWait: formatDuration(report.longestWaitSec),
  };
}

// ---------- side-by-side comparison ----------

export interface CompareRow {
  key: string;
  label: string;
  a: string;
  b: string;
  /** "better" is judged for the shop: more served is better, longer waits are worse. */
  verdict: 'same' | 'better' | 'worse';
  changed: boolean;
}

interface Metric {
  key: string;
  label: string;
  value: (r: SimReport) => number;
  format: (n: number) => string;
  higherIsBetter: boolean;
}

const count = (n: number): string => String(n);
const METRICS: Metric[] = [
  { key: 'served', label: 'Khách đã nhận món', value: (r) => r.servedCount, format: count, higherIsBetter: true },
  { key: 'within', label: 'Trong thời gian hẹn', value: (r) => r.ticketsWithinQuote, format: count, higherIsBetter: true },
  { key: 'balked', label: 'Khách không vào được', value: (r) => r.balked, format: count, higherIsBetter: false },
  { key: 'abandoned', label: 'Khách bỏ đi giữa chừng', value: (r) => r.abandoned, format: count, higherIsBetter: false },
  { key: 'stockedOut', label: 'Đơn hết nguyên liệu', value: (r) => r.stockedOut, format: count, higherIsBetter: false },
  { key: 'longest', label: 'Chờ lâu nhất', value: (r) => r.longestWaitSec, format: formatDuration, higherIsBetter: false },
  { key: 'handoff', label: 'Món xong chờ đưa ra', value: (r) => r.longestHandoffWaitSec, format: formatDuration, higherIsBetter: false },
  { key: 'compliments', label: 'Lời khen', value: (r) => r.compliments, format: count, higherIsBetter: true },
  { key: 'anh', label: 'Tay Anh bận', value: (r) => percent(r.staffUtilization.anh), format: (n) => `${n}%`, higherIsBetter: false },
  { key: 'son', label: 'Son bận', value: (r) => percent(r.staffUtilization.son), format: (n) => `${n}%`, higherIsBetter: false },
];

export function compareReports(a: SimReport, b: SimReport): CompareRow[] {
  const rows: CompareRow[] = METRICS.map((m) => {
    const va = m.value(a);
    const vb = m.value(b);
    const changed = va !== vb;
    const better = m.higherIsBetter ? vb > va : vb < va;
    return { key: m.key, label: m.label, a: m.format(va), b: m.format(vb), changed, verdict: !changed ? 'same' : better ? 'better' : 'worse' };
  });
  const fa = resourceName(a.firstLimitingResource);
  const fb = resourceName(b.firstLimitingResource);
  rows.push({ key: 'first', label: 'Chỗ nghẽn đầu tiên', a: fa, b: fb, changed: fa !== fb, verdict: fa === fb ? 'same' : b.firstLimitingResource === 'none' ? 'better' : a.firstLimitingResource === 'none' ? 'worse' : 'same' });
  return rows;
}

/**
 * Same guests: the same number arrived and every guest who ordered in both runs has the same dish, channel and arrival time
 * (a guest who gave up before ordering in one run has no ticket there, so tickets are matched by guest).
 */
export function sameGuests(a: SimReport, b: SimReport): boolean {
  if (a.guests === 0 || a.guests !== b.guests) return false;
  const byGuest = new Map(b.tickets.map((t) => [t.guestId, t]));
  let shared = 0;
  for (const t of a.tickets) {
    const o = byGuest.get(t.guestId);
    if (!o) continue;
    shared++;
    if (o.dishId !== t.dishId || o.channel !== t.channel || o.arrivedAt !== t.arrivedAt) return false;
  }
  return shared > 0;
}

// ---------- prep sheet handoff ----------

export interface PrepHandoff {
  seed: number;
  total: number;
  dishes: { dishId: string; count: number }[];
  /** Portions left after the run. */
  leftover: { claypot: number; pork: number; baguettes: number; drinks: number };
}

/** Dishes served in the rehearsal, for the read-only prefill of the Prep Advisor. */
export function prepHandoff(report: SimReport, seed: number): PrepHandoff {
  const counts = new Map<string, number>();
  for (const t of report.tickets) if (t.handedOffAt !== null) counts.set(t.dishId, (counts.get(t.dishId) ?? 0) + 1);
  const dishes = [...counts.entries()].map(([dishId, c]) => ({ dishId, count: c })).sort((x, y) => y.count - x.count || x.dishId.localeCompare(y.dishId));
  const inv = report.remainingInventory;
  return {
    seed,
    total: dishes.reduce((s, d) => s + d.count, 0),
    dishes,
    leftover: { claypot: inv.claypotPortions, pork: inv.porkPortions, baguettes: inv.baguettes, drinks: inv.drinkPortions },
  };
}
