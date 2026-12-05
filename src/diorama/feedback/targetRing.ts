// The story target in the scene (v6 6.6): one DOM ring at a marker and, when the marker is off screen, one edge arrow pointing
// at it. Projected with the active camera by the caller; aria-hidden, no meshes, no draw calls. The objective text itself is
// read through the activity log, so nothing here is the only way to learn where to go.

export interface TargetPlacement {
  kind: 'ring' | 'arrow' | 'none';
  x: number;
  y: number;
  /** Degrees, 0 = pointing right; only for the arrow. */
  angle: number;
}

/** Where to draw a target whose projected position is (px, py) inside a w x h box; `px`/`py` null when it is behind the camera. */
export function placeTarget(px: number | null, py: number | null, w: number, h: number, margin = 28, behind = false, arrowInsetY = 0): TargetPlacement {
  if (w <= 0 || h <= 0 || px === null || py === null) return { kind: 'none', x: 0, y: 0, angle: 0 };
  const inside = !behind && px >= margin && px <= w - margin && py >= margin && py <= h - margin;
  if (inside) return { kind: 'ring', x: px, y: py, angle: 0 };
  // off screen: from the centre towards the point, stopped at the margin box
  const cx = w / 2;
  const cy = h / 2;
  let dx = px - cx;
  let dy = py - cy;
  if (behind) {
    dx = -dx;
    dy = -dy;
  }
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) dy = 1;
  const sx = dx === 0 ? Infinity : (dx > 0 ? w - margin - cx : margin - cx) / dx;
  const sy = dy === 0 ? Infinity : (dy > 0 ? h - margin - arrowInsetY - cy : margin + arrowInsetY - cy) / dy;
  const s = Math.min(sx, sy);
  return { kind: 'arrow', x: cx + dx * s, y: cy + dy * s, angle: (Math.atan2(dy, dx) * 180) / Math.PI };
}

export interface TargetRing {
  /** Point to show (container px; `behind` when it is behind the camera) or null to hide both elements. */
  place(px: number | null, py: number | null, behind?: boolean): void;
  readonly shown: 'ring' | 'arrow' | 'none';
  dispose(): void;
}

export function createTargetRing(container: HTMLElement, reduced: () => boolean): TargetRing {
  const ring = document.createElement('span');
  ring.setAttribute('aria-hidden', 'true');
  ring.dataset.testid = 'target-ring';
  ring.className = 'mp-target-ring';
  const arrow = document.createElement('span');
  arrow.setAttribute('aria-hidden', 'true');
  arrow.dataset.testid = 'target-arrow';
  arrow.className = 'mp-target-arrow';
  arrow.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M3 12h14M12 5l7 7-7 7" fill="none" stroke="#2A1C00" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 12h14M12 5l7 7-7 7" fill="none" stroke="#FFD27A" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  for (const el of [ring, arrow]) {
    el.hidden = true;
    container.appendChild(el);
  }
  let shown: 'ring' | 'arrow' | 'none' = 'none';
  return {
    place(px, py, behind = false) {
      const p = placeTarget(px, py, container.clientWidth, container.clientHeight, 28, behind, 40);
      shown = p.kind;
      ring.hidden = p.kind !== 'ring';
      arrow.hidden = p.kind !== 'arrow';
      ring.dataset.still = reduced() ? 'true' : 'false';
      if (p.kind === 'ring') {
        ring.style.left = `${Math.round(p.x)}px`;
        ring.style.top = `${Math.round(p.y)}px`;
      } else if (p.kind === 'arrow') {
        arrow.style.left = `${Math.round(p.x)}px`;
        arrow.style.top = `${Math.round(p.y)}px`;
        arrow.style.transform = `translate(-50%,-50%) rotate(${Math.round(p.angle)}deg)`;
      }
    },
    get shown() {
      return shown;
    },
    dispose() {
      ring.remove();
      arrow.remove();
    },
  };
}
