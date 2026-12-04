// What a guest says about their bánh mì (v6 3.3). Pure: no DOM, no randomness, content passed in. The phrases live in banhmi.json.
import { nonDefaultParts, phraseKey } from '../../sim/banhmi.ts';
import type { BanhMiContent, BanhMiPart, BanhMiSpec, Lang } from '../../sim/types.ts';

/** Joins phrases: Vietnamese and mixed with ", ", English with ", " and " and " before the last. */
export function joinPhrases(items: readonly string[], lang: Lang): string {
  if (items.length <= 1) return items.join('');
  if (lang !== 'en') return items.join(', ');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** What one part of `spec` is called out loud, in the guest's language; falls back to the part's own label for values nobody names (chili 1, soy yes). */
export function partPhrase(part: BanhMiPart, spec: BanhMiSpec, lang: Lang, content: BanhMiContent): string {
  const key = phraseKey(part, spec);
  const said = key ? content.phrases[key] : undefined;
  if (said) return said[lang];
  const def = content.parts.find((p) => p.id === part);
  const pick = (label: string | string[] | undefined): string => (Array.isArray(label) ? (label[Number(spec[part])] ?? '') : (label ?? ''));
  const text = (lang === 'en' ? pick(def?.en) : pick(def?.vi)).toLowerCase();
  if (part === 'chili') return text;
  return lang === 'en' ? `with ${text}` : `có ${text}`;
}

/** The parts the guest names: everything that differs from the dish, the large loaf and the egg included, in canonical order. */
export function spokenParts(spec: BanhMiSpec, content: BanhMiContent): BanhMiPart[] {
  return nonDefaultParts(spec, content);
}

/** "ổ lớn, không pate, nhiều ớt" for the `{prefs}` placeholder, or null when nothing differs from the dish. */
export function prefsText(spec: BanhMiSpec | null, lang: Lang, content: BanhMiContent): string | null {
  if (!spec) return null;
  const parts = spokenParts(spec, content);
  if (parts.length === 0) return null;
  return joinPhrases(parts.map((p) => partPhrase(p, spec, lang, content)), lang);
}

/** The dialogue trigger of an order bubble: the prefs variants only when there is something to say. */
export function orderTrigger(channel: 'drive_thru' | 'walk_up' | 'dine_in', hasPrefs: boolean): string {
  if (hasPrefs) return channel === 'drive_thru' ? 'order_speaker_prefs' : 'order_counter_prefs';
  return channel === 'drive_thru' ? 'order_speaker' : 'order_counter';
}

/** `{dish}`, `{prefs}`, `{drink}`, `{fix}` and `{miss}` filled in; a missing value leaves nothing behind (no stray "{...}"). */
export function fillOrderLine(text: string, values: { dish?: string; prefs?: string | null; drink?: string | null; fix?: string | null; miss?: string | null }): string {
  return text
    .replace(/\{dish\}/g, values.dish ?? '')
    .replace(/\{prefs\}/g, values.prefs ?? '')
    .replace(/\{drink\}/g, values.drink ?? '')
    .replace(/\{fix\}/g, values.fix ?? '')
    .replace(/\{miss\}/g, values.miss ?? '')
    .replace(/\s+,/g, ',')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** The phrase of the first mismatch between what the guest asked and what was built (`{miss}`), or null when it was perfect. */
export function missPhrase(want: BanhMiSpec, mismatches: readonly BanhMiPart[], lang: Lang, content: BanhMiContent): string | null {
  const first = mismatches[0];
  if (!first) return null;
  if (first === 'filling') return content.fillings[want.filling][lang === 'en' ? 'en' : 'vi'].toLowerCase();
  return partPhrase(first, want, lang, content);
}
