// Shop props and effects (spec/tasks/M6.md steps 4, 6, 8): the flip sign, awning and neon lights, the claypot lids, paper
// ticket #001, steam / sizzle / mister emitters, and the tap hot spots. Every position comes from marker nodes in the glTF
// (spots.json / SM_* nodes); nothing here knows a coordinate.
import { BoxGeometry, CanvasTexture, Group, Mesh, MeshToonMaterial, SRGBColorSpace, type Object3D } from 'three';
import type { PickTarget } from './pick.ts';
import type { LoadedScene } from './loaders.ts';
import { PALETTE } from './materials/toon.ts';
import { createParticles, type Particles } from './feedback/particles.ts';
import type { VisualRng } from './visualRng.ts';
import type { WorldPoint, ScreenPoint } from './feedback/layer.ts';

export type HotspotId = 'sign' | 'pot' | 'mailbox' | 'ticket' | 'door' | 'menu';

export interface Hotspot {
  id: HotspotId;
  points: WorldPoint[];
}

/** Nearest hot spot within `radiusPx` of a tap, or null. Pure so it can be tested without a browser. */
export function hitTest(spots: readonly Hotspot[], project: (p: WorldPoint) => ScreenPoint | null, x: number, y: number, radiusPx: number): HotspotId | null {
  let best: HotspotId | null = null;
  let bestD = radiusPx;
  for (const h of spots) {
    for (const p of h.points) {
      const s = project(p);
      if (!s) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d <= bestD) {
        bestD = d;
        best = h.id;
      }
    }
  }
  return best;
}

export interface ShopFx {
  /** Sign flip and lights: instant when `animate` is false (first snapshot, reduced motion). */
  setOpen(open: boolean, animate: boolean): void;
  readonly open: boolean;
  liftLid(unit: number): void;
  setTicketVisible(visible: boolean): void;
  /** Steam above the first `n` burners, sizzle at the grill, mist at the nozzles. */
  setActivity(a: { burners: number; grill: boolean; mist: boolean }): void;
  setReduced(reduced: boolean): void;
  hotspots(): Hotspot[];
  /** Meshes a tap can hit directly (BVH picking). */
  pickTargets(): PickTarget[];
  /** World point for a hint ring on a hot spot (the lid of the unit for pots). */
  hintPoint(id: HotspotId, unit?: number): WorldPoint | null;
  /** Point above the flip sign where the BRB sign hangs. */
  readonly signPoint: WorldPoint | null;
  update(dtSec: number, pxPerMetre: number): boolean;
  readonly particles: Particles;
  dispose(): void;
}

const LID_UP_M = 0.55;
const LID_TILT = 0.5;
const SIGN_FLIP_SEC = 0.5;

function ticketTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const g = c.getContext('2d')!;
  g.fillStyle = PALETTE.cream;
  g.fillRect(0, 0, 256, 320);
  g.fillStyle = PALETTE.saigonRed;
  g.fillRect(0, 0, 256, 54);
  g.fillStyle = PALETTE.cream;
  g.font = 'bold 30px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('AS restaurant', 128, 38);
  g.fillStyle = PALETTE.nightInk;
  g.font = 'bold 76px Georgia, serif';
  g.fillText('#001', 128, 170);
  g.font = 'bold 30px system-ui, sans-serif';
  g.fillText('Đơn đầu tiên', 128, 224);
  g.font = '22px system-ui, sans-serif';
  g.fillText('Cơm niêu cháy giòn', 128, 262);
  g.strokeStyle = PALETTE.terracotta;
  g.setLineDash([8, 6]);
  g.lineWidth = 3;
  g.strokeRect(10, 70, 236, 240);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export function createShopFx(scene3d: LoadedScene, parent: Object3D, rng: VisualRng, reducedStart: boolean): ShopFx {
  const { markers, spots, factory } = scene3d;
  const world = (name: string, lift = 0): WorldPoint | null => {
    const s = spots.spots[name];
    return s ? { x: s.pos[0], y: s.pos[1] + lift, z: s.pos[2] } : null;
  };

  const particles = createParticles(rng.fork('particles'), reducedStart);
  parent.add(particles.object);
  let reduced = reducedStart;

  // ---- the shop lights: awning, sign and window glow get their own materials so they can be off while the shop is closed
  for (const name of ['SM_glow_awning', 'SM_glow_sign', 'SM_glow_window']) {
    markers.get(name)?.traverse((o) => {
      const mesh = o as Mesh;
      if (mesh.isMesh) mesh.material = factory.shopGlowMaterial();
    });
  }

  // ---- flip sign
  const sign = markers.get('SM_flipsign') ?? null;
  const signRest = sign ? { y: sign.position.y, rotY: sign.rotation.y } : null;
  let isOpen = false;
  let signAnim: { from: number; to: number; t: number } | null = null;
  let lights = 0;
  let lightsTarget = 0;

  const setSignAngle = (angle: number, hop: number) => {
    if (!sign || !signRest) return;
    sign.rotation.y = signRest.rotY + angle;
    sign.position.y = signRest.y + hop;
  };

  // ---- lids
  const lids = [markers.get('SM_lid_1'), markers.get('SM_lid_2')];
  const lidRest = lids.map((l) => (l ? { y: l.position.y, rz: l.rotation.z } : null));
  const lidAnim: Array<{ t: number } | null> = [null, null];
  const burnerPoint = (unit: number) => world(`SPOT_burner_${unit + 1}`, 2.0);
  const setLidPose = (unit: number, lift: number) => {
    const lid = lids[unit];
    const rest = lidRest[unit];
    if (!lid || !rest) return;
    lid.position.y = rest.y + LID_UP_M * lift;
    lid.rotation.z = rest.rz + LID_TILT * lift;
  };

  // ---- ticket #001
  const ticket = new Group();
  ticket.name = 'Ticket001';
  let ticketMat: MeshToonMaterial | null = null;
  let ticketTex: CanvasTexture | null = null;
  const tp = world('SPOT_ticket_001');
  if (tp) {
    ticketTex = ticketTexture();
    ticketMat = new MeshToonMaterial({ map: ticketTex, gradientMap: factory.gradientMap });
    const paper = new Mesh(new BoxGeometry(0.75, 0.96, 0.03), ticketMat);
    paper.rotation.x = -0.5; // leans back against the pass so the camera sees the print
    paper.castShadow = true;
    ticket.add(paper);
    ticket.position.set(tp.x, tp.y + 0.4, tp.z);
    ticket.visible = false;
    parent.add(ticket);
  }
  let ticketBob = 0;

  // ---- emitters
  const burnerPts = [burnerPoint(0), burnerPoint(1)];
  const grillPt = world('SPOT_grill', 1.2);
  const mistPts = ['SPOT_mist_1', 'SPOT_mist_2', 'SPOT_mist_3'].map((n) => world(n));
  const act = { burners: 0, grill: false, mist: false };
  const applyActivity = () => {
    burnerPts.forEach((p, i) => {
      if (p) particles.setEmitter(`steam_${i}`, 'steam', p, 3.2, i < act.burners);
    });
    if (grillPt) particles.setEmitter('sizzle', 'sizzle', grillPt, 14, act.grill);
    mistPts.forEach((p, i) => {
      if (p) particles.setEmitter(`mist_${i}`, 'mist', p, 8, act.mist);
    });
  };

  const applyLights = (v: number) => {
    lights = v;
    factory.setShopLights(v);
  };

  const fx: ShopFx = {
    particles,
    get open() {
      return isOpen;
    },
    get signPoint() {
      const p = world('SPOT_sign', 2.6);
      return p;
    },
    setOpen(open, animate) {
      if (open === isOpen && !signAnim) return;
      const from = isOpen ? Math.PI : 0;
      isOpen = open;
      lightsTarget = open ? 1 : 0;
      if (!animate || reduced) {
        signAnim = null;
        setSignAngle(open ? Math.PI : 0, 0);
        applyLights(lightsTarget);
        return;
      }
      signAnim = { from, to: open ? Math.PI : 0, t: 0 };
    },
    liftLid(unit) {
      const u = Math.min(1, Math.max(0, unit));
      const running = lidAnim[u];
      if (running && running.t < 0.6) return; // the button and the sim event can both ask for the same lift
      lidAnim[u] = { t: 0 };
      const p = burnerPts[u] ?? burnerPts[0];
      if (p) particles.burst('steam', p, 30);
      if (reduced) setLidPose(u, 1);
    },
    setTicketVisible(v) {
      ticket.visible = v && !!tp;
    },
    setActivity(a) {
      act.burners = a.burners;
      act.grill = a.grill;
      act.mist = a.mist;
      applyActivity();
    },
    setReduced(r) {
      reduced = r;
      particles.setReduced(r);
      applyActivity();
      if (r) {
        signAnim = null;
        setSignAngle(isOpen ? Math.PI : 0, 0);
        applyLights(lightsTarget);
      }
    },
    pickTargets() {
      const out: PickTarget[] = [];
      if (sign) out.push({ id: 'sign', object: sign });
      for (const l of lids) if (l) out.push({ id: 'pot', object: l });
      out.push({ id: 'ticket', object: ticket });
      return out;
    },
    hotspots() {
      const list: Hotspot[] = [];
      const pts = (xs: Array<WorldPoint | null>) => xs.filter((p): p is WorldPoint => !!p);
      list.push({ id: 'sign', points: pts([world('SPOT_sign', 1.2), sign ? { x: sign.position.x, y: sign.position.y, z: sign.position.z } : null]) });
      list.push({ id: 'pot', points: pts([burnerPoint(0), burnerPoint(1)]) });
      list.push({ id: 'mailbox', points: pts([world('SPOT_mailbox', 1.0), world('SPOT_carnation', 0.4)]) });
      list.push({ id: 'door', points: pts([world('SPOT_door', 1.3)]) });
      list.push({ id: 'menu', points: pts([world('SPOT_menu_indoor', 1.0)]) });
      if (ticket.visible) list.push({ id: 'ticket', points: pts([tp ? { x: tp.x, y: tp.y + 0.4, z: tp.z } : null]) });
      return list;
    },
    hintPoint(id, unit = 0) {
      switch (id) {
        case 'sign':
          return sign ? { x: sign.position.x, y: sign.position.y, z: sign.position.z } : world('SPOT_sign', 1.2);
        case 'pot':
          return burnerPoint(unit) ?? burnerPoint(0);
        case 'mailbox':
          return world('SPOT_mailbox', 1.0);
        case 'door':
          return world('SPOT_door', 1.3);
        case 'menu':
          return world('SPOT_menu_indoor', 1.0);
        case 'ticket':
          return tp ? { x: tp.x, y: tp.y + 0.4, z: tp.z } : null;
      }
    },
    update(dt, pxPerMetre) {
      let changed = false;
      if (signAnim) {
        signAnim.t = Math.min(SIGN_FLIP_SEC, signAnim.t + dt);
        const k = signAnim.t / SIGN_FLIP_SEC;
        const e = k * k * (3 - 2 * k);
        setSignAngle(signAnim.from + (signAnim.to - signAnim.from) * e, Math.sin(Math.PI * k) * 0.12);
        const target = lightsTarget;
        applyLights(lights + (target - lights) * Math.min(1, dt * 3));
        if (k >= 1) {
          signAnim = null;
          setSignAngle(isOpen ? Math.PI : 0, 0);
          applyLights(target);
        }
        changed = true;
      }
      for (let u = 0; u < lidAnim.length; u++) {
        const a = lidAnim[u];
        if (!a) continue;
        a.t += dt;
        // up with a little overshoot in 0.25 s, held, then down in 0.35 s; reduced motion: up for 1.6 s, then down
        let lift = 0;
        if (reduced) lift = a.t < 1.6 ? 1 : 0;
        else if (a.t < 0.25) lift = (a.t / 0.25) * 1.12;
        else if (a.t < 0.4) lift = 1.12 - 0.12 * ((a.t - 0.25) / 0.15);
        else if (a.t < 1.5) lift = 1;
        else if (a.t < 1.85) lift = 1 - (a.t - 1.5) / 0.35;
        setLidPose(u, lift);
        if (a.t >= (reduced ? 1.6 : 1.85)) {
          lidAnim[u] = null;
          setLidPose(u, 0);
        }
        changed = true;
      }
      if (ticket.visible && !reduced) {
        ticketBob += dt;
        ticket.position.y = (tp?.y ?? 0) + 0.4 + Math.sin(ticketBob * 1.6) * 0.03;
        changed = true;
      }
      if (particles.update(dt, pxPerMetre)) changed = true;
      return changed;
    },
    dispose() {
      particles.dispose();
      ticket.removeFromParent();
      ticket.traverse((o) => (o as Mesh).geometry?.dispose());
      ticketMat?.dispose();
      ticketTex?.dispose();
    },
  };
  return fx;
}
