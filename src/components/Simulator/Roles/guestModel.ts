// Pure model of the guest and owner HUDs (v5 8.2): the checklist, queue position, ticket progress, lane strip, table plan.
// No React, no DOM: node-tested in tests/story/guestRoles.test.ts.
import { banhMiContent, dialogueContent, menuContent, recipesContent } from '../../../content/index.ts';
import { gameMenu } from '../../../sim/menu.ts';
import { buildRecipeBook, stepsForDish } from '../../../sim/recipes.ts';
import { realSeconds } from './roleModel.ts';
import type { Lang as SimLang, SimSnapshot, SnapshotGuest, SnapshotTable, VehicleState } from '../../../sim/types.ts';

const book = buildRecipeBook(recipesContent, banhMiContent, gameMenu(menuContent));

// ---------- walk-in guest ----------

export type WalkStep = 'enter' | 'queue' | 'order' | 'wait' | 'seat' | 'eat';
export const WALK_STEPS: readonly WalkStep[] = ['enter', 'queue', 'order', 'wait', 'seat', 'eat'];

export interface Checklist {
  current: WalkStep;
  steps: { id: WalkStep; state: 'done' | 'current' | 'todo' }[];
}

/** 1-based place in the cashier line (1 = at the counter), or null when the guest is not in the line. */
export function queuePosition(snapshot: SimSnapshot, g: Pick<SnapshotGuest, 'id'>): number | null {
  const i = snapshot.cashierQueue.indexOf(g.id);
  return i < 0 ? null : i + 1;
}

export function walkStep(snapshot: SimSnapshot, g: SnapshotGuest): WalkStep {
  switch (g.phase) {
    case 'arriving':
      return 'enter';
    case 'waiting_order':
    case 'ordering': {
      const pos = queuePosition(snapshot, g);
      return pos !== null && pos > 1 ? 'queue' : 'order';
    }
    case 'waiting_seat':
      return 'wait';
    case 'seating':
      return 'seat';
    case 'waiting_food':
      return g.channel === 'dine_in' && g.seatId !== null ? 'seat' : 'wait';
    case 'eating':
      return 'eat';
    default:
      return 'eat';
  }
}

export function walkChecklist(snapshot: SimSnapshot, g: SnapshotGuest): Checklist {
  const current = walkStep(snapshot, g);
  const at = WALK_STEPS.indexOf(current);
  return { current, steps: WALK_STEPS.map((id, i) => ({ id, state: i < at ? 'done' : i === at ? 'current' : 'todo' })) };
}

export type Progress = { kind: 'cooking'; i: number; n: number } | { kind: 'ready' } | { kind: 'waiting_cashier' } | { kind: 'waiting_seat' } | null;

/** Where the guest's order is: not taken yet, cooking (step i of n from recipes.json) or ready. */
export function ticketProgress(snapshot: SimSnapshot, g: SnapshotGuest): Progress {
  if (!g.dishChosen) return null;
  if (g.phase === 'waiting_seat') return { kind: 'waiting_seat' };
  const ticket = g.ticketId ? snapshot.tickets.find((t) => t.id === g.ticketId) : undefined;
  if (!ticket) return g.phase === 'waiting_order' || g.phase === 'ordering' ? { kind: 'waiting_cashier' } : null;
  if (ticket.status === 'ready' || ticket.status === 'handed_off' || ticket.status === 'eating') return { kind: 'ready' };
  const plan = stepsForDish(book, ticket.dishId, g.channel);
  const index = ticket.step ? plan.findIndex((p) => p.step.name === ticket.step) : -1;
  return { kind: 'cooking', i: Math.max(1, index + 1), n: plan.length };
}

/** One compliment line per language for the Khen món choice, from dialogue.json (`trigger: compliment`). */
export function complimentChoices(): { lang: SimLang; id: string; text: string }[] {
  const lines = dialogueContent.lines.filter((l) => l.trigger === 'compliment');
  return (['vi', 'en', 'mix'] as const).flatMap((lang) => {
    const l = lines.find((x) => x.lang === lang);
    return l ? [{ lang, id: l.id, text: l.text }] : [];
  });
}

// ---------- car guest ----------

export type CarStep = 'in' | 'speaker' | 'window' | 'out';
export const CAR_STEPS: readonly CarStep[] = ['in', 'speaker', 'window', 'out'];

export function carStep(state: VehicleState | null): CarStep {
  switch (state) {
    case 'order_point':
    case 'creep':
      return 'speaker';
    case 'window':
      return 'window';
    case 'exit':
      return 'out';
    default:
      return 'in';
  }
}

/** 1-based place counted from the window, or null before the car entered the lane. */
export function lanePosition(snapshot: SimSnapshot, g: Pick<SnapshotGuest, 'vehicleId'>): number | null {
  if (!g.vehicleId) return null;
  const i = snapshot.lane.indexOf(g.vehicleId);
  return i < 0 ? null : i + 1;
}

/** True when the lane has no room for the car standing at its entry. */
export const laneIsFull = (snapshot: SimSnapshot): boolean => snapshot.laneFull;

// ---------- table plan (owner) ----------

export type TableState = 'free' | 'taken' | 'dirty' | 'checked';
export interface PlanTable {
  id: string;
  n: number;
  area: 'indoor' | 'patio';
  seats: number;
  state: TableState;
  /** Position inside its group box, 0..1 (from the SPOT_table_* markers, scaled). */
  fx: number;
  fy: number;
}

export function tableState(t: Pick<SnapshotTable, 'dirty' | 'guestId' | 'checked'>): TableState {
  return t.dirty ? 'dirty' : t.guestId !== null ? (t.checked ? 'checked' : 'taken') : 'free';
}

/**
 * Tables with positions scaled into 0..1 per group (indoor and patio each fill their own box).
 * `plan` is the marker positions in metres from the scene (spots.json); null gives an even grid.
 */
export function planTables(tables: readonly SnapshotTable[], plan: ReadonlyArray<{ id: string; x: number; z: number }> | null): PlanTable[] {
  const pos = new Map((plan ?? []).map((p) => [p.id, p]));
  const out: PlanTable[] = tables.map((t, i) => ({ id: t.id, n: Number(t.id.replace(/\D/g, '')) || i + 1, area: t.area, seats: t.seats.length, state: tableState(t), fx: 0, fy: 0 }));
  for (const area of ['indoor', 'patio'] as const) {
    const group = out.filter((t) => t.area === area);
    const pts = group.map((t, i) => pos.get(t.id) ?? { id: t.id, x: i % 4, z: Math.floor(i / 4) });
    const xs = pts.map((p) => p.x);
    const zs = pts.map((p) => p.z);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    group.forEach((t, i) => {
      t.fx = x1 > x0 ? (pts[i].x - x0) / (x1 - x0) : 0.5;
      t.fy = z1 > z0 ? (pts[i].z - z0) / (z1 - z0) : 0.5;
    });
  }
  return out;
}

/** The assist countdown of the prompt of this kind, in real seconds, or null. */
export function assistLeft(snapshot: SimSnapshot, kind: string, speed: number): number | null {
  const p = snapshot.player?.prompts.find((x) => x.kind === kind);
  return p && p.assistAt !== null ? realSeconds(Math.max(0, p.assistAt - snapshot.now), speed) : null;
}

