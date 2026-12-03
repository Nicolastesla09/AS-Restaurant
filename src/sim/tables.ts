// Tables and seating (v5 7.3). Pure functions over table records; the engine owns the records.
import type { TableArea, TableSpec } from './types.ts';

export interface SeatRec {
  id: string;
  tableIndex: number;
  guestId: string | null;
}

export interface TableRec {
  id: string;
  area: TableArea;
  seats: SeatRec[];
  /** Guests have left and the table has not been cleared yet. */
  dirty: boolean;
  bussingBy: boolean;
  dirtySince: number;
  /** The party that sits here, reserved from the moment a seat task starts. */
  guestId: string | null;
  /** Game-second the food reached the table (null until served). */
  servedAt: number | null;
  /** A table check already happened for this party. */
  checked: boolean;
}

export type SeatVerdict = 'ok' | 'dirty' | 'occupied' | 'too_small';

/** Old numeric lists (seats per table) become patio tables, so rehearsal forms and old fixtures keep working. */
export function normalizeTables(raw: ReadonlyArray<number | TableSpec>): TableSpec[] {
  return raw.map((t) => (typeof t === 'number' ? { seats: t, area: 'patio' as const } : { seats: t.seats, area: t.area }));
}

export function createTables(specs: readonly TableSpec[]): TableRec[] {
  return specs.map((spec, ti) => ({
    id: `T${ti + 1}`,
    area: spec.area,
    seats: Array.from({ length: spec.seats }, (_, si) => ({ id: `SEAT_T${ti + 1}_${si + 1}`, tableIndex: ti, guestId: null })),
    dirty: false,
    bussingBy: false,
    dirtySince: 0,
    guestId: null,
    servedAt: null,
    checked: false,
  }));
}

export function canSeat(table: TableRec, partySize: number): SeatVerdict {
  if (table.dirty) return 'dirty';
  if (table.guestId !== null || table.seats.some((s) => s.guestId !== null)) return 'occupied';
  if (table.seats.length < partySize) return 'too_small';
  return 'ok';
}

const tableNumber = (t: TableRec) => Number(t.id.slice(1));

/** AI seating choice: the smallest table that fits the party, preferred area first, then the other area, then the lowest table number. */
export function chooseTable(tables: readonly TableRec[], partySize: number, prefers: TableArea): TableRec | null {
  const fits = tables.filter((t) => canSeat(t, partySize) === 'ok');
  const best = (list: TableRec[]) => [...list].sort((a, b) => a.seats.length - b.seats.length || tableNumber(a) - tableNumber(b))[0] ?? null;
  return best(fits.filter((t) => t.area === prefers)) ?? best(fits.filter((t) => t.area !== prefers));
}
