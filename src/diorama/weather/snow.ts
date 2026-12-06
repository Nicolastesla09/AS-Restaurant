// Snow (v7): one Points mesh animated on the GPU (flakes drift down with a slow sway) and one translucent white sheet for the
// ground cover. Made once at load and switched with drawRange and uniforms, like the rain, so nothing is added or recompiled.
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Points, Shape, ShapeGeometry, ShaderMaterial } from 'three';
import { RAIN_AREA, ROOF, rainSeeds } from './rain.ts';

import { SNOW_FLAKE_CAP } from './look.ts';
export const MAX_SNOW = SNOW_FLAKE_CAP;
/** The patio floor (metres, world x and z) and the height of its top. */
const PATIO = { x0: -24, x1: 6, z0: 1.5, z1: 16.5, y: 0.2 };

export interface SnowFx {
  readonly object: Object3D;
  /** Flake count and the cover opacity (0..1) of the white sheet. */
  set(count: number, cover: number): void;
  /** Advances the fall; true while flakes are visible. */
  update(dtSec: number): boolean;
  dispose(): void;
}

export function createSnow(): SnowFx {
  const seeds = rainSeeds(MAX_SNOW);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(seeds, 3));
  geo.setDrawRange(0, 0);
  const mat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uTop: { value: RAIN_AREA.top }, uSize: { value: 9 } },
    vertexShader: `
      uniform float uTime; uniform float uTop; uniform float uSize;
      varying float vA;
      void main() {
        float fall = mod(position.y * uTop - uTime * 1.6, uTop);
        float sway = sin(uTime * 0.9 + position.x * 1.7 + position.z) * 0.6;
        vec3 p = vec3(position.x + sway, fall, position.z + cos(uTime * 0.7 + position.z) * 0.4);
        vA = 0.55 + 0.35 * fract(position.x * 7.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * (0.7 + 0.6 * fract(position.z * 3.0));
        gl_Position = projectionMatrix * mv;
      }`,
    // a white core with a cool grey-blue rim: on the pale sand and on the white cover a pure white flake would vanish
    fragmentShader: `varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float core = smoothstep(0.7, 0.3, r); float a = smoothstep(1.0, 0.72, r); gl_FragColor = vec4(mix(vec3(0.62, 0.72, 0.88), vec3(1.0), core), a * (0.7 + 0.3 * vA)); }`,
  });
  const points = new Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  points.renderOrder = 8;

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
  sheetGeo.rotateX(Math.PI / 2);
  const sheetMat = new MeshBasicMaterial({ color: '#F4F8FF', transparent: true, opacity: 0, depthWrite: false, side: DoubleSide });
  const sheet = new Mesh(sheetGeo, sheetMat);
  sheet.position.y = 0.045;
  sheet.visible = false;
  sheet.renderOrder = 2;

  // the patio floor stands above the lot: its own sheet (the tables and the shade sail keep their colours, the floor goes white)
  const patioGeo = new PlaneGeometry(PATIO.x1 - PATIO.x0, PATIO.z1 - PATIO.z0).rotateX(-Math.PI / 2);
  const patioMat = new MeshBasicMaterial({ color: '#F4F8FF', transparent: true, opacity: 0, depthWrite: false });
  const patio = new Mesh(patioGeo, patioMat);
  patio.position.set((PATIO.x0 + PATIO.x1) / 2, PATIO.y, (PATIO.z0 + PATIO.z1) / 2);
  patio.visible = false;
  patio.renderOrder = 3;

  const root = new Object3D();
  root.name = 'weather_snow';
  root.add(sheet, patio, points);
  let time = 0;
  let count = 0;
  return {
    object: root,
    set(n, cover) {
      count = Math.max(0, Math.min(MAX_SNOW, Math.round(n)));
      geo.setDrawRange(0, count);
      points.visible = count > 0;
      sheetMat.opacity = cover * 0.78;
      sheet.visible = cover > 0.01;
      patioMat.opacity = cover * 0.6;
      patio.visible = cover > 0.01;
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
      patioGeo.dispose();
      patioMat.dispose();
    },
  };
}
