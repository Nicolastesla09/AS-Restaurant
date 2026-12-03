// Private gift letter loader.
// The letter text must never be committed. It is read at runtime from either
//   a) a private https URL passed in the page hash: #letter=<url-encoded https URL>
//   b) a gitignored local file: src/story/giftLetter.local.json
// If neither is available the loader resolves to null.

export type GiftLetter = {
  title: string;
  greeting: string;
  paragraphs: string[];
  signOff: string;
  vouchers: string[];
};

export const LETTER_FALLBACK_TEXT = 'Thư được giao riêng cho Anh.';

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

/** Returns a GiftLetter when `value` has exactly the expected shape, otherwise null. */
export function parseGiftLetter(value: unknown): GiftLetter | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  if (
    typeof v.title !== 'string' ||
    typeof v.greeting !== 'string' ||
    typeof v.signOff !== 'string' ||
    !isStringArray(v.paragraphs) ||
    !isStringArray(v.vouchers)
  ) {
    return null;
  }
  return {
    title: v.title,
    greeting: v.greeting,
    paragraphs: [...v.paragraphs],
    signOff: v.signOff,
    vouchers: [...v.vouchers],
  };
}

/** Extracts a private https URL from a location hash such as "#letter=https%3A%2F%2F...". */
export function letterUrlFromHash(hash: string): string | null {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const raw = params.get('letter');
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export interface LoadGiftLetterOptions {
  hash?: string;
  fetchImpl?: (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>;
  loadLocal?: () => Promise<unknown | null>;
}

async function loadLocalFile(): Promise<unknown | null> {
  try {
    const modules = import.meta.glob('./giftLetter.local.json', { import: 'default' });
    const loader = modules['./giftLetter.local.json'];
    return loader ? await loader() : null;
  } catch {
    return null;
  }
}

export async function loadGiftLetter(options: LoadGiftLetterOptions = {}): Promise<GiftLetter | null> {
  const hash = options.hash ?? (typeof location !== 'undefined' ? location.hash : '');
  const url = letterUrlFromHash(hash);
  if (url) {
    try {
      const doFetch =
        options.fetchImpl ??
        ((u: string) => fetch(u, { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' }));
      const res = await doFetch(url);
      if (res.ok) {
        const letter = parseGiftLetter(await res.json());
        if (letter) return letter;
      }
    } catch {
      // fall through to the local file
    }
  }
  const local = await (options.loadLocal ?? loadLocalFile)();
  return parseGiftLetter(local);
}
