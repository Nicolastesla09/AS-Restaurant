// The street shops and the airport of the city around the corner (v6.1 8, v7), built once at load from src/content/city.json as three
// merged meshes: the body (shop fronts, props; vertex colours, receives shadows only), the glow (windows, marquee bulbs; one mesh whose
// colours are rewritten when an opening hour passes) and the signs (one canvas atlas). Nothing is added or removed afterwards.
// v7: the shops are drawn on walls of real OpenStreetMap buildings (storeSites.ts) and the airport stands on the eastern horizon in its
// real direction; the hand-built ground and street blocks are gone, the real city is the ground. Everything here is original and generic:
// no real brand, no logo.
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, InstancedMesh, LinearFilter, Mesh, MeshBasicMaterial, MeshToonMaterial, Object3D, SRGBColorSpace, type DataTexture } from 'three';
import { city as defaultCity, storeOpen, weatherDelayMin, type City, type StoreKind } from '../../story/city.ts';
import type { StoreSite } from './storeSites.ts';

class Soup {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  private c = new Color();
  /** A shift applied to everything added (the airport's hand-placed parts are written around the origin of its own corner). */
  dx = 0;
  dz = 0;
  /** An axis-aligned box. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: string): { start: number; count: number } {
    x0 += this.dx;
    x1 += this.dx;
    z0 += this.dz;
    z1 += this.dz;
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
    x0 += this.dx;
    x1 += this.dx;
    z += this.dz;
    const base = this.pos.length / 3;
    this.pos.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z);
    for (let i = 0; i < 4; i++) {
      this.nor.push(0, 0, 1);
      this.col.push(1, 1, 1);
    }
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  /** Turns everything added since vertex `from` about the y axis by `rotY` (so local +z points along (sin, cos)), scales it by `k` and moves it. */
  place(from: number, rotY: number, tx: number, tz: number, k = 1): void {
    const c = Math.cos(rotY);
    const sn = Math.sin(rotY);
    for (let i = from; i < this.pos.length / 3; i++) {
      const x = this.pos[i * 3] * k;
      const z = this.pos[i * 3 + 2] * k;
      this.pos[i * 3] = x * c + z * sn + tx;
      this.pos[i * 3 + 1] *= k;
      this.pos[i * 3 + 2] = -x * sn + z * c + tz;
      const nx = this.nor[i * 3];
      const nz = this.nor[i * 3 + 2];
      this.nor[i * 3] = nx * c + nz * sn;
      this.nor[i * 3 + 2] = -nx * sn + nz * c;
    }
  }
  get count(): number {
    return this.pos.length / 3;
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

/** One generic narrow-body plane (cream fuselage, terracotta tail band; no name, logo or livery), nose toward +x, as boxes. */
function planeBoxes(soup: Soup, cx: number, cy: number, cz: number, scale = 1): void {
  const b = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: string) => soup.box(cx + x0 * scale, cy + y0 * scale, cz + z0 * scale, cx + x1 * scale, cy + y1 * scale, cz + z1 * scale, c);
  b(-3.6, 0, -0.45, 3.4, 0.9, 0.45, '#F4EAD5'); // fuselage
  b(3.4, 0.15, -0.3, 4.2, 0.75, 0.3, '#F4EAD5'); // nose
  b(-0.8, 0.25, -3.6, 0.9, 0.38, 3.6, '#E7DCC4'); // wings
  b(-3.6, 0.9, -0.08, -2.5, 2.4, 0.08, '#C8643B'); // tail fin with the terracotta band
  b(-3.5, 0.45, -1.3, -2.7, 0.55, 1.3, '#E7DCC4'); // tail plane
}

const SIGN_W = 512;
const SIGN_H = 128;
const ROWS = 8;
const AIRPORT_ROW = 7;

/** A canvas with one sign per row: the four store names (Vietnamese, with their marks) and three film titles. */
function drawSigns(c: City, lang: 'vi' | 'en'): { canvas: HTMLCanvasElement | null; rows: Map<string, number> } {
  const rows = new Map<string, number>();
  const labels: { key: string; text: string; bg: string; fg: string }[] = [];
  for (const s of c.stores) labels.push({ key: s.id, text: s.name[lang], bg: s.accent, fg: '#FFF4DE' });
  const cinema = c.stores.find((s) => s.id === 'cinema');
  (cinema?.films ?? []).forEach((f, i) => labels.push({ key: `film${i}`, text: f, bg: '#1B1730', fg: '#FFD27A' }));
  labels[AIRPORT_ROW] = { key: 'airport', text: c.airport.label, bg: '#2B2F3A', fg: '#F4EAD5' };
  labels.forEach((l, i) => l && rows.set(l.key, i));
  if (typeof document === 'undefined') return { canvas: null, rows };
  const canvas = document.createElement('canvas');
  canvas.width = SIGN_W;
  canvas.height = SIGN_H * ROWS;
  const g = canvas.getContext('2d');
  if (!g) return { canvas: null, rows };
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  labels.forEach((l, i) => {
    if (!l) return;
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
  /** The point a camera shot of a store (in the street in front of it) or of the airport looks at. */
  shotOf(id: StoreKind | 'airport'): { x: number; z: number };
  /** Feeds the flight schedule: the local clock, the weather and the game speed. Planes take off at each flight's time. */
  setClock(localSec: number, weather: Parameters<typeof weatherDelayMin>[0], speed: number, reduced: boolean): void;
  /** A plane rolls and climbs now (the Fly card's bonus); under reduced motion the frozen climb plane shows for a while. */
  bonusTakeoff(nowMs: number, reduced: boolean): void;
  /** How many moving planes may exist at once (0 hides them). */
  setPlaneCap(n: number): void;
  dispose(): void;
}

/** Where the airport is drawn: its place on the eastern horizon and the scale of its hand-built parts. */
export interface AirportPlace {
  /** World position of the middle of the runway. */
  x: number;
  z: number;
  scale: number;
}

/** World position of the airport: `distanceM` from the shop along the compass bearing (north is -z, east is +x). */
export function airportPlace(shop: { x: number; z: number }, bearingDeg: number, distanceM: number, scale: number): AirportPlace {
  const b = (bearingDeg * Math.PI) / 180;
  return { x: shop.x + Math.sin(b) * distanceM, z: shop.z - Math.cos(b) * distanceM, scale };
}

/** Half the runway length (metres, before the scale): the runway is drawn from 0 to 2 x RW along x, its middle is put on the spot. */
const RW = 37;

export function createCity(gradientMap: DataTexture | null, c: City = defaultCity, lang: 'vi' | 'en' = 'vi', sites: StoreSite[] = [], port: AirportPlace = { x: 2200, z: 600, scale: 5 }): CityFx {
  const body = new Soup();
  const glow = new Soup();
  const signs = new Soup();
  const { canvas, rows } = drawSigns(c, lang);
  const uvOf = (key: string) => {
    const r = rows.get(key) ?? 0;
    return { v0: 1 - (r + 1) / ROWS, v1: 1 - r / ROWS };
  };

  // ---- each shop front, in its own frame (the wall at z = 0, the street on +z, x along the wall), then put on its real wall
  const glowParts: { id: StoreKind; start: number; count: number; kind: 'window' | 'bulb'; index: number }[] = [];
  const bulbs: { start: number }[] = [];
  const shots = new Map<StoreKind, { x: number; z: number }>();
  for (const site of sites) {
    const s = c.stores.find((x) => x.id === site.kind);
    if (!s) continue;
    const b0 = body.count;
    const g0 = glow.count;
    const s0 = signs.count;
    const w = site.w;
    const x = -w / 2;
    const F = 0.14; // the shop front stands this far off the wall
    const top = Math.min(site.roofY - 0.4, 5.2);
    body.box(x, 0, 0, x + w, top, F, s.tone); // the front panel, over whatever the real wall looks like
    body.box(x - 0.2, top, 0, x + w + 0.2, top + 0.25, F + 0.25, s.accent); // cornice
    body.box(x + w / 2 - 1, 0, F, x + w / 2 + 1, 2.6, F + 0.08, '#3A2C26'); // door
    for (const wx of [x + 1.2, x + w - 4.2]) {
      body.box(wx, 0.7, F, wx + 3, 2.6, F + 0.06, '#9FC7D6');
      const g = glow.box(wx + 0.15, 0.85, F + 0.07, wx + 2.85, 2.45, F + 0.09, s.glow);
      glowParts.push({ id: s.id, ...g, kind: 'window', index: glowParts.length });
    }
    for (let i = 0; i < Math.floor(w / 1.4); i++) body.box(x + i * 1.4, 2.9, F, x + (i + 1) * 1.4 - 0.05, 3.1, F + 0.7, i % 2 ? '#FFF4DE' : s.accent); // awning stripes
    const uv = uvOf(s.id);
    const sw = Math.min(w - 2, 9);
    signs.quadZ(x + w / 2 - sw / 2, 3.25, x + w / 2 + sw / 2, Math.min(top - 0.1, 4.6), F + 0.12, 0, uv.v0, 1, uv.v1);

    if (s.kind === 'jewelry') {
      for (let i = 0; i < 3; i++) body.box(x + 2 + i * 3.6, 0, F + 0.15, x + 3.8 + i * 3.6, 0.9, F + 0.85, '#F4EAD5'); // glass cases on the pavement side
      body.box(x + w / 2 - 0.8, top + 0.25, 0.3, x + w / 2 + 0.8, top + 1.4, 1.6, '#E3B83F'); // a gold crown block on the cornice
    } else if (s.kind === 'phones') {
      body.box(x, 2.9, F, x + w, 3.0, F + 0.02, '#FFFFFF');
      for (let i = 0; i < 4; i++) body.box(x + 1.5 + i * 2.8, 0, F + 0.2, x + 3.3 + i * 2.8, 0.8, F + 0.9, '#F5F5F5'); // white display tables
      for (let i = 0; i < 4; i++) body.box(x + 2 + i * 2.8, 0.8, F + 0.35, x + 2.8 + i * 2.8, 1.3, F + 0.45, '#2B2F3A'); // little dark screens
    } else if (s.kind === 'cinema') {
      const nf = Math.max(1, Math.min(3, Math.floor((w - 4) / 5.4)));
      for (let i = 0; i < nf; i++) {
        const u = uvOf(`film${i}`);
        const fx = x + 1.2 + i * 5.4;
        body.box(fx, 3.3, F, fx + 4.4, 5.3, F + 0.1, '#241A3B');
        signs.quadZ(fx + 0.2, 3.5, fx + 4.2, 5.1, F + 0.13, 0, u.v0, 1, u.v1);
      }
      body.box(x + w / 2 - 4, 2.6, F, x + w / 2 + 4, 3.2, F + 1.6, '#2B2440'); // the marquee over the entrance, with a ring of bulbs
      for (let i = 0; i < 9; i++) {
        const g = glow.box(x + w / 2 - 3.8 + i * 0.95, 3.2, F + 1.5, x + w / 2 - 3.5 + i * 0.95, 3.5, F + 1.62, '#FFD27A');
        glowParts.push({ id: s.id, ...g, kind: 'bulb', index: i });
        bulbs.push({ start: g.start });
      }
    } else if (s.kind === 'pub') {
      for (let i = 0; i < 3; i++) {
        const tx = x + 2.5 + i * 5.5;
        body.box(tx, 0, F + 0.6, tx + 1.1, 0.85, F + 1.7, '#8B5E3C'); // tables on the sidewalk
        body.box(tx - 0.5, 0, F + 0.8, tx - 0.1, 0.5, F + 1.3, '#5C3F2B');
        body.box(tx + 1.2, 0, F + 0.8, tx + 1.6, 0.5, F + 1.3, '#5C3F2B');
      }
      for (let i = 0; i < 5; i++) {
        const g = glow.box(x + 1 + i * (w - 2) / 5, 2.3, F + 0.5, x + 1.3 + i * (w - 2) / 5, 2.6, F + 0.8, '#FFC46B'); // string lights
        glowParts.push({ id: s.id, ...g, kind: 'bulb', index: 100 + i });
      }
      body.box(x + 1, 0, F + 0.1, x + 2.2, 1.1, F + 1.0, '#6B4A2E'); // kegs by the door (generic, unmarked)
    }
    const rotY = Math.atan2(site.nx, site.nz);
    body.place(b0, rotY, site.x, site.z);
    glow.place(g0, rotY, site.x, site.z);
    signs.place(s0, rotY, site.x, site.z);
    shots.set(s.id, { x: site.x + site.nx * 6, z: site.z + site.nz * 6 });
  }

  // ---- the airport (v6.1 9): backdrop on the eastern horizon, all in the body, glow and sign meshes. Built around the middle of the runway
  // (x along it, east is +x), with the terminal north of the runway, then scaled up and put at its real bearing from the shop.
  const k = port.scale;
  const ob0 = body.count;
  const og0 = glow.count;
  const os0 = signs.count;
  body.box(-2, -0.6, -24, 76, 0, 12, '#E0BE8E');
  body.box(0, 0, -2.5, 74, 0.04, 2.5, '#4D4756'); // the runway
  for (let x = 4; x < 66; x += 7) body.box(x, 0.04, -0.12, x + 3.5, 0.06, 0.12, '#F4EAD5');
  body.box(12, 0, -9, 16, 0.04, -2.5, '#5D5463'); // taxiway
  body.box(6, 0, -12, 52, 0.04, -7, '#6A6272'); // apron
  const tdx = -34;
  const tdz = 61.5;
  body.dx = glow.dx = signs.dx = tdx;
  body.dz = glow.dz = signs.dz = tdz;
  body.box(44, 0, -78, 60, 5, -71, '#E8E0D0'); // terminal
  body.box(43, 5, -78.5, 61, 5.6, -70.5, '#9AA6B2');
  body.box(44.5, 5.6, -77.5, 59.5, 6.2, -71.5, '#B7C1CB'); // the stepped, curved roof
  for (let i = 0; i < 3; i++) body.box(46 + i * 5, 0, -71, 49 + i * 5, 2.6, -69.4, '#CFC8BA'); // gates
  body.box(63.2, 0, -76.5, 64.8, 13, -74.9, '#E8E0D0'); // control tower
  body.box(62.2, 13, -77.5, 65.8, 15, -73.9, '#2B2F3A');
  const tg = glow.box(62.4, 13.2, -73.95, 65.6, 14.8, -73.85, '#FFE3A0');
  glowParts.push({ id: 'airport' as StoreKind, ...tg, kind: 'window', index: 900 });
  for (const hx of [76, 88]) body.box(hx, 0, -78, hx + 9, 4.2, -71, '#B8A58C'); // hangars
  for (let i = 0; i < 3; i++) planeBoxes(body, 47.5 + i * 5, 0.05, -67, 1); // parked planes at the gates
  const au = uvOf('airport');
  signs.quadZ(46, 5.7, 58, 8.1, -70.45, 0, au.v0, 1, au.v1); // the place name along the terminal roof edge
  body.dx = glow.dx = signs.dx = 0;
  body.dz = glow.dz = signs.dz = 0;
  for (let x = 4; x < 70; x += 8) {
    for (const dz of [-2.9, 2.9]) {
      const g = glow.box(x, 0.04, dz - 0.15, x + 0.4, 0.3, dz + 0.15, '#FFF1B8'); // runway edge lights
      glowParts.push({ id: 'airport' as StoreKind, ...g, kind: 'bulb', index: 800 });
    }
  }
  body.dx = glow.dx = signs.dx = 0;
  body.dz = glow.dz = signs.dz = 0;
  // the runway runs 0..74 along x: put its middle on the horizon spot, scaled up
  body.place(ob0, 0, port.x - RW * k, port.z, k);
  glow.place(og0, 0, port.x - RW * k, port.z, k);
  signs.place(os0, 0, port.x - RW * k, port.z, k);

  // ---- the moving planes: one InstancedMesh (Medium 2, High 3 at once)
  const planeSoup = new Soup();
  planeBoxes(planeSoup, 0, 0, 0, 1);
  const planeGeo = planeSoup.geometry(false);
  const planeMat = new MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap ?? undefined });
  const planes = new InstancedMesh(planeGeo, planeMat, 3);
  planes.count = 0;
  planes.frustumCulled = false;
  planes.name = 'city_planes';
  const dummy = new Object3D();
  const slots: { start: number; dur: number }[] = [];
  let cap = 0;
  let frozenUntil = 0;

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
  object.add(bodyMesh, glowMesh, signMesh, planes);

  // ---- lights
  const colAttr = glowGeo.getAttribute('color') as BufferAttribute;
  const tmp = new Color();
  const storeGlow = new Map<StoreKind, Color>(c.stores.map((s) => [s.id, new Color(s.glow)]));
  storeGlow.set('airport' as StoreKind, new Color('#FFF1B8'));
  let lastKey = '';
  const paint = (partStart: number, count: number, color: Color, level: number) => {
    for (let i = 0; i < count; i++) colAttr.setXYZ(partStart + i, color.r * level, color.g * level, color.b * level);
  };
  const setLights = (localSec: number, night: number) => {
    const key = `${Math.floor(localSec / 60)}|${Math.round(night * 20)}`;
    if (key === lastKey) return;
    lastKey = key;
    for (const part of glowParts) {
      const s = c.stores.find((x) => x.id === part.id);
      const open = s ? storeOpen(s, localSec) : night > 0.15 || part.index === 900;
      const level = part.kind === 'window' ? (open ? 0.55 + 0.9 * night : 0.06) : open ? 0.3 + 1.2 * night : 0.04;
      paint(part.start, part.count, storeGlow.get(part.id)!, level);
    }
    colAttr.needsUpdate = true;
  };
  setLights(12 * 3600, 0);

  // ---- marquee chase
  let lastChase = -1;
  const cinemaPart = glowParts.filter((p) => p.id === 'cinema' && p.kind === 'bulb');
  const runway = { x0: 6, x1: 52, z: 0 }; // in the airport's own frame, metres before the scale
  /** Pose of a taking-off plane at progress u (0..1): a roll along the runway, then a climb to the east-north-east (the real departure side). */
  const pose = (u: number) => {
    if (u < 0.45) {
      const k = u / 0.45;
      return { x: runway.x0 + (runway.x1 - runway.x0) * k * k, y: 0.05, z: runway.z, pitch: 0 };
    }
    const k = (u - 0.45) / 0.55;
    return { x: runway.x1 + 60 * k, y: 0.05 + 34 * k * k, z: runway.z - 48 * k, pitch: Math.min(0.45, k * 0.9) };
  };
  const place = (i: number, x: number, y: number, z: number, pitch: number) => {
    dummy.position.set(port.x - RW * k + x * k, y * k, port.z + z * k);
    dummy.rotation.set(0, pitch > 0 ? 0.3 : 0, pitch); // the climb bears a little north of east
    dummy.scale.setScalar(k);
    dummy.updateMatrix();
    planes.setMatrixAt(i, dummy.matrix);
  };
  const updatePlanes = (nowMs: number): boolean => {
    if (cap === 0) {
      planes.count = 0;
      return false;
    }
    if (nowMs < frozenUntil) {
      const p = pose(0.75);
      place(0, p.x, p.y, p.z, p.pitch);
      planes.count = 1;
      planes.instanceMatrix.needsUpdate = true;
      return false;
    }
    for (let i = slots.length - 1; i >= 0; i--) if (nowMs - slots[i].start > slots[i].dur) slots.splice(i, 1);
    planes.count = Math.min(cap, slots.length);
    slots.slice(0, planes.count).forEach((sl, i) => {
      const p = pose((nowMs - sl.start) / sl.dur);
      place(i, p.x, p.y, p.z, p.pitch);
    });
    if (planes.count > 0) planes.instanceMatrix.needsUpdate = true;
    return planes.count > 0;
  };
  let nowRef = 0;
  let prevClock: number | null = null;
  let speedRef = 15;
  const start = (reduced: boolean) => {
    if (cap === 0) return;
    if (reduced) {
      frozenUntil = nowRef + 8000;
      return;
    }
    if (slots.length < cap) slots.push({ start: nowRef, dur: Math.max(4000, 14000 * Math.min(1, 15 / Math.max(1, speedRef))) });
  };
  const update = (nowMs: number, enabled: boolean): boolean => {
    nowRef = nowMs;
    const movingPlanes = updatePlanes(nowMs);
    if (!enabled || cinemaPart.length === 0) return movingPlanes;
    const step = Math.floor(nowMs / 250);
    if (step === lastChase) return false;
    lastChase = step;
    const cin = c.stores.find((s) => s.id === 'cinema')!;
    const open = storeOpen(cin, (lastLocal ?? 12 * 3600));
    if (!open) return movingPlanes;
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

  // the airport's ground box (runway, terminal and the climb-out), for the pan limits
  const ext = { minX: port.x - RW * k - 40, maxX: port.x + RW * k + 120 * k * 0.5, minZ: port.z - 90 * k, maxZ: port.z + 20 * k };
  return {
    object,
    setLights: wrapped,
    update,
    setVisible(on) {
      object.visible = on;
    },
    extent: () => ext,
    setClock(localSec, weather, speed, reduced) {
      speedRef = speed;
      const hold = weatherDelayMin(weather) > 0;
      const prev = prevClock;
      prevClock = localSec;
      if (prev === null || localSec < prev || localSec - prev > 300) return; // a jump (fast-forward, a new day): no takeoffs for it
      if (hold || speed > 60) return; // a ground stop, or too fast to watch
      for (const f of c.flights) if (f.depSec > prev && f.depSec <= localSec) start(reduced);
    },
    bonusTakeoff(nowMs, reduced) {
      nowRef = nowMs;
      start(reduced);
    },
    setPlaneCap(n) {
      cap = Math.max(0, Math.min(3, n));
      if (cap === 0) planes.count = 0;
    },
    shotOf(id) {
      if (id === 'airport') return { x: port.x, z: port.z - 8 * k };
      return shots.get(id) ?? { x: 0, z: 0 };
    },
    dispose() {
      bodyGeo.dispose();
      glowGeo.dispose();
      signGeo.dispose();
      bodyMat.dispose();
      glowMat.dispose();
      signMat.dispose();
      planeGeo.dispose();
      planeMat.dispose();
      planes.dispose();
      tex?.dispose();
    },
  };
}
