// The city around the corner (v6.1 8), built once at load from src/content/city.json as three merged meshes:
// the body (ground, road, shells, props; vertex colours, receives shadows only), the glow (windows, marquee bulbs; one mesh whose
// colours are rewritten when an opening hour passes) and the signs (one canvas atlas). Nothing is added or removed afterwards.
// Everything is original and generic: no real brand, no logo.
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, LinearFilter, Mesh, MeshBasicMaterial, MeshToonMaterial, SRGBColorSpace, type DataTexture } from 'three';
import { city as defaultCity, storeOpen, type City, type StoreKind } from '../../story/city.ts';

class Soup {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  private c = new Color();
  /** An axis-aligned box. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: string): { start: number; count: number } {
    const start = this.pos.length / 3;
    this.c.set(color);
    const faces: [number[], number[]][] = [
      [[0, 0, 1], [x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]],
      [[0, 0, -1], [x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0]],
      [[1, 0, 0], [x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1]],
      [[-1, 0, 0], [x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0]],
      [[0, 1, 0], [x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0]],
    ];
    for (const [n, v] of faces) {
      const base = this.pos.length / 3;
      for (let i = 0; i < 4; i++) {
        this.pos.push(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]);
        this.nor.push(n[0], n[1], n[2]);
        this.col.push(this.c.r, this.c.g, this.c.b);
        this.uv.push(0, 0);
      }
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return { start, count: 20 };
  }
  /** A quad facing +z at depth z, with UVs into the sign atlas. */
  quadZ(x0: number, y0: number, x1: number, y1: number, z: number, u0: number, v0: number, u1: number, v1: number): void {
    const base = this.pos.length / 3;
    this.pos.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z);
    for (let i = 0; i < 4; i++) {
      this.nor.push(0, 0, 1);
      this.col.push(1, 1, 1);
    }
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  geometry(withUv: boolean): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    if (withUv) g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

const SIGN_W = 512;
const SIGN_H = 128;
const ROWS = 8;

/** A canvas with one sign per row: the four store names (Vietnamese, with their marks) and three film titles. */
function drawSigns(c: City, lang: 'vi' | 'en'): { canvas: HTMLCanvasElement | null; rows: Map<string, number> } {
  const rows = new Map<string, number>();
  const labels: { key: string; text: string; bg: string; fg: string }[] = [];
  for (const s of c.stores) labels.push({ key: s.id, text: s.name[lang], bg: s.accent, fg: '#FFF4DE' });
  const cinema = c.stores.find((s) => s.id === 'cinema');
  (cinema?.films ?? []).forEach((f, i) => labels.push({ key: `film${i}`, text: f, bg: '#1B1730', fg: '#FFD27A' }));
  labels.forEach((l, i) => rows.set(l.key, i));
  if (typeof document === 'undefined') return { canvas: null, rows };
  const canvas = document.createElement('canvas');
  canvas.width = SIGN_W;
  canvas.height = SIGN_H * ROWS;
  const g = canvas.getContext('2d');
  if (!g) return { canvas: null, rows };
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  labels.forEach((l, i) => {
    g.fillStyle = l.bg;
    g.fillRect(0, i * SIGN_H, SIGN_W, SIGN_H);
    g.strokeStyle = l.fg;
    g.lineWidth = 6;
    g.strokeRect(8, i * SIGN_H + 8, SIGN_W - 16, SIGN_H - 16);
    g.fillStyle = l.fg;
    let size = 54;
    g.font = `800 ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
    while (g.measureText(l.text).width > SIGN_W - 48 && size > 22) {
      size -= 2;
      g.font = `800 ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
    }
    g.fillText(l.text, SIGN_W / 2, i * SIGN_H + SIGN_H / 2 + 2);
  });
  return { canvas, rows };
}

export interface CityFx {
  readonly object: Group;
  /** Lights follow the local clock (opening hours) and the night amount 0..1. Cheap; call at the sky's rate. */
  setLights(localSec: number, night: number): void;
  /** Marquee chase (Medium and High, at night, not in reduced motion). Returns true while it animates. */
  update(nowMs: number, enabled: boolean): boolean;
  setVisible(on: boolean): void;
  /** Ground-plane box of everything built (for the pan limits). */
  extent(): { minX: number; maxX: number; minZ: number; maxZ: number };
  /** The point and half height a camera shot of a store looks at. */
  shotOf(id: StoreKind): { x: number; z: number };
  dispose(): void;
}

export function createCity(gradientMap: DataTexture | null, c: City = defaultCity, lang: 'vi' | 'en' = 'vi'): CityFx {
  const body = new Soup();
  const glow = new Soup();
  const signs = new Soup();
  const { canvas, rows } = drawSigns(c, lang);
  const uvOf = (key: string) => {
    const r = rows.get(key) ?? 0;
    return { v0: 1 - (r + 1) / ROWS, v1: 1 - r / ROWS };
  };

  // ---- ground and Main Street
  const gr = c.ground;
  for (const side of [gr.east, gr.west]) {
    body.box(side.x0, -0.6, gr.z0, side.x1, 0, gr.z1, '#E4C393');
    body.box(side.x0, 0, gr.roadZ0 - 4, side.x1, 0.06, gr.roadZ0, '#D9C3A0'); // the sidewalk
    body.box(side.x0, 0, gr.roadZ0, side.x1, 0.03, gr.roadZ1, '#5D5463'); // the road
    for (let x = side.x0 + 2; x < side.x1 - 2; x += 6) body.box(x, 0.03, (gr.roadZ0 + gr.roadZ1) / 2 - 0.15, x + 3, 0.05, (gr.roadZ0 + gr.roadZ1) / 2 + 0.15, '#F2D98A');
  }

  // ---- each store
  const glowParts: { id: StoreKind; start: number; count: number; kind: 'window' | 'bulb'; index: number }[] = [];
  const bulbs: { start: number }[] = [];
  const signW = (w: number) => Math.min(w - 2, 9);
  for (const s of c.stores) {
    const { x, z, w, d, h } = s.box;
    const front = z + d;
    body.box(x, 0, z, x + w, h, front, s.tone);
    body.box(x, h, z, x + w, h + 0.05, front, '#B9A58C'); // the flat roof
    for (const [ax, az, bx, bz] of [[x - 0.2, z - 0.2, x + w + 0.2, z + 0.1], [x - 0.2, front - 0.1, x + w + 0.2, front + 0.2], [x - 0.2, z, x + 0.1, front], [x + w - 0.1, z, x + w + 0.2, front]]) body.box(ax, h, az, bx, h + 0.5, bz, s.accent); // parapet
    body.box(x + w / 2 - 1, 0, front, x + w / 2 + 1, 2.6, front + 0.08, '#3A2C26'); // door
    // two windows with their glow
    for (const wx of [x + 1.2, x + w - 4.2]) {
      body.box(wx, 0.7, front, wx + 3, 2.6, front + 0.06, '#9FC7D6');
      const g = glow.box(wx + 0.15, 0.85, front + 0.07, wx + 2.85, 2.45, front + 0.09, s.glow);
      glowParts.push({ id: s.id, ...g, kind: 'window', index: glowParts.length });
    }
    // awning: alternating stripes
    for (let i = 0; i < Math.floor(w / 1.4); i++) body.box(x + i * 1.4, 2.9, front, x + (i + 1) * 1.4 - 0.05, 3.1, front + 0.7, i % 2 ? '#FFF4DE' : s.accent);
    // the sign band
    const uv = uvOf(s.id);
    const sw = signW(w);
    signs.quadZ(x + w / 2 - sw / 2, h - 1.1, x + w / 2 + sw / 2, h - 0.1, front + 0.12, 0, uv.v0, 1, uv.v1);

    if (s.kind === 'jewelry') {
      for (let i = 0; i < 3; i++) body.box(x + 2 + i * 3.6, 0, front + 0.15, x + 3.8 + i * 3.6, 0.9, front + 0.85, '#F4EAD5'); // glass cases on the pavement side
      body.box(x + w / 2 - 0.8, h + 0.5, front - 2, x + w / 2 + 0.8, h + 1.6, front - 0.4, '#E3B83F'); // a gold crown block on the roof
    } else if (s.kind === 'phones') {
      body.box(x, 2.9, front, x + w, 3.0, front + 0.02, '#FFFFFF');
      for (let i = 0; i < 4; i++) body.box(x + 1.5 + i * 2.8, 0, front + 0.2, x + 3.3 + i * 2.8, 0.8, front + 0.9, '#F5F5F5'); // white display tables
      for (let i = 0; i < 4; i++) body.box(x + 2 + i * 2.8, 0.8, front + 0.35, x + 2.8 + i * 2.8, 1.3, front + 0.45, '#2B2F3A'); // little dark screens
    } else if (s.kind === 'cinema') {
      body.box(x + 2, h, front - 3, x + w - 2, h + 2.4, front, s.tone); // the tall front
      for (let i = 0; i < 3; i++) {
        const key = `film${i}`;
        const u = uvOf(key);
        body.box(x + 1.2 + i * 6.4, 3.4, front, x + 6.6 + i * 6.4 - 1, 5.6, front + 0.1, '#241A3B');
        signs.quadZ(x + 1.4 + i * 6.4, 3.6, x + 6.4 + i * 6.4 - 1, 5.4, front + 0.13, 0, u.v0, 1, u.v1);
      }
      // the marquee: a box over the entrance with a ring of bulbs
      body.box(x + w / 2 - 4, 2.6, front, x + w / 2 + 4, 3.2, front + 1.6, '#2B2440');
      for (let i = 0; i < 9; i++) {
        const g = glow.box(x + w / 2 - 3.8 + i * 0.95, 3.2, front + 1.5, x + w / 2 - 3.5 + i * 0.95, 3.5, front + 1.62, '#FFD27A');
        glowParts.push({ id: s.id, ...g, kind: 'bulb', index: i });
        bulbs.push({ start: g.start });
      }
    } else if (s.kind === 'pub') {
      const p = s.patio;
      if (p) {
        body.box(p.x, 0, p.z, p.x + p.w, 0.04, p.z + p.d, '#C7A27A'); // the wooden patio floor
        for (const fz of [p.z + p.d - 0.1]) body.box(p.x, 0.04, fz, p.x + p.w, 1.0, fz + 0.1, '#3F2F25'); // the low fence
        for (let i = 0; i < 4; i++) {
          const tx = p.x + 3 + i * 5.5;
          body.box(tx, 0.04, p.z + 2, tx + 1.2, 0.9, p.z + 3.2, '#8B5E3C'); // table
          body.box(tx - 0.6, 0.04, p.z + 2.3, tx - 0.1, 0.55, p.z + 2.9, '#5C3F2B'); // chairs
          body.box(tx + 1.3, 0.04, p.z + 2.3, tx + 1.8, 0.55, p.z + 2.9, '#5C3F2B');
        }
        for (let i = 0; i < 5; i++) {
          const g = glow.box(p.x + 1 + i * 5.2, 2.2, p.z + p.d - 0.2, p.x + 1.3 + i * 5.2, 2.5, p.z + p.d + 0.1, '#FFC46B'); // string lights
          glowParts.push({ id: s.id, ...g, kind: 'bulb', index: 100 + i });
        }
      }
      body.box(x + 1, 0, front + 0.1, x + 2.2, 1.1, front + 1.0, '#6B4A2E'); // kegs by the door (generic, unmarked)
    }
  }

  // ---- meshes
  const bodyMat = new MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap ?? undefined });
  const glowMat = new MeshBasicMaterial({ vertexColors: true });
  const tex = canvas ? new CanvasTexture(canvas) : null;
  if (tex) {
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearFilter;
    tex.generateMipmaps = false;
  }
  const signMat = new MeshBasicMaterial({ map: tex, vertexColors: false });
  const bodyGeo = body.geometry(false);
  const glowGeo = glow.geometry(false);
  const signGeo = signs.geometry(true);
  const bodyMesh = new Mesh(bodyGeo, bodyMat);
  bodyMesh.name = 'city_body';
  bodyMesh.receiveShadow = true;
  const glowMesh = new Mesh(glowGeo, glowMat);
  glowMesh.name = 'city_glow';
  const signMesh = new Mesh(signGeo, signMat);
  signMesh.name = 'city_signs';
  const object = new Group();
  object.name = 'city';
  object.add(bodyMesh, glowMesh, signMesh);

  // ---- lights
  const colAttr = glowGeo.getAttribute('color') as BufferAttribute;
  const tmp = new Color();
  const storeGlow = new Map<StoreKind, Color>(c.stores.map((s) => [s.id, new Color(s.glow)]));
  let lastKey = '';
  const paint = (partStart: number, count: number, color: Color, level: number) => {
    for (let i = 0; i < count; i++) colAttr.setXYZ(partStart + i, color.r * level, color.g * level, color.b * level);
  };
  const setLights = (localSec: number, night: number) => {
    const key = `${Math.floor(localSec / 60)}|${Math.round(night * 20)}`;
    if (key === lastKey) return;
    lastKey = key;
    for (const part of glowParts) {
      const s = c.stores.find((x) => x.id === part.id)!;
      const open = storeOpen(s, localSec);
      const level = part.kind === 'window' ? (open ? 0.55 + 0.9 * night : 0.06) : open ? 0.3 + 1.2 * night : 0.04;
      paint(part.start, part.count, storeGlow.get(part.id)!, level);
    }
    colAttr.needsUpdate = true;
  };
  setLights(12 * 3600, 0);

  // ---- marquee chase
  let lastChase = -1;
  const cinemaPart = glowParts.filter((p) => p.id === 'cinema' && p.kind === 'bulb');
  const update = (nowMs: number, enabled: boolean): boolean => {
    if (!enabled || cinemaPart.length === 0) return false;
    const step = Math.floor(nowMs / 250);
    if (step === lastChase) return false;
    lastChase = step;
    const cin = c.stores.find((s) => s.id === 'cinema')!;
    const open = storeOpen(cin, (lastLocal ?? 12 * 3600));
    if (!open) return false;
    cinemaPart.forEach((p, i) => paint(p.start, p.count, tmp.set('#FFD27A'), (i + step) % 3 === 0 ? 1.8 : 0.5));
    colAttr.needsUpdate = true;
    return true;
  };
  let lastLocal: number | null = null;
  const wrapped = (localSec: number, night: number) => {
    lastLocal = localSec;
    lastKey = '';
    setLights(localSec, night);
  };

  // padded so the camera can centre on the outermost store (the slab edge shows as it does elsewhere)
  const ext = { minX: gr.west.x0 - 45, maxX: gr.east.x1 + 45, minZ: gr.z0, maxZ: gr.z1 };
  return {
    object,
    setLights: wrapped,
    update,
    setVisible(on) {
      object.visible = on;
    },
    extent: () => ext,
    shotOf(id) {
      const s = c.stores.find((x) => x.id === id)!;
      return { x: s.box.x + s.box.w / 2, z: s.box.z + s.box.d / 2 };
    },
    dispose() {
      bodyGeo.dispose();
      glowGeo.dispose();
      signGeo.dispose();
      bodyMat.dispose();
      glowMat.dispose();
      signMat.dispose();
      tex?.dispose();
    },
  };
}
