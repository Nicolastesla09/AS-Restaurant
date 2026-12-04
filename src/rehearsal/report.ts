// Rehearsal report formatting (M7): turns a SimReport into plain Vietnamese (or English, M8) for the screen. Pure, so it is tested
// without a browser. Every function takes an optional language and defaults to Vietnamese.
import { gameMenuItems, staffName } from '../content/index.ts';
import { BANH_MI_PARTS_FOR_REPORT } from './reportParts.ts';
import type { Channel, LimitingResourceId, PostId, SimReport, StaffId, StationId } from '../sim/types.ts';

export type ReportLang = 'vi' | 'en';

/** Names of the limiting resources, as the owner says them in the kitchen. */
export const RESOURCE_NAME_EN: Record<LimitingResourceId, string> = {
  burner: 'Claypot burners',
  cook: 'Cook’s hands',
  front: 'The front',
  lane: 'Lane full',
  seats: 'No free tables',
  portions: 'Out of ingredients',
  break: 'Break time',
  rotation: 'Shift swap',
  oven: 'Bánh mì oven',
  soup: 'Broth pots',
  fryer: 'Fryer',
  bar: 'Beer and drinks bar',
};
export const RESOURCE_NAME: Record<LimitingResourceId, string> = {
  burner: 'Lò niêu',
  cook: 'Tay đầu bếp',
  front: 'Quầy trước',
  lane: 'Làn xe đầy',
  seats: 'Hết bàn',
  portions: 'Hết nguyên liệu',
  break: 'Giờ nghỉ',
  rotation: 'Đang đổi ca',
  oven: 'Lò nướng bánh',
  soup: 'Nồi nước dùng',
  fryer: 'Bếp chiên',
  bar: 'Quầy bia & nước',
};

/** One plain sentence per resource: what it means for the shop. */
export const RESOURCE_PLAIN: Record<LimitingResourceId, string> = {
  burner: 'Cả hai lò niêu đều đang bận, đơn mới phải chờ lò trống.',
  cook: 'Tay đầu bếp không rảnh: người ở bếp còn đang làm món khác nên đơn kế tiếp phải chờ.',
  front: 'Quầy trước còn bận nên món đã xong phải chờ mới được đưa ra.',
  lane: 'Làn xe đã đầy, xe mới không vào được hoặc bỏ đi.',
  seats: 'Hết bàn trong nhà và ngoài hiên, khách ăn tại chỗ phải chờ hoặc bỏ về.',
  portions: 'Hết nguyên liệu nên có món không làm được.',
  break: 'Có người đang nghỉ nên bếp hoặc cửa sổ thiếu một tay.',
  rotation: 'Hai người đang đi đổi ca và bàn giao nên đơn kế tiếp phải chờ.',
  oven: 'Lò nướng bánh mì đang đầy, bánh mì mới phải chờ lò trống.',
  soup: 'Hai nồi nước dùng đang bận, phở và bún bò phải chờ.',
  fryer: 'Bếp chiên đang bận nên chả giò phải chờ.',
  bar: 'Quầy bia và nước đang bận nên đồ uống phải chờ.',
};

export const RESOURCE_PLAIN_EN: Record<LimitingResourceId, string> = {
  burner: 'Both claypot burners are busy, so new orders wait for a free burner.',
  cook: 'The cook’s hands are full with another dish, so the next order has to wait.',
  front: 'The front is still busy, so finished food waits to be handed out.',
  lane: 'The lane is full: new cars cannot get in, or drive away.',
  seats: 'No free tables indoors or on the patio: guests who eat in wait or leave.',
  portions: 'Ingredients ran out, so some dishes cannot be made.',
  break: 'Someone is on a break, so the kitchen or the window is a pair of hands short.',
  rotation: 'Both people are walking over and handing the posts over, so the next order waits.',
  oven: 'The bánh mì oven is full, so new sandwiches wait for a free slot.',
  soup: 'Both broth pots are busy, so phở and bún bò wait.',
  fryer: 'The fryer is busy, so spring rolls wait.',
  bar: 'The beer and drinks bar is busy, so drinks wait.',
};

export const CHANNEL_NAME: Record<Channel, string> = { drive_thru: 'Xe qua cửa sổ', walk_up: 'Mang đi', dine_in: 'Ăn tại quán' };
export const CHANNEL_NAME_EN: Record<Channel, string> = { drive_thru: 'Drive-thru', walk_up: 'Take-away', dine_in: 'Eat in' };

const STATION_NAME_EN: Record<StationId, string> = {
  burner: 'Claypot burners',
  grill: 'Grill',
  banh_mi_board: 'Banh mi board',
  rolls: 'Roll station',
  drinks: 'Drinks bar',
  pack: 'Packing table',
  window: 'Window',
  counter: 'Cashier counter',
  oven: 'Banh mi oven',
  soup: 'Broth pots',
  fryer: 'Fryer',
  bar: 'Beer and drinks bar',
};
const STATION_NAME: Record<StationId, string> = {
  burner: 'Lò niêu',
  grill: 'Vỉ nướng',
  banh_mi_board: 'Bàn bánh mì',
  rolls: 'Bàn cuốn',
  drinks: 'Quầy nước',
  pack: 'Bàn gói',
  window: 'Cửa sổ',
  counter: 'Quầy thu ngân',
  oven: 'Lò nướng bánh',
  soup: 'Nồi nước dùng',
  fryer: 'Bếp chiên',
  bar: 'Quầy bia & nước',
};

export const resourceName = (id: LimitingResourceId | 'none', lang: ReportLang = 'vi'): string =>
  id === 'none' ? (lang === 'vi' ? 'Không có điểm nghẽn' : 'No bottleneck') : (lang === 'vi' ? RESOURCE_NAME : RESOURCE_NAME_EN)[id];

/** "3 phút 20 giây" style duration. */
export function formatDuration(sec: number, lang: ReportLang = 'vi'): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (lang === 'en') {
    if (m === 0) return `${r} s`;
    return r === 0 ? `${m} min` : `${m} min ${r} s`;
  }
  if (m === 0) return `${r} giây`;
  return r === 0 ? `${m} phút` : `${m} phút ${r} giây`;
}

export const percent = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * 100);

export interface UtilizationRow {
  id: string;
  label: string;
  pct: number;
}

export function utilizationRows(report: SimReport, lang: ReportLang = 'vi'): UtilizationRow[] {
  const names = lang === 'vi' ? STATION_NAME : STATION_NAME_EN;
  const postNames: Record<PostId, string> = lang === 'vi' ? { kitchen: 'Bếp', front: 'Quầy trước' } : { kitchen: 'Kitchen post', front: 'Front post' };
  const rows: UtilizationRow[] = [
    { id: 'post_kitchen', label: postNames.kitchen, pct: percent(report.postUtilization.kitchen) },
    { id: 'post_front', label: postNames.front, pct: percent(report.postUtilization.front) },
    { id: 'anh', label: staffName('anh', lang), pct: percent(report.staffUtilization.anh) },
    { id: 'son', label: staffName('son', lang), pct: percent(report.staffUtilization.son) },
  ];
  for (const [id, v] of Object.entries(report.stationUtilization) as [StationId, number][]) {
    if (v === undefined) continue;
    rows.push({ id, label: names[id] ?? id, pct: percent(v) });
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
const atMinute = (sec: number, lang: ReportLang): string => (lang === 'vi' ? `phút thứ ${Math.floor(sec / 60)}` : `minute ${Math.floor(sec / 60)}`);

export function limitingRows(report: SimReport, lang: ReportLang = 'vi'): LimitingRow[] {
  return report.limiting.map((l) => ({
    resource: l.resource,
    name: (lang === 'vi' ? RESOURCE_NAME : RESOURCE_NAME_EN)[l.resource],
    plain: (lang === 'vi' ? RESOURCE_PLAIN : RESOURCE_PLAIN_EN)[l.resource],
    firstAt: atMinute(l.firstAtSec, lang),
    blocked: formatDuration(l.blockedSec, lang),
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
export function queueSummary(report: SimReport, lang: ReportLang = 'vi'): string {
  const q = report.queueByMinute;
  if (q.length === 0) return lang === 'vi' ? 'Chưa có dữ liệu hàng đợi.' : 'No queue data yet.';
  let peak = q[0];
  for (const p of q) if (p.openTickets > peak.openTickets) peak = p;
  return lang === 'vi'
    ? `Cao nhất ${peak.openTickets} phiếu đang làm ở phút thứ ${peak.minute}, ${peak.lane} xe trong làn.`
    : `Peak: ${peak.openTickets} open tickets at minute ${peak.minute}, ${peak.lane} cars in the lane.`;
}

/** Perfect rush: everything served, every ticket inside the quoted window, nobody lost. */
export function isPerfectRush(report: SimReport): boolean {
  return report.servedCount > 0 && report.ticketsWithinQuote === report.servedCount && report.balked === 0 && report.abandoned === 0 && report.stockedOut === 0;
}

export function headline(report: SimReport, lang: ReportLang = 'vi'): string {
  if (lang === 'en') return headlineEn(report);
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

function headlineEn(report: SimReport): string {
  if (report.guests === 0) return 'No guests came in this rehearsal.';
  if (isPerfectRush(report)) return `A perfect rush: all ${report.servedCount} guests got their food within ${formatDuration(report.quotedWindowSec, 'en')}.`;
  const lost = report.balked + report.abandoned;
  const late = report.servedCount - report.ticketsWithinQuote;
  const parts = [`${report.servedCount}/${report.guests} guests were served`];
  if (late > 0) parts.push(`${late} waited longer than ${formatDuration(report.quotedWindowSec, 'en')}`);
  if (lost > 0) parts.push(`${lost} guests left`);
  if (report.stockedOut > 0) parts.push(`${report.stockedOut} orders ran out of ingredients`);
  const first = report.firstLimitingResource === 'none' ? '' : ` First bottleneck: ${RESOURCE_NAME_EN[report.firstLimitingResource]}.`;
  return `${parts.join(', ')}.${first}`;
}

export interface RotationBlock {
  /** False when nobody swapped (rotation off or no swap needed); the UI still shows the block when it was requested. */
  count: number;
  skipped: number;
  deferred: number;
  handoff: string;
  handoffMin: number;
  crispLost: number;
  /** Share of each person's time at each post, 0..100. */
  people: { id: StaffId; name: string; kitchenPct: number; frontPct: number }[];
  summary: string;
}

export function rotationBlock(report: SimReport, lang: ReportLang = 'vi'): RotationBlock {
  const people = (['anh', 'son'] as const).map((id) => {
    const k = report.staffPostSec[id].kitchen;
    const f = report.staffPostSec[id].front;
    const total = Math.max(1, k + f);
    return { id, name: staffName(id, lang), kitchenPct: Math.round((k / total) * 100), frontPct: 100 - Math.round((k / total) * 100) };
  });
  const r = report.rotation;
  const minutes = Math.round((r.handoffSec / 60) * 10) / 10;
  const summary =
    lang === 'vi'
      ? `${r.count} lần đổi ca, ${minutes} phút bàn giao, ${r.crispLostNearRotation} niêu mất độ giòn gần lúc đổi ca.`
      : `${r.count} shift swap${r.count === 1 ? '' : 's'}, ${minutes} min of hand-overs, ${r.crispLostNearRotation} claypot crust${r.crispLostNearRotation === 1 ? '' : 's'} lost near a swap.`;
  return { count: r.count, skipped: r.skipped, deferred: r.deferred, handoff: formatDuration(r.handoffSec, lang), handoffMin: minutes, crispLost: r.crispLostNearRotation, people, summary };
}

export interface MenuBlock {
  title: string;
  rows: { id: string; name: string; count: number }[];
  drinksText: string;
  salesText: string;
  banhMi: { title: string; builtText: string; rightText: string; missedText: string; reactionsText: string } | null;
}

/** The Thực đơn and Bánh mì blocks of the report (v6 9). Sales use placeholder prices for the new items. */
export function menuBlock(report: SimReport, lang: ReportLang = 'vi'): MenuBlock {
  const vi = lang === 'vi';
  const rows = Object.entries(report.menu.byDish)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, 5)
    .map(([id, count]) => {
      const m = gameMenuItems.find((x) => x.id === id);
      return { id, name: m ? (vi ? m.nameVi : m.nameEn) : id, count };
    });
  const usd = (n: number) => `$${n.toFixed(2)}`;
  const b = report.banhMi;
  const missed = Object.entries(b.mismatchByPart).sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0))[0];
  const pct = b.byPlayer > 0 ? Math.round((b.playerPerfect / b.byPlayer) * 100) : null;
  const partName = (p: string) => BANH_MI_PARTS_FOR_REPORT[p]?.[vi ? 0 : 1] ?? p;
  return {
    title: vi ? 'Thực đơn' : 'Menu',
    rows,
    drinksText: vi ? `Nước đã bán: ${report.menu.drinks} · bia/rượu: ${report.menu.alcohol} · kiểm tra ID: ${report.menu.idChecks}` : `Drinks sold: ${report.menu.drinks} · beer/wine: ${report.menu.alcohol} · ID checks: ${report.menu.idChecks}`,
    salesText: vi ? `Doanh thu (giá tạm): ${usd(report.menu.salesUsd)} · trung bình mỗi phiếu ${usd(report.menu.avgTicketUsd)}` : `Sales (placeholder prices): ${usd(report.menu.salesUsd)} · average ticket ${usd(report.menu.avgTicketUsd)}`,
    banhMi:
      b.built === 0
        ? null
        : {
            title: vi ? 'Bánh mì theo ý khách' : 'Bánh mì your way',
            builtText: vi ? `Đã làm ${b.built} ổ (${b.byPlayer} do bạn làm)` : `${b.built} built (${b.byPlayer} by you)`,
            rightText: pct === null ? (vi ? 'Đúng ý: chưa có ổ nào bạn làm' : 'Right first time: none built by you yet') : vi ? `Đúng ý: ${pct}%` : `Right first time: ${pct}%`,
            missedText: missed && (missed[1] ?? 0) > 0 ? (vi ? `Hay sai nhất: ${partName(missed[0])}` : `Most missed: ${partName(missed[0])}`) : vi ? 'Không có phần nào hay sai' : 'No part was often missed',
            reactionsText: vi ? `Khách phản ứng: ${b.reactions.perfect} đúng ý · ${b.reactions.minor} hơi lệch · ${b.reactions.wrong} sai` : `Reactions: ${b.reactions.perfect} spot on · ${b.reactions.minor} a little off · ${b.reactions.wrong} wrong`,
          },
  };
}

export interface ReportView {
  menu: MenuBlock;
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
  rotation: RotationBlock;
  /** "Trong nhà 5 · Ngoài hiên 3" and the table-check count, plain text for the report. */
  seatsText: string;
  checksText: string;
}

export function formatReport(report: SimReport, lang: ReportLang = 'vi'): ReportView {
  const channelNames = lang === 'vi' ? CHANNEL_NAME : CHANNEL_NAME_EN;
  return {
    menu: menuBlock(report, lang),
    headline: headline(report, lang),
    perfect: isPerfectRush(report),
    firstLimiting: resourceName(report.firstLimitingResource, lang),
    limiting: limitingRows(report, lang),
    utilization: utilizationRows(report, lang),
    queue: queueSeries(report),
    queueSummary: queueSummary(report, lang),
    compliments: report.compliments,
    complimentsText:
      lang === 'vi'
        ? report.compliments === 0 ? 'Chưa có lời khen nào.' : `${report.compliments} lời khen`
        : report.compliments === 0 ? 'No compliments yet.' : `${report.compliments} compliment${report.compliments === 1 ? '' : 's'}`,
    channels: report.longestWaitByChannel.map((c) => ({
      channel: c.channel,
      name: channelNames[c.channel],
      count: c.count,
      longest: formatDuration(c.longestWaitSec, lang),
      average: formatDuration(c.averageWaitSec, lang),
    })),
    longestWait: formatDuration(report.longestWaitSec, lang),
    rotation: rotationBlock(report, lang),
    seatsText:
      lang === 'vi'
        ? `Trong nhà ${report.seatsByArea.indoor.seated} · Ngoài hiên ${report.seatsByArea.patio.seated}`
        : `Indoors ${report.seatsByArea.indoor.seated} · Patio ${report.seatsByArea.patio.seated}`,
    checksText: lang === 'vi' ? `Hỏi thăm bàn: ${report.tableChecks}` : `Table checks: ${report.tableChecks}`,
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
  labelEn: string;
  value: (r: SimReport) => number;
  format: (n: number, lang: ReportLang) => string;
  higherIsBetter: boolean;
}

const count = (n: number): string => String(n);
const dur = (n: number, lang: ReportLang): string => formatDuration(n, lang);
const METRICS: Metric[] = [
  { key: 'served', label: 'Khách đã nhận món', labelEn: 'Guests served', value: (r) => r.servedCount, format: count, higherIsBetter: true },
  { key: 'within', label: 'Trong thời gian hẹn', labelEn: 'Within the quoted time', value: (r) => r.ticketsWithinQuote, format: count, higherIsBetter: true },
  { key: 'balked', label: 'Khách không vào được', labelEn: 'Guests who could not get in', value: (r) => r.balked, format: count, higherIsBetter: false },
  { key: 'abandoned', label: 'Khách bỏ đi giữa chừng', labelEn: 'Guests who gave up while waiting', value: (r) => r.abandoned, format: count, higherIsBetter: false },
  { key: 'stockedOut', label: 'Đơn hết nguyên liệu', labelEn: 'Orders out of ingredients', value: (r) => r.stockedOut, format: count, higherIsBetter: false },
  { key: 'longest', label: 'Chờ lâu nhất', labelEn: 'Longest wait', value: (r) => r.longestWaitSec, format: dur, higherIsBetter: false },
  { key: 'handoff', label: 'Món xong chờ đưa ra', labelEn: 'Finished food waiting to be handed out', value: (r) => r.longestHandoffWaitSec, format: dur, higherIsBetter: false },
  { key: 'compliments', label: 'Lời khen', labelEn: 'Compliments', value: (r) => r.compliments, format: count, higherIsBetter: true },
  { key: 'anh', label: `${staffName('anh')} bận`, labelEn: `${staffName('anh')} busy`, value: (r) => percent(r.staffUtilization.anh), format: (n) => `${n}%`, higherIsBetter: false },
  { key: 'son', label: `${staffName('son')} bận`, labelEn: `${staffName('son')} busy`, value: (r) => percent(r.staffUtilization.son), format: (n) => `${n}%`, higherIsBetter: false },
  { key: 'indoor', label: 'Khách ngồi trong nhà', labelEn: 'Parties seated indoors', value: (r) => r.seatsByArea.indoor.seated, format: count, higherIsBetter: true },
  { key: 'checks', label: 'Lần hỏi thăm bàn', labelEn: 'Table checks', value: (r) => r.tableChecks, format: count, higherIsBetter: true },
  { key: 'swaps', label: 'Số lần đổi ca', labelEn: 'Shift swaps', value: (r) => r.rotation.count, format: count, higherIsBetter: false },
  { key: 'handover', label: 'Phút bàn giao', labelEn: 'Hand-over minutes', value: (r) => Math.round((r.rotation.handoffSec / 60) * 10) / 10, format: (n, lang) => (lang === 'vi' ? `${n} phút` : `${n} min`), higherIsBetter: false },
];

export function compareReports(a: SimReport, b: SimReport, lang: ReportLang = 'vi'): CompareRow[] {
  const rows: CompareRow[] = METRICS.map((m) => {
    const va = m.value(a);
    const vb = m.value(b);
    const changed = va !== vb;
    const better = m.higherIsBetter ? vb > va : vb < va;
    return { key: m.key, label: lang === 'vi' ? m.label : m.labelEn, a: m.format(va, lang), b: m.format(vb, lang), changed, verdict: !changed ? 'same' : better ? 'better' : 'worse' };
  });
  const fa = resourceName(a.firstLimitingResource, lang);
  const fb = resourceName(b.firstLimitingResource, lang);
  rows.push({ key: 'first', label: lang === 'vi' ? 'Chỗ nghẽn đầu tiên' : 'First bottleneck', a: fa, b: fb, changed: fa !== fb, verdict: fa === fb ? 'same' : b.firstLimitingResource === 'none' ? 'better' : a.firstLimitingResource === 'none' ? 'worse' : 'same' });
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
