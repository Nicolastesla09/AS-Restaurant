import React, { useEffect, useMemo, useRef } from 'react';
import { X } from 'lucide-react';
import creditsMd from '../../../../CREDITS.md?raw';
import { parseMarkdown, type Block } from './markdown.ts';
import type { HudText } from './text.ts';

interface CreditsPanelProps {
  open: boolean;
  t: HudText;
  onClose: () => void;
}

const Inline: React.FC<{ text: string }> = ({ text }) => {
  // the credits use plain text, `code` spans and bare URLs
  const parts = text.split(/(`[^`]+`|https?:\/\/[^\s)]+)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('`') ? (
          <code key={i} className="text-[0.85em] bg-[#5E463E]/10 rounded px-1">
            {p.slice(1, -1)}
          </code>
        ) : /^https?:/.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noreferrer noopener" className="underline text-[#9A2D12] break-all">
            {p}
          </a>
        ) : (
          <React.Fragment key={i}>{p}</React.Fragment>
        )
      )}
    </>
  );
};

const View: React.FC<{ block: Block }> = ({ block }) => {
  switch (block.type) {
    case 'heading':
      return block.level <= 1 ? null : <h4 className="mt-3 text-sm font-bold">{block.text}</h4>;
    case 'paragraph':
      return (
        <p className="mt-1 text-xs text-[#3F2F2A]">
          <Inline text={block.text} />
        </p>
      );
    case 'bullets':
      return (
        <ul className="mt-1 list-disc pl-5 text-xs text-[#3F2F2A] space-y-1">
          {block.items.map((it, i) => (
            <li key={i}>
              <Inline text={it} />
            </li>
          ))}
        </ul>
      );
    case 'table':
      return (
        <div className="mt-1 overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="text-left">
                {block.header.map((h) => (
                  <th key={h} scope="col" className="py-1 pr-2 font-bold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((r, i) => (
                <tr key={i} className="border-t border-[#5E463E]/15 align-top">
                  {r.map((c, j) => (
                    <td key={j} className="py-1 pr-2">
                      <Inline text={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
};

/** Credits (spec/tasks/M8.md step 5): renders CREDITS.md, so the file stays the single source of truth. */
export const CreditsPanel: React.FC<CreditsPanelProps> = ({ open, t, onClose }) => {
  const blocks = useMemo(() => parseMarkdown(creditsMd), []);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <section role="region" aria-labelledby="credits-title" data-testid="credits-panel" className="mx-4 mt-3 rounded-2xl border-2 border-[#2B2440]/25 paper-surface p-4 text-[#241916]">
      <div className="flex items-start justify-between gap-2">
        <h3 id="credits-title" className="font-display text-lg font-bold">
          {t.creditsTitle}
        </h3>
        <button ref={closeRef} type="button" onClick={onClose} aria-label={t.creditsClose} className="min-h-[44px] min-w-[44px] rounded-xl border border-[#5E463E]/20 bg-white inline-flex items-center justify-center">
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <p className="mt-1 text-xs font-semibold" data-testid="credits-note">
        {t.creditsNote}
      </p>
      <div className="max-h-72 overflow-auto" tabIndex={0} role="group" aria-label={t.creditsTitle}>
        {blocks.map((b, i) => (
          <View key={i} block={b} />
        ))}
      </div>
    </section>
  );
};
