// The place names over the city (v7) as one mesh: a quad per name that always faces the camera, sized as a fixed share of the screen
// (so it reads at the city view and on a phone), one text atlas, one draw call. Which names show is decided by places.ts.
import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, LinearFilter, Mesh, ShaderMaterial, SRGBColorSpace } from 'three';
import { HEIGHT_SCALE } from './osmCityGeo.ts';
import { labelAspect, labelHeightM, visiblePlaces, type Place, type PlaceTier, type PlaceView } from './places.ts';

const ROW = 64;
const WIDTH = 640;
const PITCH = (50 * Math.PI) / 180;

export interface PlaceLabels {
  readonly mesh: Mesh;
  /** Shows the names that fit this view (a few microseconds; call when the camera moved). */
  update(view: PlaceView, tier: PlaceTier): number;
  /** Names showing now (for tests and the perf table). */
  shown(): string[];
  dispose(): void;
}

function atlas(places: readonly Place[]): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = WIDTH;
  c.height = ROW * Math.max(1, places.length);
  const g = c.getContext('2d');
  if (!g) return null;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  places.forEach((p, i) => {
    const y = i * ROW;
    const cellW = Math.min(WIDTH, Math.round(ROW * labelAspect(p.n)));
    const x = (WIDTH - cellW) / 2 + 6;
    const w = cellW - 12;
    g.fillStyle = p.t === 1 ? 'rgba(43,36,64,0.9)' : 'rgba(43,36,64,0.78)';
    const r = 20;
    g.beginPath();
    g.moveTo(x + r, y + 6);
    g.arcTo(x + w, y + 6, x + w, y + ROW - 6, r);
    g.arcTo(x + w, y + ROW - 6, x, y + ROW - 6, r);
    g.arcTo(x, y + ROW - 6, x, y + 6, r);
    g.arcTo(x, y + 6, x + w, y + 6, r);
    g.closePath();
    g.fill();
    g.fillStyle = '#FFF4DE';
    let size = 34;
    g.font = `800 ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
    while (g.measureText(p.n).width > w - 18 && size > 14) {
      size -= 2;
      g.font = `800 ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
    }
    g.fillText(p.n, WIDTH / 2, y + ROW / 2 + 1);
  });
  return c;
}

export function createPlaceLabels(places: readonly Place[]): PlaceLabels {
  const n = places.length;
  const pos = new Float32Array(n * 4 * 3); // anchor of each corner (the roof of the building)
  const corner = new Float32Array(n * 4 * 3); // x, y: the corner in label units (x scaled by the aspect), z: the aspect
  const uv = new Float32Array(n * 4 * 2);
  const show = new Float32Array(n * 4);
  const idx: number[] = [];
  places.forEach((p, i) => {
    const asp = labelAspect(p.n);
    const roof = Math.max(0, p.h * HEIGHT_SCALE);
    const v0 = 1 - (i + 1) / n;
    const v1 = 1 - i / n;
    const wFrac = Math.min(WIDTH, Math.round(ROW * asp)) / WIDTH;
    const u0 = 0.5 - wFrac / 2;
    const u1 = 0.5 + wFrac / 2;
    const cs: Array<[number, number, number, number]> = [
      [-0.5, 0, u0, v0],
      [0.5, 0, u1, v0],
      [0.5, 1, u1, v1],
      [-0.5, 1, u0, v1],
    ];
    cs.forEach(([cx, cy, u, v], k) => {
      const o = (i * 4 + k) * 3;
      pos.set([p.x, roof + 3, p.z], o);
      corner.set([cx, cy, wFrac * WIDTH / ROW], o);
      uv.set([u, v], (i * 4 + k) * 2);
    });
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('aCorner', new BufferAttribute(corner, 3));
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  geo.setAttribute('aShow', new BufferAttribute(show, 1));
  geo.setIndex(idx);
  geo.boundingSphere = null;
  const cv = atlas(places);
  const tex = cv ? new CanvasTexture(cv) : null;
  if (tex) {
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearFilter;
    tex.generateMipmaps = false;
  }
  const mat = new ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { uMap: { value: tex }, uH: { value: 10 }, uUp: { value: [0, Math.cos(PITCH), -Math.sin(PITCH)] }, uHasMap: { value: tex ? 1 : 0 } },
    vertexShader: `
      attribute vec3 aCorner; attribute float aShow;
      uniform float uH; uniform vec3 uUp;
      varying vec2 vUv; varying float vShow;
      void main() {
        vUv = uv; vShow = aShow;
        vec3 right = vec3(1.0, 0.0, 0.0);
        vec3 p = position + right * (aCorner.x * aCorner.z * uH) + uUp * (aCorner.y * uH);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uMap; uniform float uHasMap;
      varying vec2 vUv; varying float vShow;
      void main() {
        if (vShow < 0.5) discard;
        vec4 c = uHasMap > 0.5 ? texture2D(uMap, vUv) : vec4(0.17, 0.14, 0.25, 0.9);
        if (c.a < 0.02) discard;
        gl_FragColor = vec4(c.rgb, c.a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geo, mat);
  mesh.name = 'osm_place_names';
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.visible = false;
  let shownNames: string[] = [];
  let sig = '';
  return {
    mesh,
    update(view, tier) {
      const vis = visiblePlaces(places, view, tier);
      const key = `${vis.join(',')}|${labelHeightM(view).toFixed(2)}`;
      if (key === sig) return vis.length;
      sig = key;
      show.fill(0);
      for (const i of vis) show.fill(1, i * 4, i * 4 + 4);
      (geo.getAttribute('aShow') as BufferAttribute).needsUpdate = true;
      mat.uniforms.uH.value = labelHeightM(view);
      shownNames = vis.map((i) => places[i].n);
      mesh.visible = vis.length > 0;
      return vis.length;
    },
    shown: () => shownNames,
    dispose() {
      geo.dispose();
      mat.dispose();
      tex?.dispose();
    },
  };
}
