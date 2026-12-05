// Rain and wet ground (v6.1 5.3): one LineSegments mesh animated on the GPU and one translucent sheet, both made once at load and
// switched by `visible`, `drawRange` and uniforms, so nothing is added, removed or recompiled while the weather changes.
// Streaks start outside the shop's roof footprint, so no drop falls inside.
import { BufferAttribute, BufferGeometry, DoubleSide, LineSegments, Mesh, MeshBasicMaterial, Object3D, Shape, ShapeGeometry, ShaderMaterial } from 'three';

/** Ground the rain covers and the roofed block it keeps out of (metres, world x and z). */
export const RAIN_AREA = { x0: -34, x1: 34, z0: -28, z1: 38, top: 14 };
export const ROOF = { x0: -13.5, x1: 9.5, z0: -18.5, z1: 0.8 };
export const MAX_RAIN = 1800;

/** Deterministic positions (a small hash, never Math.random) outside the roof footprint. */
export function rainSeeds(n: number): Float32Array {
  const out = new Float32Array(n * 3);
  let s = 0x9e3779b9;
  const next = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
  for (let i = 0; i < n; i++) {
    let x = 0;
    let z = 0;
    do {
      x = RAIN_AREA.x0 + next() * (RAIN_AREA.x1 - RAIN_AREA.x0);
      z = RAIN_AREA.z0 + next() * (RAIN_AREA.z1 - RAIN_AREA.z0);
    } while (x > ROOF.x0 - 1.5 && x < ROOF.x1 + 1.5 && z > ROOF.z0 - 1.5 && z < ROOF.z1 + 1.5); // the lean can carry a drop a little: keep a margin
    out[i * 3] = x;
    out[i * 3 + 1] = next();
    out[i * 3 + 2] = z;
  }
  return out;
}

export interface RainFx {
  readonly object: Object3D;
  /** Applies a look: streak count, lean, wet sheet opacity. */
  set(count: number, slant: number, wet: number): void;
  /** Advances the fall; returns true while drops are visible (the frame must be drawn). */
  update(dtSec: number): boolean;
  dispose(): void;
}

export function createRain(): RainFx {
  const seeds = rainSeeds(MAX_RAIN);
  const pos = new Float32Array(MAX_RAIN * 2 * 3);
  const tip = new Float32Array(MAX_RAIN * 2);
  for (let i = 0; i < MAX_RAIN; i++) {
    for (let k = 0; k < 2; k++) {
      pos.set([seeds[i * 3], seeds[i * 3 + 1], seeds[i * 3 + 2]], (i * 2 + k) * 3);
      tip[i * 2 + k] = k;
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('aTip', new BufferAttribute(tip, 1));
  geo.setDrawRange(0, 0);
  const mat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uSlant: { value: 0 }, uTop: { value: RAIN_AREA.top } },
    vertexShader: `
      attribute float aTip;
      uniform float uTime; uniform float uSlant; uniform float uTop;
      varying float vA;
      void main() {
        float fall = mod(position.y * uTop - uTime * 20.0, uTop);
        float y = fall - aTip * 0.9;
        vec3 p = vec3(position.x + uSlant * (1.0 - fall / uTop) - aTip * uSlant * 0.06, max(y, 0.0), position.z);
        vA = mix(0.55, 0.18, aTip);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `varying float vA; void main() { gl_FragColor = vec4(0.82, 0.9, 1.0, vA); }`,
  });
  const lines = new LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.visible = false;
  lines.renderOrder = 8;

  // wet sheet: the lot and the road, with the roofed block cut out
  const shape = new Shape();
  shape.moveTo(RAIN_AREA.x0, RAIN_AREA.z0);
  shape.lineTo(RAIN_AREA.x1, RAIN_AREA.z0);
  shape.lineTo(RAIN_AREA.x1, RAIN_AREA.z1);
  shape.lineTo(RAIN_AREA.x0, RAIN_AREA.z1);
  const hole = new Shape();
  hole.moveTo(ROOF.x0, ROOF.z0);
  hole.lineTo(ROOF.x0, ROOF.z1);
  hole.lineTo(ROOF.x1, ROOF.z1);
  hole.lineTo(ROOF.x1, ROOF.z0);
  shape.holes.push(hole);
  const sheetGeo = new ShapeGeometry(shape);
  sheetGeo.rotateX(Math.PI / 2); // x,y -> x,z on the ground
  const sheetMat = new MeshBasicMaterial({ color: '#33415C', transparent: true, opacity: 0, depthWrite: false, side: DoubleSide });
  const sheet = new Mesh(sheetGeo, sheetMat);
  sheet.position.y = 0.035;
  sheet.visible = false;
  sheet.renderOrder = 2;

  const root = new Object3D();
  root.name = 'weather_rain';
  root.add(sheet, lines);

  let time = 0;
  let count = 0;
  return {
    object: root,
    set(n, slant, wet) {
      count = Math.max(0, Math.min(MAX_RAIN, Math.round(n)));
      geo.setDrawRange(0, count * 2);
      lines.visible = count > 0;
      mat.uniforms.uSlant.value = slant;
      sheetMat.opacity = wet;
      sheet.visible = wet > 0.002;
    },
    update(dt) {
      if (count === 0) return false;
      time += dt;
      mat.uniforms.uTime.value = time;
      return true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      sheetGeo.dispose();
      sheetMat.dispose();
    },
  };
}
