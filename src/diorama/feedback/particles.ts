// Steam, sizzle and mister particles (spec/tasks/M6.md step 6): one pooled THREE.Points object (a single draw call).
// Positions are advanced on the CPU for a few dozen points; the GPU draws them as soft discs. With reduced motion nothing
// moves: active emitters show a static sprite (a few fixed puffs) and bursts show as a short static puff.
import { BufferAttribute, BufferGeometry, Color, NormalBlending, Points, ShaderMaterial, type Object3D } from 'three';
import type { VisualRng } from '../visualRng.ts';

export type ParticleKind = 'steam' | 'sizzle' | 'mist';

interface KindSpec {
  color: string;
  life: [number, number];
  size: [number, number];
  /** m/s upward, sideways spread. */
  rise: [number, number];
  spread: number;
  alpha: number;
  grow: number;
}

const SPECS: Record<ParticleKind, KindSpec> = {
  steam: { color: '#FFFFFF', life: [1.6, 2.6], size: [0.35, 0.55], rise: [0.7, 1.1], spread: 0.25, alpha: 0.7, grow: 1.9 },
  sizzle: { color: '#FFD27A', life: [0.35, 0.7], size: [0.12, 0.2], rise: [0.5, 1.4], spread: 0.55, alpha: 0.95, grow: 0.5 },
  mist: { color: '#BFE6F2', life: [0.9, 1.5], size: [0.16, 0.28], rise: [-1.1, -0.5], spread: 0.18, alpha: 0.6, grow: 1.5 },
};

export const POOL_SIZE = 192;

export interface Emitter {
  id: string;
  kind: ParticleKind;
  pos: { x: number; y: number; z: number };
  /** Particles per second while on. */
  rate: number;
  on: boolean;
  carry: number;
}

export interface Particles {
  readonly object: Object3D;
  /** Continuous emitter; call again with the same id to move or switch it. */
  setEmitter(id: string, kind: ParticleKind, pos: { x: number; y: number; z: number }, rate: number, on: boolean): void;
  /** One-off puff (the lid lift). */
  burst(kind: ParticleKind, pos: { x: number; y: number; z: number }, count: number): void;
  setReduced(reduced: boolean): void;
  /** `pxPerMetre` converts world size to point size in device pixels. Returns true while anything is alive. */
  update(dt: number, pxPerMetre: number): boolean;
  readonly alive: number;
  dispose(): void;
}

const VERT = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
varying float vAlpha;
varying vec3 vColor;
uniform float uScale;
void main() {
  vAlpha = aAlpha;
  vColor = aColor;
  gl_PointSize = max(aSize * uScale, 1.0) * step(0.001, aAlpha);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAG = /* glsl */ `
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  float a = (1.0 - smoothstep(0.55, 1.0, r)) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
}`;

export function createParticles(rng: VisualRng, reducedStart = false): Particles {
  const geo = new BufferGeometry();
  const pos = new Float32Array(POOL_SIZE * 3);
  const size = new Float32Array(POOL_SIZE);
  const alpha = new Float32Array(POOL_SIZE);
  const col = new Float32Array(POOL_SIZE * 3);
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new BufferAttribute(size, 1));
  geo.setAttribute('aAlpha', new BufferAttribute(alpha, 1));
  geo.setAttribute('aColor', new BufferAttribute(col, 3));
  const material = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uScale: { value: 20 } }, transparent: true, depthWrite: false, blending: NormalBlending });
  const points = new Points(geo, material);
  points.name = 'Particles';
  points.frustumCulled = false;
  points.renderOrder = 15;

  // pool state (struct of arrays)
  const vel = new Float32Array(POOL_SIZE * 3);
  const age = new Float32Array(POOL_SIZE).fill(1e9);
  const life = new Float32Array(POOL_SIZE).fill(1);
  const spec = new Array<ParticleKind>(POOL_SIZE).fill('steam');
  const size0 = new Float32Array(POOL_SIZE);
  let next = 0;
  let reduced = reducedStart;
  const emitters = new Map<string, Emitter>();
  /** Reduced motion: static puffs that stand for a burst, with the time they disappear. */
  const staticBursts: Array<{ kind: ParticleKind; pos: { x: number; y: number; z: number }; left: number }> = [];
  let aliveCount = 0;
  const tmpColor = new Color();

  const spawn = (kind: ParticleKind, p: { x: number; y: number; z: number }, speedBoost = 1) => {
    const i = next;
    next = (next + 1) % POOL_SIZE;
    const s = SPECS[kind];
    pos[i * 3] = p.x + rng.range(-0.1, 0.1);
    pos[i * 3 + 1] = p.y;
    pos[i * 3 + 2] = p.z + rng.range(-0.1, 0.1);
    vel[i * 3] = rng.range(-s.spread, s.spread) * speedBoost;
    vel[i * 3 + 1] = rng.range(s.rise[0], s.rise[1]) * speedBoost;
    vel[i * 3 + 2] = rng.range(-s.spread, s.spread) * speedBoost;
    life[i] = rng.range(s.life[0], s.life[1]);
    age[i] = 0;
    size0[i] = rng.range(s.size[0], s.size[1]);
    spec[i] = kind;
    tmpColor.set(s.color);
    col[i * 3] = tmpColor.r;
    col[i * 3 + 1] = tmpColor.g;
    col[i * 3 + 2] = tmpColor.b;
  };

  const clearAll = () => {
    age.fill(1e9);
    alpha.fill(0);
  };

  const writeStatic = () => {
    // fixed arrangement: three puffs above every active emitter, plus the static bursts
    clearAll();
    let i = 0;
    const put = (kind: ParticleKind, p: { x: number; y: number; z: number }, k: number, scale: number) => {
      if (i >= POOL_SIZE) return;
      const s = SPECS[kind];
      pos[i * 3] = p.x + (k - 1) * 0.18;
      pos[i * 3 + 1] = p.y + 0.25 + k * 0.32;
      pos[i * 3 + 2] = p.z + (k === 1 ? 0.08 : -0.06);
      size[i] = s.size[1] * (0.9 + 0.35 * k) * scale;
      alpha[i] = s.alpha * (0.85 - 0.18 * k);
      tmpColor.set(s.color);
      col[i * 3] = tmpColor.r;
      col[i * 3 + 1] = tmpColor.g;
      col[i * 3 + 2] = tmpColor.b;
      i++;
    };
    for (const e of emitters.values()) if (e.on && e.kind !== 'sizzle') for (let k = 0; k < 3; k++) put(e.kind, e.pos, k, 1);
    for (const b of staticBursts) for (let k = 0; k < 3; k++) put(b.kind, b.pos, k, 1.5);
    aliveCount = i;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
    geo.attributes.aAlpha.needsUpdate = true;
    geo.attributes.aColor.needsUpdate = true;
  };

  const api: Particles = {
    object: points,
    get alive() {
      return aliveCount;
    },
    setEmitter(id, kind, p, rate, on) {
      const e = emitters.get(id);
      if (e) {
        e.kind = kind;
        e.pos = p;
        e.rate = rate;
        e.on = on;
      } else emitters.set(id, { id, kind, pos: p, rate, on, carry: 0 });
      if (reduced) writeStatic();
    },
    burst(kind, p, count) {
      if (reduced) {
        staticBursts.push({ kind, pos: p, left: 1.6 });
        writeStatic();
        return;
      }
      for (let n = 0; n < count; n++) spawn(kind, p, 1.7);
    },
    setReduced(r) {
      if (r === reduced) return;
      reduced = r;
      clearAll();
      if (reduced) writeStatic();
      else {
        staticBursts.length = 0;
        aliveCount = 0;
      }
    },
    update(dt, pxPerMetre) {
      material.uniforms.uScale.value = pxPerMetre;
      if (reduced) {
        let changed = false;
        for (let k = staticBursts.length - 1; k >= 0; k--) {
          staticBursts[k].left -= dt;
          if (staticBursts[k].left <= 0) {
            staticBursts.splice(k, 1);
            changed = true;
          }
        }
        if (changed) writeStatic();
        return false;
      }
      for (const e of emitters.values()) {
        if (!e.on) continue;
        e.carry += e.rate * dt;
        while (e.carry >= 1) {
          e.carry -= 1;
          spawn(e.kind, e.pos);
        }
      }
      let live = 0;
      for (let i = 0; i < POOL_SIZE; i++) {
        if (age[i] >= life[i]) {
          alpha[i] = 0;
          continue;
        }
        age[i] += dt;
        const t = Math.min(1, age[i] / life[i]);
        const s = SPECS[spec[i]];
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        size[i] = size0[i] * (1 + (s.grow - 1) * t);
        // fade in quickly, out slowly
        alpha[i] = s.alpha * Math.min(1, t * 8) * (1 - t);
        live++;
      }
      aliveCount = live;
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aSize.needsUpdate = true;
      geo.attributes.aAlpha.needsUpdate = true;
      geo.attributes.aColor.needsUpdate = true;
      return live > 0;
    },
    dispose() {
      points.removeFromParent();
      geo.dispose();
      material.dispose();
    },
  };
  if (reduced) writeStatic();
  return api;
}
