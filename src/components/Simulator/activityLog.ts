// Plain-language lines for the aria-live activity log and the ticket rail (Vietnamese first, English toggle).
// Every bubble and event in the scene is mirrored here (plan 10, AGENTS.md accessibility rule).
import { MENU_ITEMS } from '../../data/menuData.ts';
import type { SimEvent, SnapshotTicket, TicketStatus } from '../../sim/types.ts';

export type Lang = 'vi' | 'en';

export function dishName(dishId: string, lang: Lang): string {
  const item = MENU_ITEMS.find((m) => m.id === dishId);
  if (!item) return dishId;
  return lang === 'vi' ? item.nameVi : item.nameEn;
}

const ARCHETYPE_VI: Record<string, string> = {
  'ASU Student': 'Sinh viên ASU',
  'Downtown Tech Worker': 'Dân công nghệ',
  'AZ Spice Lover': 'Người mê cay',
  Snowbird: 'Khách tránh đông',
  'Vietnamese Expat': 'Khách Việt xa quê',
  'vn-american-family': 'Gia đình Việt Mỹ',
  grandparents: 'Ông bà',
  'nurse-scrubs': 'Y tá',
  'construction-worker': 'Thợ xây',
  'two-students': 'Hai bạn sinh viên',
  'office-worker': 'Nhân viên văn phòng',
  'tourist-couple': 'Cặp du khách',
  'delivery-driver': 'Tài xế giao hàng',
  cyclist: 'Người đạp xe',
  'retired-neighbor': 'Bác hàng xóm',
  'vn-student-abroad': 'Du học sinh Việt',
  'food-vlogger': 'Vlogger ẩm thực',
};
const ARCHETYPE_EN: Record<string, string> = {
  'vn-american-family': 'Vietnamese-American family',
  grandparents: 'Grandparents',
  'nurse-scrubs': 'Nurse in scrubs',
  'construction-worker': 'Construction worker',
  'two-students': 'Two students',
  'office-worker': 'Office worker',
  'tourist-couple': 'Tourist couple',
  'delivery-driver': 'Delivery driver',
  cyclist: 'Cyclist',
  'retired-neighbor': 'Retired neighbor',
  'vn-student-abroad': 'Student abroad',
  'food-vlogger': 'Food vlogger',
};

export function archetypeName(id: string, lang: Lang): string {
  return (lang === 'vi' ? ARCHETYPE_VI[id] : ARCHETYPE_EN[id]) ?? id;
}

const CHANNEL: Record<'vi' | 'en', Record<string, string>> = {
  vi: { drive_thru: 'xe qua cửa sổ', walk_up: 'khách tới quầy', dine_in: 'khách ngồi sân' },
  en: { drive_thru: 'drive-thru', walk_up: 'walk-up', dine_in: 'patio' },
};

/** The guest's archetype by id, learned from arrival events (the log needs it for later events). */
export function describeEvent(e: SimEvent, lang: Lang, archetypeOf: (guestId: string) => string | undefined): string | null {
  const who = (id: string) => archetypeName(archetypeOf(id) ?? '', lang) || (lang === 'vi' ? 'Khách' : 'A guest');
  switch (e.type) {
    case 'shop_opened':
      return lang === 'vi' ? 'Quán mở cửa.' : 'The shop is open.';
    case 'shop_closed':
      return lang === 'vi' ? 'Quán đóng cửa.' : 'The shop is closed.';
    case 'guest_arrived':
      return lang === 'vi' ? `${archetypeName(e.archetype, lang)} vừa tới (${CHANNEL.vi[e.channel]}).` : `${archetypeName(e.archetype, lang)} arrived (${CHANNEL.en[e.channel]}).`;
    case 'order_placed':
      return lang === 'vi' ? `${who(e.guestId)} gọi ${dishName(e.dishId, lang)}.` : `${who(e.guestId)} ordered ${dishName(e.dishId, lang)}.`;
    case 'ticket_ready':
      return lang === 'vi' ? `Phiếu của ${who(e.guestId)} đã xong.` : `${who(e.guestId)}'s order is ready.`;
    case 'handed_off':
      return lang === 'vi' ? `Đã giao món cho ${who(e.guestId)}.` : `Handed off to ${who(e.guestId)}.`;
    case 'car_balked':
      return lang === 'vi' ? 'Một xe chạy qua vì làn đã đầy.' : 'A car drove past because the lane was full.';
    case 'guest_abandoned':
      return lang === 'vi' ? `${who(e.guestId)} bỏ đi vì chờ lâu.` : `${who(e.guestId)} left after waiting too long.`;
    case 'guest_seated':
      return lang === 'vi' ? `${who(e.guestId)} đã ngồi xuống.` : `${who(e.guestId)} sat down.`;
    case 'compliment':
      return lang === 'vi' ? `${who(e.guestId)} khen: "Ngon quá!"` : `${who(e.guestId)} said it was delicious.`;
    case 'staff_break_started':
      return lang === 'vi' ? `${e.staff === 'anh' ? 'Chị Anh' : 'Son'} nghỉ giải lao.` : `${e.staff === 'anh' ? 'Anh' : 'Son'} is on a break.`;
    case 'staff_break_ended':
      return lang === 'vi' ? `${e.staff === 'anh' ? 'Chị Anh' : 'Son'} quay lại làm việc.` : `${e.staff === 'anh' ? 'Anh' : 'Son'} is back.`;
    default:
      return null;
  }
}

const STATUS: Record<TicketStatus, { vi: string; en: string }> = {
  placed: { vi: 'Mới nhận', en: 'New' },
  accepted: { vi: 'Đã nhận', en: 'Accepted' },
  in_progress: { vi: 'Đang làm', en: 'Cooking' },
  ready: { vi: 'Xong rồi', en: 'Ready' },
  handed_off: { vi: 'Đã giao', en: 'Handed off' },
  eating: { vi: 'Đang ăn', en: 'Eating' },
  bussed: { vi: 'Dọn xong', en: 'Cleared' },
  closed: { vi: 'Hoàn tất', en: 'Done' },
  balked: { vi: 'Bỏ qua', en: 'Balked' },
  abandoned: { vi: 'Đã bỏ', en: 'Left' },
};

export function ticketStatus(status: TicketStatus, lang: Lang): string {
  return STATUS[status][lang];
}

/** Label of a ticket-rail button. */
export function ticketLabel(t: SnapshotTicket, archetype: string | undefined, lang: Lang): string {
  const who = archetype ? archetypeName(archetype, lang) : lang === 'vi' ? 'Khách' : 'Guest';
  return `${dishName(t.dishId, lang)} · ${who} · ${ticketStatus(t.status, lang)}`;
}

/** Tickets worth showing on the rail: the ones still moving through the shop, oldest first. */
export function railTickets(tickets: readonly SnapshotTicket[]): SnapshotTicket[] {
  return tickets.filter((t) => t.status !== 'closed' && t.status !== 'abandoned' && t.status !== 'balked' && t.status !== 'bussed');
}
