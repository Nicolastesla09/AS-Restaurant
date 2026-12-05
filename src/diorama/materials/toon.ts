// Shared toon material factory (plan 2.2, 2.3; .agents/rules/diorama-render.md).
// Every scene material comes from here: a MeshToonMaterial with a 3-step gradient map, the colour-atlas texture from
// the glb, and the plan palette for the few flat-colour cases. No ad-hoc MeshStandardMaterial.
import {
  Color,
  DataTexture,
  DoubleSide,
  FrontSide,
  LinearFilter,
  Material,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  RedFormat,
  SRGBColorSpace,
  type Texture,
} from 'three';

/** Plan section 2.3 palette (sRGB hex). */
export const PALETTE = {
  adobe: '#E9C79A',
  terracotta: '#C8643B',
  saigonRed: '#B23A1A',
  jade: '#3E8A6E',
  saguaro: '#5C8F4A',
  skyDusk1: '#F4A261',
  skyDusk2: '#6D4C7D',
  nightInk: '#2B2440',
  lantern: '#FFD27A',
  cream: '#FFF4DE',
} as const;

/** Names of the glTF materials written by tools/blender/common.py make_materials(). */
export const MATERIAL_NAMES = ['M_atlas', 'M_signs', 'M_outline', 'M_glass', 'M_sail', 'M_glow', 'M_neon', 'M_photo', 'M_decal', 'M_brake', 'M_char'] as const;
export type SceneMaterialName = (typeof MATERIAL_NAMES)[number];

/** A 3-step gradient map (shadow, mid, light) for MeshToonMaterial. */
export function createGradientMap(steps: readonly number[] = [96, 176, 255]): DataTexture {
  const data = new Uint8Array(steps);
  const tex = new DataTexture(data, steps.length, 1, RedFormat);
  tex.minFilter = NearestFilter;
  tex.magFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export interface ToonFactory {
  readonly gradientMap: DataTexture;
  /** Shared replacement for a glTF material (by name). `vertexColors` selects the baked-AO variant. */
  materialFor(source: Material, vertexColors: boolean): Material;
  /** Day (0) to night (1): scales the glow of street lights, string lights and vehicle lamps, and boosts the shop lights. */
  setNight(amount: number): void;
  /** Shop lights (awning, sign, window glow and the OPEN neon): off (0) to lit (1), set by Mở cửa. */
  setShopLights(amount: number): void;
  /** The dining-room lanterns' own dimmer (1 = as set by night and the interior view; the closing beat fades it to 0). */
  setLanternLevel(level: number): void;
  /** Gives a mesh its own glow material that follows setShopLights (instead of the shared night glow). */
  shopGlowMaterial(): Material;
  /** Own glow material for the dining-room lanterns: dim by day, lit at night and while the interior view is open. */
  lanternGlowMaterial(): Material;
  /** Interior view amount 0 (overview) to 1 (inside): lights the lanterns even by day. */
  setInterior(amount: number): void;
  /** Independent copy with its own opacity, used by the cutaway nodes. */
  fadeCopy(material: Material): Material;
  /** Names of glTF materials that were not recognised (they fall back to a plain toon material). */
  readonly unknown: ReadonlySet<string>;
  dispose(): void;
}

function mapOf(source: Material): Texture | null {
  return (source as { map?: Texture | null }).map ?? null;
}

function crisp(tex: Texture | null): Texture | null {
  if (!tex) return null;
  tex.colorSpace = SRGBColorSpace;
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createToonFactory(): ToonFactory {
  const gradientMap = createGradientMap();
  const cache = new Map<string, Material>();
  const owned = new Set<Material>();
  const unknown = new Set<string>();
  const glowBase = new Color(PALETTE.lantern);
  const glowMaterials: MeshBasicMaterial[] = [];
  const neonMaterials: MeshBasicMaterial[] = [];
  const shopGlow = new Set<MeshBasicMaterial>();
  const lanternGlow = new Set<MeshBasicMaterial>();
  let interior = 0;
  let night = 0;
  let shop = 1;
  let lanternLevel = 1;
  let lightsDriven = false;
  /** Glow follows the day/night and shop-light state once either has been set; before that the original lit look stays. */
  const applyGlow = () => {
    for (const m of lanternGlow) m.color.copy(glowBase).multiplyScalar((0.28 + 2.6 * Math.max(night, 0.3 * interior)) * lanternLevel);
    if (!lightsDriven) return;
    for (const m of glowMaterials) m.color.copy(glowBase).multiplyScalar(0.28 + 2.6 * night);
    for (const m of shopGlow) m.color.copy(glowBase).multiplyScalar(0.16 + (0.7 + 1.9 * night) * shop);
    for (const m of neonMaterials) m.color.setScalar(0.2 + 0.8 * Math.min(1, shop * (0.7 + 0.3 * night)));
  };

  function make(source: Material, vertexColors: boolean): Material {
    const name = source.name;
    switch (name) {
      case 'M_atlas': {
        return new MeshToonMaterial({ map: crisp(mapOf(source)), gradientMap, vertexColors });
      }
      case 'M_signs': {
        const tex = mapOf(source);
        if (tex) {
          tex.colorSpace = SRGBColorSpace;
          tex.minFilter = LinearFilter;
          tex.generateMipmaps = false;
          tex.needsUpdate = true;
        }
        return new MeshToonMaterial({ map: tex, gradientMap });
      }
      case 'M_outline':
        // Inverted hull: faces are authored flipped, so single-sided back-face culling shows only the rim.
        return new MeshBasicMaterial({ color: new Color(PALETTE.nightInk), side: FrontSide });
      case 'M_glass':
        return new MeshToonMaterial({ color: new Color(PALETTE.jade).lerp(new Color(PALETTE.cream), 0.75), gradientMap, transparent: true, opacity: 0.35, depthWrite: false });
      case 'M_sail':
        // Shade sail: Saigon-red tinted fabric, partly translucent so the tables below stay readable.
        return new MeshToonMaterial({ color: new Color(PALETTE.saigonRed).lerp(new Color(PALETTE.cream), 0.35), gradientMap, transparent: true, opacity: 0.55, depthWrite: false, side: DoubleSide });
      case 'M_decal': {
        // Painted ground lettering: RGBA atlas, alpha-tested so it never sorts against the lane asphalt.
        const tex = mapOf(source);
        if (tex) {
          tex.colorSpace = SRGBColorSpace;
          tex.minFilter = LinearFilter;
          tex.generateMipmaps = false;
          tex.needsUpdate = true;
        }
        return new MeshToonMaterial({ map: tex, gradientMap, alphaTest: 0.5, transparent: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      }
      case 'M_glow': {
        const m = new MeshBasicMaterial({ color: glowBase.clone().multiplyScalar(0.85) });
        glowMaterials.push(m);
        return m;
      }
      case 'M_neon': {
        const m = new MeshBasicMaterial({ map: mapOf(source), color: new Color(0.55, 0.55, 0.55) });
        if (m.map) m.map.colorSpace = SRGBColorSpace;
        neonMaterials.push(m);
        return m;
      }
      case 'M_brake': {
        // Vehicle tail lamps: dark red until the app swaps in the lit variant (the fleet keeps both).
        const m = new MeshBasicMaterial({ color: new Color(PALETTE.saigonRed).multiplyScalar(0.55) });
        return m;
      }
      case 'M_char':
        return new MeshToonMaterial({ map: crisp(mapOf(source)), gradientMap, alphaTest: 0.5 });
      case 'M_photo':
        return new MeshToonMaterial({ color: new Color(PALETTE.cream), gradientMap });
      default: {
        unknown.add(name || '(unnamed)');
        const color = (source as { color?: Color }).color?.clone() ?? new Color(PALETTE.cream);
        return new MeshToonMaterial({ color, map: mapOf(source), gradientMap, vertexColors });
      }
    }
  }

  return {
    gradientMap,
    unknown,
    materialFor(source, vertexColors) {
      const key = `${source.name}|${vertexColors ? 'vc' : 'plain'}`;
      let m = cache.get(key);
      if (!m) {
        m = make(source, vertexColors);
        m.name = source.name;
        cache.set(key, m);
        owned.add(m);
      }
      return m;
    },
    setNight(amount) {
      night = Math.min(1, Math.max(0, amount));
      lightsDriven = true;
      applyGlow();
    },
    setLanternLevel(level) {
      lanternLevel = Math.min(1, Math.max(0, level));
      applyGlow();
    },
    setShopLights(amount) {
      shop = Math.min(1, Math.max(0, amount));
      lightsDriven = true;
      applyGlow();
    },
    lanternGlowMaterial() {
      const m = new MeshBasicMaterial({ color: glowBase.clone().multiplyScalar(0.85) });
      lanternGlow.add(m);
      owned.add(m);
      applyGlow();
      return m;
    },
    setInterior(amount) {
      interior = Math.min(1, Math.max(0, amount));
      applyGlow();
    },
    shopGlowMaterial() {
      const m = new MeshBasicMaterial({ color: glowBase.clone().multiplyScalar(0.85) });
      shopGlow.add(m);
      owned.add(m);
      return m;
    },
    fadeCopy(material) {
      const copy = material.clone();
      copy.transparent = true;
      if (shopGlow.has(material as MeshBasicMaterial)) shopGlow.add(copy as MeshBasicMaterial);
      owned.add(copy);
      return copy;
    },
    dispose() {
      for (const m of owned) {
        const map = (m as { map?: Texture | null }).map;
        map?.dispose();
        m.dispose();
      }
      owned.clear();
      cache.clear();
      glowMaterials.length = 0;
      neonMaterials.length = 0;
      shopGlow.clear();
      lanternGlow.clear();
      gradientMap.dispose();
    },
  };
}
