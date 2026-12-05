import { weatherText } from './Hud/weatherModel.ts';
// Plain-language lines for the aria-live activity log and the ticket rail (Vietnamese first, English toggle).
// Every bubble and event in the scene is mirrored here (plan 10, AGENTS.md accessibility rule).
import { banhMiContent, coupleContent, gameMenuItems, rolesContent, staffAddress, staffContent, staffName } from '../../content/index.ts';
import type { BanhMiPart, PostId, SimEvent, SnapshotTicket, StaffId, StaffRole, TicketStatus } from '../../sim/types.ts';

export type Lang = 'vi' | 'en';

export function dishName(dishId: string, lang: Lang): string {
  const item = gameMenuItems.find((m) => m.id === dishId);
  if (!item) return dishId;
  return lang === 'vi' ? item.nameVi : item.nameEn;
}

/** A bánh mì part by its name in the log ("pâté", "ổ lớn"); the key `big` is a code key and never shown. */
export function partLabel(part: BanhMiPart | 'drink', lang: Lang): string {
  if (part === 'drink') return lang === 'vi' ? 'đồ uống' : 'the drink';
  if (part === 'bread') return lang === 'vi' ? banhMiContent.breads.big.vi.toLowerCase() : banhMiContent.breads.big.en.toLowerCase();
  if (part === 'filling') return lang === 'vi' ? 'nhân' : 'filling';
  const def = banhMiContent.parts.find((p) => p.id === part);
  const label = lang === 'vi' ? def?.vi : def?.en;
  return (Array.isArray(label) ? label[1] : label ?? part).toLowerCase();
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
  vi: { drive_thru: 'xe qua cửa sổ', walk_up: 'mang đi', dine_in: 'ăn tại quán' },
  en: { drive_thru: 'drive-thru', walk_up: 'take-away', dine_in: 'eat in' },
};

/** Table number from a table id like T7. */
export function tableNumber(tableId: string | null | undefined): string {
  return (tableId ?? '').replace(/\D/g, '') || '?';
}

/** The guest's archetype by id, learned from arrival events (the log needs it for later events). */
/** The open line of each couple moment until its reply makes one log line ("Sơn: … — Loan Anh: …"). */
const openLines = new Map<string, { who: StaffId; text: string }>();

export function describeEvent(
  e: SimEvent,
  lang: Lang,
  archetypeOf: (guestId: string) => string | undefined,
  channelOf: (guestId: string) => string | undefined = () => undefined
): string | null {
  const who = (id: string) => archetypeName(archetypeOf(id) ?? '', lang) || (lang === 'vi' ? 'Khách' : 'A guest');
  switch (e.type) {
    case 'weather_changed':
      return weatherText(lang).log.changed.replace('{to}', weatherText(lang).states[e.to].toLowerCase());
    case 'patio_closed':
      return weatherText(lang).log.patioClosed;
    case 'patio_opened':
      return weatherText(lang).log.patioOpened;
    case 'restock_started':
      return weatherText(lang).log.restockStarted.replace('{who}', staffName(e.staff));
    case 'restock_done':
      return weatherText(lang).log.restockDone;
    case 'shop_opened':
      return lang === 'vi' ? 'Quán mở cửa.' : 'The shop is open.';
    case 'shop_closed':
      return lang === 'vi' ? 'Quán đóng cửa.' : 'The shop is closed.';
    case 'guest_arrived':
      return lang === 'vi' ? `${archetypeName(e.archetype, lang)} vừa tới (${CHANNEL.vi[e.channel]}).` : `${archetypeName(e.archetype, lang)} arrived (${CHANNEL.en[e.channel]}).`;
    case 'order_placed': {
      const drink = e.drinkId ? dishName(e.drinkId, lang) : null;
      if (drink) return lang === 'vi' ? `${who(e.guestId)} gọi ${dishName(e.dishId, lang)}, thêm ${drink}.` : `${who(e.guestId)} ordered ${dishName(e.dishId, lang)} and a ${drink}.`;
      return lang === 'vi' ? `${who(e.guestId)} gọi ${dishName(e.dishId, lang)}.` : `${who(e.guestId)} ordered ${dishName(e.dishId, lang)}.`;
    }
    case 'id_checked':
      if (e.ok) return lang === 'vi' ? `${staffName(e.staff)} xem ID của ${who(e.guestId)}: đủ tuổi, ${dishName(e.drinkId, lang)} nhé.` : `${staffName(e.staff)} checked ${who(e.guestId)}'s ID: all good for the ${dishName(e.drinkId, lang)}.`;
      return lang === 'vi' ? `${who(e.guestId)} quên ID nên đổi sang ${dishName(e.drinkId, lang)}.` : `${who(e.guestId)} forgot their ID and takes the ${dishName(e.drinkId, lang)} instead.`;
    case 'order_mistake':
      if (!e.part) return lang === 'vi' ? `${who(e.guestId)} đính chính món: không phải ${dishName(e.wrongDishId, lang)}.` : `${who(e.guestId)} corrected the dish: not the ${dishName(e.wrongDishId, lang)}.`;
      return lang === 'vi' ? `${who(e.guestId)} đính chính: ${partLabel(e.part, lang)} chưa đúng ý.` : `${who(e.guestId)} corrected the order: ${partLabel(e.part, lang)} was not right.`;
    case 'build_opened':
      return lang === 'vi' ? `${staffName(e.staff)} bắt đầu kẹp bánh mì phiếu ${e.ticketId}.` : `${staffName(e.staff)} started building the bánh mì for ticket ${e.ticketId}.`;
    case 'banh_mi_layer':
      return lang === 'vi' ? `Thêm ${partLabel(e.part, lang)} vào bánh mì.` : `Added ${partLabel(e.part, lang)} to the bánh mì.`;
    case 'banh_mi_built':
      if (e.by === 'ai') return lang === 'vi' ? `Bánh mì phiếu ${e.ticketId} kẹp xong, đúng phiếu.` : `Bánh mì for ticket ${e.ticketId} is built exactly to the ticket.`;
      return lang === 'vi'
        ? `Bánh mì phiếu ${e.ticketId} kẹp xong (${Math.round(e.accuracy * 100)}% đúng phiếu${e.mismatches.length ? `, lệch ${e.mismatches.map((m) => partLabel(m, lang)).join(', ')}` : ''}).`
        : `Bánh mì for ticket ${e.ticketId} is built (${Math.round(e.accuracy * 100)}% to the ticket${e.mismatches.length ? `, off on ${e.mismatches.map((m) => partLabel(m, lang)).join(', ')}` : ''}).`;
    case 'guest_reacted':
      if (e.verdict === 'perfect') return lang === 'vi' ? `${who(e.guestId)} thấy bánh mì đúng ý.` : `${who(e.guestId)} found the bánh mì exactly right.`;
      if (e.verdict === 'minor') return lang === 'vi' ? `${who(e.guestId)} thấy bánh mì hơi lệch (${e.mismatches.map((m) => partLabel(m, lang)).join(', ')}) nhưng vẫn ổn.` : `${who(e.guestId)} found the bánh mì a little off (${e.mismatches.map((m) => partLabel(m, lang)).join(', ')}) but fine.`;
      return lang === 'vi' ? `${who(e.guestId)} thấy bánh mì sai ý (${e.mismatches.map((m) => partLabel(m, lang)).join(', ')}).` : `${who(e.guestId)} found the bánh mì wrong (${e.mismatches.map((m) => partLabel(m, lang)).join(', ')}).`;
    case 'ticket_ready':
      return lang === 'vi' ? `Phiếu của ${who(e.guestId)} đã xong.` : `${who(e.guestId)}'s order is ready.`;
    case 'handed_off':
      if (channelOf(e.guestId) === 'walk_up') return lang === 'vi' ? `${who(e.guestId)} nhận túi mang đi.` : `${who(e.guestId)} picked up the take-away bag.`;
      if (channelOf(e.guestId) === 'dine_in') return lang === 'vi' ? `Món đã ra bàn cho ${who(e.guestId)}.` : `Food reached ${who(e.guestId)}'s table.`;
      return lang === 'vi' ? `Đã giao món cho ${who(e.guestId)}.` : `Handed off to ${who(e.guestId)}.`;
    case 'car_balked':
      return lang === 'vi' ? 'Một xe chạy qua vì làn đã đầy.' : 'A car drove past because the lane was full.';
    case 'guest_abandoned':
      return lang === 'vi' ? `${who(e.guestId)} bỏ đi vì chờ lâu.` : `${who(e.guestId)} left after waiting too long.`;
    case 'guest_seated': {
      const table = tableNumber(e.tableId);
      const where = lang === 'vi' ? (e.area === 'indoor' ? 'trong quán' : 'ngoài sân') : e.area === 'indoor' ? 'indoors' : 'on the patio';
      return lang === 'vi' ? `${who(e.guestId)} ngồi bàn ${table} (${where}).` : `${who(e.guestId)} sat at table ${table} (${where}).`;
    }
    case 'table_checked':
      return lang === 'vi' ? `${staffName(e.staff ?? 'son')} ghé hỏi bàn ${tableNumber(e.tableId)} xem món có vừa miệng không.` : `${staffName(e.staff ?? 'son')} checked on table ${tableNumber(e.tableId)}.`;
    case 'compliment':
      return lang === 'vi' ? `${who(e.guestId)} khen: "Ngon quá!"` : `${who(e.guestId)} said it was delicious.`;
    case 'couple_moment': {
      const line = coupleContent.lines.find((l) => l.id === e.lineId);
      if (line) openLines.set(e.momentId, { who: e.speaker, text: lang === 'en' ? line.en : e.lang === 'mix' ? line.mix : line.vi });
      if (openLines.size > 40) openLines.delete(openLines.keys().next().value as string);
      return null;
    }
    case 'couple_reply': {
      const open = openLines.get(e.momentId);
      const line = coupleContent.lines.find((l) => l.id === e.lineId);
      if (!line) return null;
      const text = lang === 'en' ? line.en : e.lang === 'mix' ? line.mix : line.vi;
      return open ? `${staffName(open.who)}: “${open.text}” — ${staffName(e.staff)}: “${text}”` : `${staffName(e.staff)}: “${text}”`;
    }
    case 'couple_help':
      return lang === 'vi' ? `${staffName(e.helper)} đỡ ${staffName(e.to)} một việc.` : `${staffName(e.helper)} takes one job off ${staffName(e.to)}.`;
    case 'went_home':
      return lang === 'vi' ? 'Loan Anh và Sơn về tới nhà.' : 'Loan Anh and Sơn are home.';
    case 'staff_break_started':
      if (e.reason === 'couple') return lang === 'vi' ? `${staffName(e.staff)} nghỉ xíu (hai phút).` : `${staffName(e.staff)} takes a short breather (two minutes).`;
      return lang === 'vi' ? `${staffName(e.staff)} nghỉ giải lao.` : `${staffName(e.staff)} is on a break.`;
    case 'staff_break_ended':
      return lang === 'vi' ? `${staffName(e.staff)} quay lại làm việc.` : `${staffName(e.staff)} is back.`;
    case 'rotation_requested':
      if (e.reason === 'command') return lang === 'vi' ? 'Bạn gọi đổi ca ngay: hai người sắp đổi chỗ.' : 'You asked for a shift swap now: both are about to switch places.';
      return lang === 'vi' ? 'Sắp đổi ca: hai người chuẩn bị đổi chỗ.' : 'Shift swap coming up: both are about to switch places.';
    case 'rotation_deferred':
      return lang === 'vi' ? 'Đổi ca chờ thêm một chút vì niêu sắp cần người.' : 'The shift swap waits a moment: a claypot needs hands soon.';
    case 'rotation_skipped':
      if (e.reason === 'break') return lang === 'vi' ? 'Hoãn đổi ca vì có người đang nghỉ giải lao.' : 'The shift swap is postponed: someone is on a break.';
      if (e.reason === 'absent') return lang === 'vi' ? 'Không đổi ca được vì thiếu một người.' : 'No shift swap: someone is missing.';
      return lang === 'vi' ? 'Quán đóng cửa nên không đổi ca.' : 'The shop is closed, so no shift swap.';
    case 'staff_rotated': {
      const cook: StaffId = e.posts.anh === 'kitchen' ? 'anh' : 'son';
      const front: StaffId = cook === 'anh' ? 'son' : 'anh';
      const role = roleName(front, 'front', lang);
      return lang === 'vi'
        ? `Đổi ca: ${staffName(cook)} vào bếp, ${staffAddress(front, 'vi')} ra quầy (${role}).`
        : `Shift swap: ${staffName(cook)} takes the kitchen, ${staffAddress(front, 'en')} takes the front (${role}).`;
    }
    default:
      return null;
  }
}

/** The role a person has at a post, from roles.json: kitchen is the cook; the front is the owner for the owner, else the cashier. */
export function roleName(id: StaffId, post: PostId, lang: Lang, owner = staffContent.staff[id].owner): string {
  const role: StaffRole = post === 'kitchen' ? 'cook' : owner ? 'owner' : 'cashier';
  return rolesContent.roles[role][lang];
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
export function ticketLabel(t: SnapshotTicket, archetype: string | undefined, lang: Lang, tableId?: string | null): string {
  const who = archetype ? archetypeName(archetype, lang) : lang === 'vi' ? 'Khách' : 'Guest';
  const table = tableId ? ` · ${lang === 'vi' ? 'Bàn' : 'Table'} ${tableNumber(tableId)}` : '';
  const plus = t.drinkId ? (lang === 'vi' ? ' + nước' : ' + drink') : '';
  return `${dishName(t.dishId, lang)}${plus} · ${who}${table} · ${ticketStatus(t.status, lang)}`;
}

/** Tickets worth showing on the rail: the ones still moving through the shop, oldest first. */
export function railTickets(tickets: readonly SnapshotTicket[]): SnapshotTicket[] {
  // a drink add-on rides on its main ticket ("T015 + nước"), so it has no row of its own
  return tickets.filter((t) => t.companionOf === null && t.status !== 'closed' && t.status !== 'abandoned' && t.status !== 'balked' && t.status !== 'bussed');
}
