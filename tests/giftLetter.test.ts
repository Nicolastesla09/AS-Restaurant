import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { letterUrlFromHash, loadGiftLetter, parseGiftLetter } from '../src/story/giftLetter.ts';

// Neutral placeholder data only. Never put real letter text in tests.
const sample = {
  title: 'Thư mẫu',
  greeting: 'Thư mẫu,',
  paragraphs: ['Thư mẫu đoạn 1'],
  signOff: 'Thư mẫu kết',
  vouchers: ['Thư mẫu phiếu'],
};

test('parseGiftLetter accepts the exact shape and rejects others', () => {
  assert.deepEqual(parseGiftLetter(sample), sample);
  assert.equal(parseGiftLetter({ ...sample, paragraphs: 'x' }), null);
  assert.equal(parseGiftLetter({ ...sample, vouchers: [1] }), null);
  assert.equal(parseGiftLetter(null), null);
  assert.equal(parseGiftLetter('text'), null);
});

test('the committed example file has a valid shape', () => {
  const example = JSON.parse(readFileSync(new URL('../src/story/giftLetter.example.json', import.meta.url), 'utf8'));
  assert.ok(parseGiftLetter(example));
});

test('letterUrlFromHash only accepts https URLs in the letter parameter', () => {
  assert.equal(
    letterUrlFromHash('#letter=' + encodeURIComponent('https://example.com/l.json')),
    'https://example.com/l.json'
  );
  assert.equal(letterUrlFromHash('#letter=' + encodeURIComponent('http://example.com/l.json')), null);
  assert.equal(letterUrlFromHash('#letter=not-a-url'), null);
  assert.equal(letterUrlFromHash(''), null);
});

test('loadGiftLetter prefers the private URL, falls back to the local file, else null', async () => {
  const hash = '#letter=' + encodeURIComponent('https://example.com/l.json');
  const fromUrl = await loadGiftLetter({
    hash,
    fetchImpl: async () => ({ ok: true, json: async () => sample }),
    loadLocal: async () => null,
  });
  assert.deepEqual(fromUrl, sample);

  const localOnly = { ...sample, title: 'Thư mẫu local' };
  const fromLocal = await loadGiftLetter({
    hash,
    fetchImpl: async () => {
      throw new Error('network');
    },
    loadLocal: async () => localOnly,
  });
  assert.equal(fromLocal?.title, 'Thư mẫu local');

  assert.equal(await loadGiftLetter({ hash: '', loadLocal: async () => null }), null);
  // Default local loader must not throw when the file or import.meta.glob is unavailable.
  assert.equal(await loadGiftLetter({ hash: '' }), null);
});

test('private letter paths are gitignored', () => {
  const ignore = readFileSync(new URL('../.gitignore', import.meta.url), 'utf8');
  assert.ok(ignore.includes('src/story/giftLetter.local.json'));
  assert.ok(ignore.includes('src/story/private/'));
});
