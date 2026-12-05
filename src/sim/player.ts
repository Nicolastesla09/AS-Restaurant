// Player control (v5 9.2, 9.3). Pure helpers: which role a character plays, which tasks wait for the player
// (the scope), how prompts and auto-assist timers are computed. The engine owns the state and applies the results.
import type {
  ControlTarget,
  PlayerAction,
  PlayerActionKind,
  PlayerPrompt,
  RejectReason,
  RoleId,
  StaffRole,
  StationId,
} from './types.ts';

/** What kind of work a task is, for scoping (the engine maps its tasks to these). */
export type ScopeKind = 'cook_step' | 'drink_step' | 'take_order' | 'pack_handoff' | 'run' | 'seat' | 'check' | 'bus' | 'restock';

/** Tasks that wait for the player instead of being given to the controlled person by the scheduler. */
export const ROLE_SCOPE: Record<RoleId, ReadonlySet<ScopeKind>> = {
  cook: new Set<ScopeKind>(['cook_step']),
  cashier: new Set<ScopeKind>(['take_order', 'pack_handoff', 'drink_step', 'restock']),
  owner: new Set<ScopeKind>(['seat', 'run', 'check', 'bus']),
  guest_walk: new Set<ScopeKind>(),
  guest_car: new Set<ScopeKind>(),
};

/** Roles that may send each action. */
export const ACTION_ROLES: Record<PlayerActionKind, readonly RoleId[]> = {
  cook_step: ['cook'],
  greet: ['cashier', 'owner'],
  take_order: ['cashier'],
  service_step: ['cashier', 'owner'],
  seat: ['owner'],
  check_table: ['owner'],
  bus: ['owner'],
  choose_order: ['guest_walk', 'guest_car'],
  pay: ['guest_car'],
  drive: ['guest_car'],
  say: ['guest_walk'],
  leave: ['guest_walk', 'guest_car'],
  drink_step: ['cashier'],
  check_id: ['cashier'],
  build_start: ['cook'],
  build_add: ['cook'],
  build_done: ['cook'],
  move_to: ['cook', 'cashier', 'owner', 'guest_walk'],
  couple_say: ['cook', 'cashier', 'owner'],
  help_partner: ['cook', 'cashier', 'owner'],
  restock: ['cashier'],
};

/** The prompt (action) kind that a scoped task becomes. */
export const PROMPT_KIND: Record<ScopeKind, PlayerActionKind> = {
  cook_step: 'cook_step',
  drink_step: 'drink_step',
  take_order: 'take_order',
  pack_handoff: 'service_step',
  run: 'service_step',
  seat: 'seat',
  check: 'check_table',
  bus: 'bus',
  restock: 'restock',
};

export const roleOfStaffRole = (role: StaffRole): RoleId => role;

export function roleAllows(role: RoleId, kind: PlayerActionKind): boolean {
  return ACTION_ROLES[kind].includes(role);
}

export function inScope(role: RoleId, kind: ScopeKind): boolean {
  return ROLE_SCOPE[role].has(kind);
}

export function sameTarget(a: ControlTarget, b: ControlTarget): boolean {
  return a.kind === b.kind && a.id === b.id;
}

export interface ControlStats {
  actions: number;
  rejected: number;
  mistakes: number;
  autoAssists: number;
  secByRole: Partial<Record<RoleId, number>>;
}

export interface ControlState {
  target: ControlTarget;
  /** Game-second the character last became idle (null while busy). Assist timers run only while idle. */
  idleSince: number | null;
  /** Prompt id -> game-second it first appeared. */
  offeredAt: Map<string, number>;
  stats: ControlStats;
}

export function createControl(target: ControlTarget, now: number, idle: boolean): ControlState {
  return {
    target,
    idleSince: idle ? now : null,
    offeredAt: new Map(),
    stats: { actions: 0, rejected: 0, mistakes: 0, autoAssists: 0, secByRole: {} },
  };
}

export function emptyStats(): ControlStats {
  return { actions: 0, rejected: 0, mistakes: 0, autoAssists: 0, secByRole: {} };
}

export interface PromptSource {
  kind: PlayerActionKind;
  ticketId: string | null;
  guestId: string | null;
  tableId: string | null;
  step: string | null;
  stepIndex: number;
  station: StationId | null;
  /** Earliest the prompt could exist (task became eligible); `since` is the later of this and the control start. */
  eligibleAt: number;
  urgentUntil: number | null;
  /** True when the AI may do the task for an idle player (greeting is optional, so it is not assisted). */
  assistable: boolean;
}

export function promptId(p: Pick<PromptSource, 'kind' | 'ticketId' | 'guestId' | 'tableId' | 'stepIndex'>): string {
  return `${p.kind}:${p.ticketId ?? p.guestId ?? p.tableId ?? 'none'}:${p.stepIndex}`;
}

/**
 * Prompts for the controlled character. Updates `offeredAt` (new prompts get `now`, vanished ones are forgotten)
 * and computes each assist time as `max(offeredAt, idleSince) + assistAfterSec`.
 */
export function buildPrompts(control: ControlState, sources: readonly PromptSource[], now: number, assistAfterSec: number): PlayerPrompt[] {
  const out: PlayerPrompt[] = [];
  const seen = new Set<string>();
  for (const s of sources) {
    const id = promptId(s);
    seen.add(id);
    if (!control.offeredAt.has(id)) control.offeredAt.set(id, now);
    const since = control.offeredAt.get(id)!;
    const assistAt = s.assistable && control.idleSince !== null ? Math.max(since, control.idleSince) + assistAfterSec : null;
    out.push({
      id,
      kind: s.kind,
      ticketId: s.ticketId,
      guestId: s.guestId,
      tableId: s.tableId,
      step: s.step,
      station: s.station,
      since,
      assistAt,
      urgentUntil: s.urgentUntil,
    });
  }
  for (const id of [...control.offeredAt.keys()]) if (!seen.has(id)) control.offeredAt.delete(id);
  return out;
}

/** Oldest due prompt first, ties by id. */
export function dueOrder(prompts: readonly PlayerPrompt[], now: number): PlayerPrompt[] {
  return prompts
    .filter((p) => p.assistAt !== null && now >= p.assistAt)
    .sort((a, b) => a.assistAt! - b.assistAt! || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export type Verdict<T> = { ok: true; value: T } | { ok: false; reason: RejectReason };
export const ok = <T>(value: T): Verdict<T> => ({ ok: true, value });
export const reject = (reason: RejectReason): Verdict<never> => ({ ok: false, reason });

export function actionTargetId(a: PlayerAction): string | null {
  switch (a.kind) {
    case 'cook_step':
    case 'service_step':
      return a.ticketId;
    case 'greet':
    case 'take_order':
    case 'seat':
      return a.guestId;
    case 'check_table':
    case 'bus':
      return a.tableId;
    default:
      return null;
  }
}
