// DOM overlay for bubbles, emotes and tap hints (plan 4.5; .agents/rules/diorama-render.md). Positions come from projected
// world points of the actors every frame. The overlay is aria-hidden: every bubble is mirrored in the activity log
// by the host (onBubble), so nothing here is audio- or sight-only.
import { BubbleQueue, BUBBLE_FADE_MS, type BubbleSpec } from './bubbles.ts';
import { EMOTE_LABEL, EMOTE_POP_MS, type EmoteKind } from './emotes.ts';
import { dishIconSvg, EMOTE_SVG } from './icons.ts';
import { placeLabels, type LabelBox } from '../labels.ts';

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
  /** Placement priority (higher keeps its place); absent means 80. */
  priority?: number;
  /** The character the player plays: always shown in full. */
  played?: boolean;
  /** Guests get a lighter look than staff. */
  guest?: boolean;
}

export interface TapHint {
  id: string;
  world: WorldPoint;
  label: string;
}

/** A progress ring over a station (the cook's burners while a player cooks). */
export interface RingBadge {
  id: string;
  world: WorldPoint;
  state: 'free' | 'cooking' | 'ready';
  /** 0..1 left of the grace (ready) or null for an unknown amount (cooking spins; still in reduced motion). */
  pct: number | null;
  text: string;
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
  /** Name labels above actors (the staff). An empty list removes them. Without `dots`, labels over the cap are not drawn at all. */
  setLabels(tags: readonly NameTag[], cap?: number, dots?: boolean): void;
  /** Most bubbles visible at once (4 by default; phone mode 3, Battery saver 2). */
  setBubbleCap(n: number): void;
  /** Progress rings over stations. An empty list removes them. */
  setRings(rings: readonly RingBadge[]): void;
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
  // phone mode: a bubble shows one line; a tap on it expands the full text for 4 s (CSS keys on [data-phone])
  root.addEventListener('click', (e) => {
    const b = (e.target as Element | null)?.closest?.('.mp-bubble');
    if (!b) return;
    b.classList.add('mp-expanded');
    setTimeout(() => b.classList.remove('mp-expanded'), 4000);
  });
  const queue = new BubbleQueue();
  const bubbleEls = new Map<string, HTMLElement>();
  const waitEls = new Map<string, { node: HTMLElement; kind: EmoteKind }>();
  const reactionEls = new Map<string, { node: HTMLElement; kind: EmoteKind; until: number }>();
  const hintEls = new Map<string, { node: HTMLElement; hint: TapHint }>();
  const tagInfo = new Map<string, { priority: number; forced: boolean }>();
  let labelCap = 99;
  let labelDots = true;
  const tagEls = new Map<string, HTMLElement>();
  const ringEls = new Map<string, { node: HTMLElement; ring: RingBadge }>();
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

  // ---- cheap DOM updates: no layout reads per frame. Sizes are measured once per node (and again when its text changes or
  // the fonts arrive), the container size comes from a ResizeObserver, and a style is only written when it changed.
  let rootW = opts.container.clientWidth || 0;
  let rootH = opts.container.clientHeight || 0;
  const sizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver((entries) => {
          const r = entries[entries.length - 1]?.contentRect;
          if (r) {
            rootW = r.width;
            rootH = r.height;
          }
        })
      : null;
  sizeObserver?.observe(root);
  let sizes = new WeakMap<HTMLElement, { w: number; h: number }>();
  void (typeof document !== 'undefined' && document.fonts?.ready?.then(() => {
    sizes = new WeakMap();
  }));
  /** Layout size of a node, measured the first time it is asked for (never while it is display:none). */
  const sizeOf = (node: HTMLElement, fallbackW: number, fallbackH: number): { w: number; h: number } => {
    const known = sizes.get(node);
    if (known) return known;
    if (node.style.display === 'none') {
      node.style.display = '';
      written.delete(node);
    }
    const wasDot = node.classList.contains('mp-label-dot');
    if (wasDot) node.classList.remove('mp-label-dot'); // a collapsed label keeps the size of the full one
    const w = node.offsetWidth;
    const h = node.offsetHeight;
    if (wasDot) node.classList.add('mp-label-dot');
    if (w > 0 && h > 0) {
      const s = { w, h };
      sizes.set(node, s);
      return s;
    }
    return { w: w || fallbackW, h: h || fallbackH };
  };
  const written = new WeakMap<HTMLElement, string>();
  const MARGIN_X = 80;
  const MARGIN_TOP = 40;
  const MARGIN_BOTTOM = 100;
  const place = (node: HTMLElement, p: ScreenPoint | null, dx = 0, dy = 0) => {
    // out of the picture (or behind the camera): hidden, so the browser does no work for it
    const x = p ? Math.round(p.x + dx) : 0;
    const y = p ? Math.round(p.y + dy) : 0;
    const hide = !p || (rootW > 0 && (x < -MARGIN_X || x > rootW + MARGIN_X)) || (rootH > 0 && (y < -MARGIN_TOP || y > rootH + MARGIN_BOTTOM));
    const next = hide ? 'none' : `translate(${x}px, ${y}px)`;
    if (written.get(node) === next) return;
    written.set(node, next);
    if (hide) {
      node.style.display = 'none';
      return;
    }
    node.style.display = '';
    node.style.transform = next;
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
      node.innerHTML = `${icon}<span class="mp-bubble-text">${escapeHtml(spec.text)}</span>${spec.sub ? `<span class="mp-bubble-sub" lang="en">${escapeHtml(spec.sub)}</span>` : ''}<i class="mp-bubble-tail"></i>`;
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
    setBubbleCap(n) {
      queue.max = Math.max(1, Math.floor(n));
    },
    setLabels(tags, cap = 99, dots = true) {
      labelCap = cap;
      labelDots = dots;
      tagInfo.clear();
      for (const t of tags) tagInfo.set(t.id, { priority: t.priority ?? 80, forced: !!t.played });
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
        const sig = `${t.owner ? 1 : 0}|${t.label}|${t.chip ?? ''}|${t.played ? 1 : 0}|${t.guest ? 1 : 0}`;
        if (n.dataset.sig === sig) continue;
        n.dataset.sig = sig;
        sizes.delete(n);
        n.dataset.owner = t.owner ? 'true' : 'false';
        n.dataset.soon = t.chip ? 'true' : 'false';
        n.dataset.guest = t.guest ? 'true' : 'false';
        n.dataset.played = t.played ? 'true' : 'false';
        n.setAttribute('aria-hidden', 'true');
        n.innerHTML = `${t.owner ? KEY_SVG : ''}<span class="mp-nametag-text">${escapeHtml(t.label)}</span>${t.chip ? `<span class="mp-nametag-chip">${escapeHtml(t.chip)}</span>` : ''}`;
      }
    },
    setRings(rings) {
      const keep = new Set(rings.map((r) => r.id));
      for (const [id, r] of ringEls) {
        if (!keep.has(id)) {
          r.node.remove();
          ringEls.delete(id);
        }
      }
      for (const ring of rings) {
        let cur = ringEls.get(ring.id);
        if (!cur) {
          const node = el('div', 'mp-ring', '<i class="mp-ring-disc"></i><span class="mp-ring-text"></span>');
          node.dataset.ring = ring.id;
          root.appendChild(node);
          cur = { node, ring };
          ringEls.set(ring.id, cur);
        }
        cur.ring = ring;
        cur.node.dataset.state = ring.state;
        cur.node.dataset.spin = ring.pct === null && !opts.reduced() ? 'true' : 'false';
        cur.node.style.setProperty('--pct', String(Math.round((ring.pct ?? 1) * 100)));
        const sig = ring.text;
        if (cur.node.dataset.text !== sig) {
          cur.node.dataset.text = sig;
          const textNode = cur.node.querySelector('.mp-ring-text');
          if (textNode) textNode.textContent = ring.text;
        }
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
      const width = rootW || Number.POSITIVE_INFINITY;
      for (const b of queue.all) {
        const node = bubbleEls.get(b.spec.id);
        if (!node) continue;
        const a = opts.anchorOf(b.spec.anchor);
        const p = a ? opts.project(a) : null;
        if (!p) {
          place(node, null);
          continue;
        }
        const bs = sizeOf(node, 160, 30);
        const bw = bs.w;
        const bh = bs.h;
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
      const boxes: LabelBox[] = [];
      const hidden: HTMLElement[] = [];
      const forced = new Set<string>();
      for (const [id, n] of tagEls) {
        const a = opts.anchorOf(id);
        const p = a ? opts.project(a) : null;
        if (!p) {
          hidden.push(n);
          continue;
        }
        const info = tagInfo.get(id);
        if (info?.forced) forced.add(id);
        // a collapsed label keeps its measured size (the dot is a style on the same node)
        const ls = sizeOf(n, 0, 18);
        boxes.push({ id, priority: info?.priority ?? 80, x: p.x, y: p.y - 2, w: ls.w, h: ls.h });
      }
      for (const n of hidden) place(n, null);
      // rings over stations are obstacles for the labels (the played cook's label must not sit on a burner's "trống")
      const blockers: Array<{ x: number; y: number; w: number; h: number }> = [];
      for (const { ring } of ringEls.values()) {
        const rp = opts.project(ring.world);
        if (rp) blockers.push({ x: rp.x, y: rp.y - 4 - 23, w: 46, h: 46 });
      }
      for (const pl of placeLabels(boxes, rootW, labelCap, forced, blockers)) {
        const n = tagEls.get(pl.id);
        if (!n) continue;
        if (n.classList.contains('mp-label-dot') !== pl.dot) n.classList.toggle('mp-label-dot', pl.dot);
        // without dots (Battery saver) a label that found no room is simply not drawn
        place(n, pl.dot && !labelDots ? null : { x: pl.x, y: pl.dot ? pl.y + 6 : pl.y });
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
      for (const { node, ring } of ringEls.values()) place(node, opts.project(ring.world), 0, -4);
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
      for (const r of ringEls.values()) r.node.remove();
      ringEls.clear();
      queue.clear();
      signEl?.remove();
      signEl = null;
      signWorld = null;
    },
    get visibleBubbleCount() {
      return queue.visible.length;
    },
    dispose() {
      sizeObserver?.disconnect();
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
