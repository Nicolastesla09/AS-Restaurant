// DOM overlay for bubbles, emotes and tap hints (plan 4.5; .agents/rules/diorama-render.md). Positions come from projected
// world points of the actors every frame. The overlay is aria-hidden: every bubble is mirrored in the activity log
// by the host (onBubble), so nothing here is audio- or sight-only.
import { BubbleQueue, BUBBLE_FADE_MS, type BubbleSpec } from './bubbles.ts';
import { EMOTE_LABEL, EMOTE_POP_MS, type EmoteKind } from './emotes.ts';
import { dishIconSvg, EMOTE_SVG } from './icons.ts';

export interface WorldPoint {
  x: number;
  y: number;
  z: number;
}
export interface ScreenPoint {
  x: number;
  y: number;
}

export interface FeedbackLayerOptions {
  container: HTMLElement;
  /** World point just above the actor's head, or null when the actor is not in the scene. */
  anchorOf(id: string): WorldPoint | null;
  /** CSS pixels inside the container, or null when the point is behind the camera. */
  project(p: WorldPoint): ScreenPoint | null;
  reduced(): boolean;
  lang(): 'vi' | 'en';
}

export interface NameTag {
  /** Actor id the label follows. */
  id: string;
  /** "Name · Role". */
  label: string;
  /** Small key icon before the name. */
  owner?: boolean;
  /** Chip text after the label while a swap is coming (null or absent: none). */
  chip?: string | null;
}

export interface TapHint {
  id: string;
  world: WorldPoint;
  label: string;
}

export interface FeedbackLayer {
  bubble(spec: BubbleSpec, nowMs: number): void;
  /** Patience icon above a waiting guest (null removes it). Re-setting the same kind does not replay the pop. */
  setWaitEmote(guestId: string, kind: EmoteKind | null): void;
  /** Reaction after eating: stays for `ms`, then disappears. */
  reaction(guestId: string, kind: EmoteKind, ms: number, nowMs: number): void;
  /** Pulsing rings that show what can be tapped. Replaces the previous set. */
  setHints(hints: readonly TapHint[]): void;
  /** Sign-like chip anchored to a world point, e.g. the BRB sign. Null removes it. */
  setSign(text: string | null, world: WorldPoint | null): void;
  /** Name labels above actors (the staff). An empty list removes them. */
  setLabels(tags: readonly NameTag[]): void;
  update(nowMs: number): void;
  /** Removes every bubble, emote, hint and sign (session switch). */
  clear(): void;
  readonly visibleBubbleCount: number;
  dispose(): void;
}

const el = (tag: string, cls: string, html = ''): HTMLElement => {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};

/** Owner mark (placeholder until Son decides): a small key. */
const KEY_SVG =
  '<svg class="mp-nametag-key" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7" cy="12" r="3.5"/><path d="M10.5 12H21M17.5 12v3.5M21 12v2.5"/></svg>';

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function createFeedbackLayer(opts: FeedbackLayerOptions): FeedbackLayer {
  const root = el('div', 'mp-overlay');
  root.setAttribute('aria-hidden', 'true');
  opts.container.appendChild(root);
  const queue = new BubbleQueue();
  const bubbleEls = new Map<string, HTMLElement>();
  const waitEls = new Map<string, { node: HTMLElement; kind: EmoteKind }>();
  const reactionEls = new Map<string, { node: HTMLElement; kind: EmoteKind; until: number }>();
  const hintEls = new Map<string, { node: HTMLElement; hint: TapHint }>();
  const tagEls = new Map<string, HTMLElement>();
  let signEl: HTMLElement | null = null;
  let signWorld: WorldPoint | null = null;

  const makeEmote = (kind: EmoteKind, guestId: string): HTMLElement => {
    const n = el('div', `mp-emote${opts.reduced() ? '' : ' mp-pop'}`, EMOTE_SVG[kind]);
    n.dataset.emote = kind;
    n.dataset.guest = guestId;
    n.title = EMOTE_LABEL[opts.lang()][kind];
    root.appendChild(n);
    return n;
  };

  const place = (node: HTMLElement, p: ScreenPoint | null, dx = 0, dy = 0) => {
    if (!p) {
      node.style.display = 'none';
      return;
    }
    node.style.display = '';
    node.style.transform = `translate(${Math.round(p.x + dx)}px, ${Math.round(p.y + dy)}px)`;
  };

  return {
    bubble(spec, nowMs) {
      const faded = queue.add(spec, nowMs);
      const node = el('div', `mp-bubble${opts.reduced() ? '' : ' mp-pop'}`);
      node.dataset.kind = spec.kind;
      node.dataset.anchor = spec.anchor;
      node.dataset.lang = spec.lang;
      if (spec.aimAt) node.dataset.aim = spec.aimAt;
      const icon = spec.dishId ? `<span class="mp-bubble-icon">${dishIconSvg(spec.dishId)}</span>` : '';
      node.innerHTML = `${icon}<span class="mp-bubble-text">${escapeHtml(spec.text)}</span><i class="mp-bubble-tail"></i>`;
      root.appendChild(node);
      bubbleEls.set(spec.id, node);
      for (const id of faded) bubbleEls.get(id)?.classList.add('mp-fade');
    },
    setWaitEmote(guestId, kind) {
      const cur = waitEls.get(guestId);
      if (!kind) {
        if (cur) {
          cur.node.remove();
          waitEls.delete(guestId);
        }
        return;
      }
      if (cur && cur.kind === kind) return;
      cur?.node.remove();
      waitEls.set(guestId, { node: makeEmote(kind, guestId), kind });
    },
    reaction(guestId, kind, ms, nowMs) {
      reactionEls.get(guestId)?.node.remove();
      waitEls.get(guestId)?.node.remove();
      waitEls.delete(guestId);
      reactionEls.set(guestId, { node: makeEmote(kind, guestId), kind, until: nowMs + ms });
    },
    setHints(hints) {
      const keep = new Set(hints.map((h) => h.id));
      for (const [id, h] of hintEls) {
        if (!keep.has(id)) {
          h.node.remove();
          hintEls.delete(id);
        }
      }
      for (const h of hints) {
        const cur = hintEls.get(h.id);
        if (cur) {
          cur.hint = h;
          continue;
        }
        const node = el('div', `mp-hint${opts.reduced() ? '' : ' mp-hint-pulse'}`, '<i></i>');
        root.appendChild(node);
        hintEls.set(h.id, { node, hint: h });
      }
    },
    setLabels(tags) {
      const keep = new Set(tags.map((t) => t.id));
      for (const [id, n] of tagEls) {
        if (!keep.has(id)) {
          n.remove();
          tagEls.delete(id);
        }
      }
      for (const t of tags) {
        let n = tagEls.get(t.id);
        if (!n) {
          n = el('div', 'mp-nametag');
          n.dataset.actor = t.id;
          root.appendChild(n);
          tagEls.set(t.id, n);
        }
        const sig = `${t.owner ? 1 : 0}|${t.label}|${t.chip ?? ''}`;
        if (n.dataset.sig === sig) continue;
        n.dataset.sig = sig;
        n.dataset.owner = t.owner ? 'true' : 'false';
        n.dataset.soon = t.chip ? 'true' : 'false';
        n.innerHTML = `${t.owner ? KEY_SVG : ''}<span class="mp-nametag-text">${escapeHtml(t.label)}</span>${t.chip ? `<span class="mp-nametag-chip">${escapeHtml(t.chip)}</span>` : ''}`;
      }
    },
    setSign(text, world) {
      if (!text || !world) {
        signEl?.remove();
        signEl = null;
        signWorld = null;
        return;
      }
      if (!signEl) {
        signEl = el('div', 'mp-sign');
        root.appendChild(signEl);
      }
      signEl.textContent = text;
      signWorld = world;
    },
    update(nowMs) {
      const { fading, removed } = queue.tick(nowMs);
      for (const id of fading) bubbleEls.get(id)?.classList.add('mp-fade');
      for (const id of removed) {
        bubbleEls.get(id)?.remove();
        bubbleEls.delete(id);
      }
      // bubbles: above the head; a bubble that would overlap an earlier one is pushed up (and sideways when the stack gets tall)
      const placed: Array<{ x: number; cy: number; w: number; h: number }> = [];
      const width = root.clientWidth || Number.POSITIVE_INFINITY;
      for (const b of queue.all) {
        const node = bubbleEls.get(b.spec.id);
        if (!node) continue;
        const a = opts.anchorOf(b.spec.anchor);
        const p = a ? opts.project(a) : null;
        if (!p) {
          place(node, null);
          continue;
        }
        const bw = node.offsetWidth || 160;
        const bh = node.offsetHeight || 30;
        const half = bw / 2 + 4;
        const x = width > half * 2 ? Math.min(width - half, Math.max(half, p.x)) : p.x;
        let y = p.y - 34;
        for (let pass = 0; pass < 6; pass++) {
          const cy = y - bh / 2;
          const hit = placed.find((q) => Math.abs(q.x - x) < (q.w + bw) / 2 + 4 && Math.abs(q.cy - cy) < (q.h + bh) / 2 + 2);
          if (!hit) break;
          y = hit.cy - hit.h / 2 - 4; // stack just above the top of the bubble it would cover
        }
        y = Math.max(y, bh + 4);
        placed.push({ x, cy: y - bh / 2, w: bw, h: bh });
        place(node, { x, y }, 0, 0);
        if (b.spec.aimAt) {
          const t = opts.anchorOf(b.spec.aimAt);
          const tp = t ? opts.project(t) : null;
          node.dataset.tail = tp ? (tp.x < p.x - 20 ? 'left' : tp.x > p.x + 20 ? 'right' : 'center') : 'center';
        }
      }
      const tagBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];
      for (const [id, n] of tagEls) {
        const a = opts.anchorOf(id);
        const p = a ? opts.project(a) : null;
        // keep the whole label on screen (the label is centred on its anchor, so clamp by half its width)
        const bw = n.offsetWidth || 0;
        const bh = n.offsetHeight || 18;
        const half = bw / 2 + 2;
        const w = root.clientWidth;
        const x = p && w > half * 2 ? Math.min(w - half, Math.max(half, p.x)) : (p?.x ?? 0);
        let y = (p?.y ?? 0) - 2;
        // two labels that would cover each other (the staff meeting to swap) stack instead
        for (let pass = 0; p && pass < 3; pass++) {
          const hit = tagBoxes.find((q) => Math.abs(q.x - x) < (q.w + bw) / 2 && Math.abs(q.y - y) < (q.h + bh) / 2);
          if (!hit) break;
          y = hit.y - hit.h - 2;
        }
        if (p) tagBoxes.push({ x, y, w: bw, h: bh });
        place(n, p ? { x, y } : null);
      }
      for (const [id, w] of waitEls) {
        const a = opts.anchorOf(id);
        place(w.node, a ? opts.project(a) : null, 0, -6);
      }
      for (const [id, r] of reactionEls) {
        if (nowMs >= r.until) {
          r.node.remove();
          reactionEls.delete(id);
          continue;
        }
        const a = opts.anchorOf(id);
        place(r.node, a ? opts.project(a) : null, 0, -6);
      }
      for (const { node, hint } of hintEls.values()) place(node, opts.project(hint.world));
      if (signEl && signWorld) place(signEl, opts.project(signWorld), 0, -10);
    },
    clear() {
      for (const n of bubbleEls.values()) n.remove();
      bubbleEls.clear();
      for (const w of waitEls.values()) w.node.remove();
      waitEls.clear();
      for (const r of reactionEls.values()) r.node.remove();
      reactionEls.clear();
      for (const h of hintEls.values()) h.node.remove();
      hintEls.clear();
      queue.clear();
      signEl?.remove();
      signEl = null;
      signWorld = null;
    },
    get visibleBubbleCount() {
      return queue.visible.length;
    },
    dispose() {
      tagEls.clear();
      root.remove();
      bubbleEls.clear();
      waitEls.clear();
      reactionEls.clear();
      hintEls.clear();
      queue.clear();
    },
  };
}

export { BUBBLE_FADE_MS, EMOTE_POP_MS };
