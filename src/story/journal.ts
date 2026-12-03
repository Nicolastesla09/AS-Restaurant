// "Lời khen" journal (plan 4.5, spec/tasks/M6.md step 3): compliments Anh has received, kept per device in localStorage.
// It is a keepsake, not live data: every storage call is wrapped in try/catch and the journal works without storage.
import type { Lang } from '../sim/types.ts';

export const JOURNAL_KEY = 'as-restaurant:loi-khen:v1';
export const MAX_JOURNAL_ENTRIES = 200;

export interface JournalEntry {
  id: string;
  /** The compliment line as the guest said it (own language). */
  text: string;
  lang: Lang;
  /** Guest archetype id, for the label. */
  guest: string;
  dishId?: string;
  /** Phoenix local time in the shop, HH:MM. */
  localTime: string;
  /** Wall-clock time the entry was written (ms since epoch), for ordering across visits. */
  savedAt: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const LANGS: readonly string[] = ['vi', 'en', 'mix'];

export function isJournalEntry(v: unknown): v is JournalEntry {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.text === 'string' &&
    typeof o.lang === 'string' &&
    LANGS.includes(o.lang) &&
    typeof o.guest === 'string' &&
    typeof o.localTime === 'string' &&
    typeof o.savedAt === 'number' &&
    (o.dishId === undefined || typeof o.dishId === 'string')
  );
}

/** Parses stored JSON; anything malformed yields an empty journal instead of an error. */
export function parseJournal(raw: string | null): JournalEntry[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter(isJournalEntry).slice(-MAX_JOURNAL_ENTRIES) : [];
  } catch {
    return [];
  }
}

/** Adds an entry (oldest dropped beyond MAX_JOURNAL_ENTRIES); an id already present is not added twice. */
export function appendEntry(list: readonly JournalEntry[], entry: JournalEntry): JournalEntry[] {
  if (list.some((e) => e.id === entry.id)) return [...list];
  return [...list, entry].slice(-MAX_JOURNAL_ENTRIES);
}

export interface JournalStore {
  readonly entries: readonly JournalEntry[];
  add(entry: JournalEntry): boolean;
  clear(): void;
  /** False when the storage was unavailable on the last write (the in-memory journal still works this session). */
  readonly persisted: boolean;
}

export function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function createJournalStore(storage: StorageLike | null = defaultStorage()): JournalStore {
  let entries: JournalEntry[] = [];
  let persisted = true;
  try {
    entries = parseJournal(storage?.getItem(JOURNAL_KEY) ?? null);
  } catch {
    persisted = false;
  }
  const write = () => {
    try {
      storage?.setItem(JOURNAL_KEY, JSON.stringify(entries));
      persisted = storage !== null;
    } catch {
      persisted = false;
    }
  };
  return {
    get entries() {
      return entries;
    },
    get persisted() {
      return persisted;
    },
    add(entry) {
      const next = appendEntry(entries, entry);
      if (next.length === entries.length && next.every((e, i) => e === entries[i])) return false;
      entries = next;
      write();
      return true;
    },
    clear() {
      entries = [];
      try {
        storage?.removeItem(JOURNAL_KEY);
      } catch {
        persisted = false;
      }
    },
  };
}
