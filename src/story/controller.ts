// Story controller: the opening state machine, the compliment journal and firstVisitDone behind one object that only the
// "story" sim session may drive. Events and snapshots from a rehearsal session are ignored by construction, so a rehearsal
// can never change the story state, the journal or the first-visit flag (spec/tasks/M7.md step 6).
import { formatGameTime } from '../sim/clock.ts';
import type { DialogueContent, Lang, SimEvent, SimSnapshot } from '../sim/types.ts';
import { readFirstVisit, writeFirstVisit } from './firstVisit.ts';
import { createJournalStore, defaultStorage, type JournalEntry, type JournalStore, type StorageLike } from './journal.ts';
import { initialOpening, skippedOpening, stepOpening, type OpeningConfig, type OpeningEffect, type OpeningInput, type OpeningState } from './opening.ts';

export type SessionKind = 'story' | 'rehearsal';

export interface StoryControllerOptions {
  config: OpeningConfig;
  dialogue: DialogueContent;
  /** `skip` starts at the open shop (returning visit); `opening` plays the sequence. */
  mode: 'opening' | 'skip';
  /** Phoenix local seconds at game-second 0 of the story session (for the journal's time stamp). */
  startLocalSec: number;
  storage?: StorageLike | null;
  nowMs?: () => number;
}

export interface StoryController {
  readonly state: OpeningState;
  readonly journal: JournalStore;
  /** Wall-clock time (ms) of the first opening, when known. */
  readonly firstVisitAt: number | null;
  pressOpen(): OpeningEffect[];
  pressLid(): OpeningEffect[];
  skip(): OpeningEffect[];
  /** Feed sim events of a session; anything but the story session is ignored. */
  events(session: SessionKind, events: readonly SimEvent[]): OpeningEffect[];
  snapshot(session: SessionKind, snapshot: SimSnapshot): OpeningEffect[];
  /** Entries written to the journal by the last `events` call (for the UI to announce). */
  readonly lastJournalEntries: readonly JournalEntry[];
}

export function createStoryController(opts: StoryControllerOptions): StoryController {
  const storage = opts.storage === undefined ? defaultStorage() : opts.storage;
  const nowMs = opts.nowMs ?? (() => Date.now());
  const journal = createJournalStore(storage);
  const first = readFirstVisit(storage);
  let state: OpeningState = opts.mode === 'skip' ? skippedOpening() : initialOpening();
  let firstVisitAt = first.at;
  const guests = new Map<string, { archetype: string; dishId: string; lang: Lang }>();
  let lastEntries: JournalEntry[] = [];
  let seq = 0;

  const apply = (input: OpeningInput): OpeningEffect[] => {
    const step = stepOpening(state, input, opts.config);
    state = step.state;
    for (const e of step.effects) {
      // only a finished opening counts as the first visit; the dev/test skip leaves the device's flag alone
      if (e.type === 'complete' && !e.skipped) {
        const at = nowMs();
        writeFirstVisit(at, storage);
        firstVisitAt = firstVisitAt ?? at;
      }
    }
    return step.effects;
  };

  return {
    get state() {
      return state;
    },
    get journal() {
      return journal;
    },
    get firstVisitAt() {
      return firstVisitAt;
    },
    get lastJournalEntries() {
      return lastEntries;
    },
    pressOpen: () => apply({ type: 'press_open' }),
    pressLid: () => apply({ type: 'press_lid' }),
    skip: () => apply({ type: 'skip' }),
    events(session, events) {
      lastEntries = [];
      if (session !== 'story') return [];
      const out: OpeningEffect[] = [];
      for (const event of events) {
        if (event.type === 'guest_arrived') guests.set(event.guestId, { archetype: event.archetype, dishId: event.dishId, lang: event.language });
        if (event.type === 'compliment') {
          const line = opts.dialogue.lines.find((l) => l.id === event.lineId);
          const g = guests.get(event.guestId);
          if (line) {
            seq += 1;
            const entry: JournalEntry = {
              id: `${event.guestId}@${event.t}`,
              text: line.text,
              lang: line.lang,
              guest: g?.archetype ?? '',
              dishId: g?.dishId,
              localTime: formatGameTime(opts.startLocalSec, event.t),
              savedAt: nowMs() + seq, // strictly increasing even within one millisecond
            };
            if (journal.add(entry)) lastEntries.push(entry);
          }
        }
        out.push(...apply({ type: 'event', event }));
      }
      return out;
    },
    snapshot(session, snapshot) {
      if (session !== 'story') return [];
      return apply({ type: 'snapshot', snapshot });
    },
  };
}
