// Emotes (plan 4.5, spec/tasks/M6.md step 2): the patience icon above a waiting guest and the reaction after eating.
export type EmoteKind = 'note' | 'clock' | 'sweat' | 'puff' | 'heart' | 'star' | 'thumbs' | 'dot' | 'cup';

/** Pop animation length: 0 to 1.2 to 1.0 in 250 ms (plan 2.5). */
export const EMOTE_POP_MS = 250;
/** How long a reaction after eating stays above the guest. */
export const REACTION_MS = 3200;

/** Patience 1 (fresh) to 0 (gone): note, then clock, sweat drop and finally a puff. */
export function waitEmote(patience: number): EmoteKind {
  if (patience > 0.7) return 'note';
  if (patience > 0.45) return 'clock';
  if (patience > 0.22) return 'sweat';
  return 'puff';
}

/** Satisfaction 0-100 from the sim: heart, star eyes, thumbs up, or a neutral dot. */
export function reactionEmote(satisfaction: number): EmoteKind {
  if (satisfaction >= 95) return 'heart';
  if (satisfaction >= 85) return 'star';
  if (satisfaction >= 60) return 'thumbs';
  return 'dot';
}

export const EMOTE_LABEL: Record<'vi' | 'en', Record<EmoteKind, string>> = {
  vi: { note: 'vui vẻ', clock: 'đang chờ', sweat: 'bắt đầu sốt ruột', puff: 'bực mình', heart: 'rất hài lòng', star: 'mê món ăn', thumbs: 'hài lòng', dot: 'bình thường', cup: 'cùng uống' },
  en: { note: 'content', clock: 'waiting', sweat: 'getting impatient', puff: 'annoyed', heart: 'loved it', star: 'starry-eyed', thumbs: 'happy', dot: 'neutral', cup: 'sharing a drink' },
};

/** Phases in which a guest waits and shows the patience emote. */
export function showsWaitEmote(phase: string): boolean {
  return phase === 'waiting_seat' || phase === 'waiting_order' || phase === 'waiting_food';
}
