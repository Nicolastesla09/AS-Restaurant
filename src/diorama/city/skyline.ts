// Downtown skyline LOD: the tallest OpenStreetMap towers as plain prisms in ONE mesh (one draw call, a few hundred triangles), standing
// behind the mountain ridge so their tops rise above it. One small shader paints everything: the facade colour, a procedural window grid
// (lit at night), the sun's brightness, and a distance haze toward the sky's horizon colour, so it reads as far away and follows the
// time of day and the weather's sky tint. Static, no shadows, frustum-culled; off on Battery saver.
// Data (c) OpenStreetMap contributors, ODbL 1.0.
import { Box3, BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial, Vector3 } from 'three';
import { buildSkyline, type SkylineGeo, type SkylinePlacement } from './skylineGeo.ts';
import type { DowntownDoc, DowntownPlacement } from './downtownGeo.ts';

const VERT = /* glsl */ `
attribute vec3 color;
varying vec3 vColor;
varying vec3 vNormal;
varying vec2 vUv;
void main() {
  vColor = color;
  vNormal = normal;
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform vec3 uHaze;
uniform float uHazeAmount;
uniform float uDay;
uniform float uNight;
uniform vec3 uSunDir;
varying vec3 vColor;
varying vec3 vNormal;
varying vec2 vUv;
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
void main() {
  vec3 n = normalize(vNormal);
  float wall = 1.0 - step(0.5, n.y); // walls carry (metres along, metres up); roofs and crowns' lids are flat
  // window grid: 1.7 m by 1.15 m cells, the glass inset in each cell
  vec2 cell = vUv / vec2(1.7, 1.15);
  vec2 id = floor(cell);
  vec2 f = fract(cell);
  vec2 aa = fwidth(cell) * 0.75;
  float gx = smoothstep(0.16, 0.16 + aa.x, f.x) * (1.0 - smoothstep(0.84 - aa.x, 0.84, f.x));
  float gy = smoothstep(0.2, 0.2 + aa.y, f.y) * (1.0 - smoothstep(0.8 - aa.y, 0.8, f.y));
  float glass = gx * gy * wall;
  float r = hash(id);
  float lit = step(0.58, r) * glass; // about four in ten windows are lit at night
  // day: sun and sky lighting of a flat-shaded prism, the glass a little darker than the wall
  float lam = clamp(dot(n, normalize(uSunDir)) * 0.5 + 0.5, 0.0, 1.0);
  float shade = mix(0.34, 0.42 + 0.5 * lam, uDay);
  vec3 col = vColor * shade;
  col = mix(col, col * vec3(0.62, 0.72, 0.82), glass * 0.65);
  // night: the walls sink toward the sky, the lit windows glow
  col = mix(col, uHaze * 0.55, uNight * 0.35);
  col = mix(col, vec3(1.0, 0.72, 0.36) * (0.85 + 0.5 * hash(id + 7.0)), lit * uNight);
  // distance haze (the windows keep a little of their glow through it)
  float haze = uHazeAmount * (1.0 - lit * uNight * 0.7);
  col = mix(col, uHaze, haze);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface SkylineFx {
  readonly object: Mesh;
  /** On/off by quality tier (off on Battery saver). */
  setEnabled(on: boolean): void;
  /** Hidden while the detailed block is shown (they never double up). */
  setSuppressed(on: boolean): void;
  /** Night amount 0..1: the lit windows come on. */
  setNight(amount: number): void;
  /** The sky's look now: its horizon colour (weather tint included) and how bright the day is. */
  setSky(horizon: string, daylight: number, sunDir: readonly [number, number, number]): void;
  /** World box of the towers (for the "on screen" test that drives the credit). */
  box(): Box3;
  /** True when the mesh is drawn (enabled and not suppressed). */
  readonly shown: boolean;
  /** True while the tier allows the skyline (it may still be suppressed at the Downtown view). */
  readonly enabled: boolean;
  stats(): { towers: number; triangles: number };
  /** Draw calls the skyline adds while it is in view. */
  drawCalls(): number;
  dispose(): void;
}

export function createSkyline(doc: DowntownDoc, placement: DowntownPlacement, sk: SkylinePlacement & { haze: number }): SkylineFx {
  const geo: SkylineGeo = buildSkyline(doc, placement, sk);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(geo.mesh.pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(geo.mesh.nor), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(geo.mesh.col), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(geo.mesh.uv), 2));
  g.setIndex(new BufferAttribute(new Uint16Array(geo.mesh.idx), 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  const mat = new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uHaze: { value: new Color('#F6E3C2') },
      uHazeAmount: { value: sk.haze },
      uDay: { value: 1 },
      uNight: { value: 0 },
      uSunDir: { value: new Vector3(0.4, 0.8, 0.4) },
    },
  });
  const mesh = new Mesh(g, mat);
  mesh.name = 'downtown_skyline';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  const worldBox = g.boundingBox!.clone();
  let enabled = true;
  let suppressed = false;
  let night = 0;
  const apply = () => {
    mesh.visible = enabled && !suppressed;
  };
  apply();
  return {
    object: mesh,
    setEnabled(on) {
      enabled = on;
      apply();
    },
    setSuppressed(on) {
      suppressed = on;
      apply();
    },
    setNight(amount) {
      const a = Math.max(0, Math.min(1, amount));
      if (Math.abs(a - night) < 0.01) return;
      night = a;
      mat.uniforms.uNight.value = a;
    },
    setSky(horizon, daylight, sunDir) {
      (mat.uniforms.uHaze.value as Color).set(horizon);
      mat.uniforms.uDay.value = Math.max(0, Math.min(1, daylight));
      (mat.uniforms.uSunDir.value as Vector3).set(sunDir[0], Math.max(0.15, sunDir[1]), sunDir[2]);
    },
    box: () => worldBox.clone(),
    get shown() {
      return mesh.visible;
    },
    get enabled() {
      return enabled;
    },
    stats: () => ({ towers: geo.towers, triangles: geo.triangles }),
    drawCalls: () => (mesh.visible ? 1 : 0),
    dispose() {
      g.dispose();
      mat.dispose();
    },
  };
}
