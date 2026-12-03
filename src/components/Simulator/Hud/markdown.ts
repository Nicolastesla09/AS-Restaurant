// A very small Markdown reader for CREDITS.md (headings, paragraphs, bullets, one table). Output is plain data, so the
// React side renders it without dangerouslySetInnerHTML.
export type Block =
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'bullets'; items: string[] }
  | { type: 'table'; header: string[]; rows: string[][] };

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());

export function parseMarkdown(md: string): Block[] {
  const lines = md.replace(/\r/g, '').split('\n');
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      out.push({ type: 'heading', level: h[1].length, text: h[2].trim() });
      i++;
    } else if (line.trim().startsWith('|') && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] ?? '')) {
      const header = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]));
      out.push({ type: 'table', header, rows });
    } else if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && lines[i].trim()) {
        if (/^\s*[-*]\s+/.test(lines[i])) items.push(lines[i].replace(/^\s*[-*]\s+/, '').trim());
        else items[items.length - 1] += ` ${lines[i].trim()}`; // wrapped bullet line
        i++;
      }
      out.push({ type: 'bullets', items });
    } else {
      const text: string[] = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\||\s*[-*]\s)/.test(lines[i])) text.push(lines[i++].trim());
      if (text.length === 0) text.push(lines[i++].trim()); // a stray line the rules above did not take: keep it, never loop
      out.push({ type: 'paragraph', text: text.join(' ') });
    }
  }
  return out;
}
