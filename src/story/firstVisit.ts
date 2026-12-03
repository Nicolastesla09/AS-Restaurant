// firstVisitDone, per device (spec/tasks/M6.md step 4). Stored in localStorage with try/catch; without storage the
// opening simply plays again on the next visit.
import { defaultStorage, type StorageLike } from './journal.ts';

export const FIRST_VISIT_KEY = 'as-restaurant:first-visit-done:v1';

export interface FirstVisitRecord {
  done: boolean;
  /** Wall-clock time of the first opening (ms since epoch). */
  at: number | null;
}

export function readFirstVisit(storage: StorageLike | null = defaultStorage()): FirstVisitRecord {
  try {
    const raw = storage?.getItem(FIRST_VISIT_KEY);
    if (!raw) return { done: false, at: null };
    const v: unknown = JSON.parse(raw);
    if (typeof v === 'object' && v !== null && (v as { done?: unknown }).done === true) {
      const at = (v as { at?: unknown }).at;
      return { done: true, at: typeof at === 'number' ? at : null };
    }
  } catch {
    // fall through
  }
  return { done: false, at: null };
}

export function writeFirstVisit(atMs: number, storage: StorageLike | null = defaultStorage()): boolean {
  try {
    if (!storage) return false;
    storage.setItem(FIRST_VISIT_KEY, JSON.stringify({ done: true, at: atMs }));
    return true;
  } catch {
    return false;
  }
}
