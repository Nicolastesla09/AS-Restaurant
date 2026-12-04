// Post-processing (plan 2.2, 9.1, 9.4; spec/tasks/M8.md step 1) with pmndrs/postprocessing and N8AO.
// One EffectComposer is created once; the quality tier only switches passes on or off and changes their settings,
// so the renderer is never recreated. Chain: RenderPass, N8AO (Medium/High), bloom (night emissives only), tilt-shift
// (High, off in reduced motion), vignette plus a gentle warm grade, then FXAA (Medium) or SMAA (High). A disabled pass is
// skipped by the composer, not zeroed. The Low and Battery saver tiers skip the composer entirely (direct render, MSAA).
import { BlendFunction, BloomEffect, Effect, EffectComposer, EffectPass, FXAAEffect, KernelSize, RenderPass, SMAAEffect, SMAAPreset, TiltShiftEffect, VignetteEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { HalfFloatType, Uniform, type Camera, type Scene, type WebGLRenderer } from 'three';
import type { QualitySettings } from './quality.ts';

/** What runs for a tier, the night amount and the motion preference. Pure, so it is unit-tested. */
export interface PostPlan {
  /** False on the Low and Battery saver tiers: the scene is drawn straight to the screen. */
  enabled: boolean;
  ao: 'off' | 'low' | 'medium';
  bloom: boolean;
  /** Bloom strength follows the night amount (zero by day). */
  bloomIntensity: number;
  tiltShift: boolean;
  smaa: boolean;
  fxaa: boolean;
  grade: boolean;
}

/** Night amount below this switches the bloom pass off completely (it costs a mip chain). */
export const BLOOM_MIN_NIGHT = 0.04;

export function postPlan(q: Pick<QualitySettings, 'post' | 'ao' | 'bloomAtNight' | 'tiltShift' | 'aa'>, night: number, reducedMotion: boolean): PostPlan {
  const enabled = q.post;
  const n = Math.min(1, Math.max(0, night));
  const bloom = enabled && q.bloomAtNight && n >= BLOOM_MIN_NIGHT;
  return {
    enabled,
    ao: enabled ? q.ao : 'off',
    bloom,
    bloomIntensity: bloom ? 0.5 + 1.4 * n : 0,
    tiltShift: enabled && q.tiltShift && !reducedMotion,
    smaa: enabled && q.aa === 'smaa',
    fxaa: enabled && q.aa === 'fxaa',
    grade: enabled,
  };
}

const GRADE_FRAGMENT = /* glsl */ `
uniform float warmth;
uniform float saturation;
uniform vec3 shadowTint;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, saturation);
  c *= vec3(1.0 + warmth, 1.0 + warmth * 0.35, 1.0 - warmth * 0.8);
  c = mix(c, shadowTint, (1.0 - smoothstep(0.0, 0.18, l)) * 0.10);
  outputColor = vec4(c, inputColor.a);
}
`;

/** Slightly saturated, slightly warm, shadows lifted toward the plan's Night ink (plan 2.2 "slightly saturated colors"). */
class WarmGradeEffect extends Effect {
  constructor() {
    super('WarmGradeEffect', GRADE_FRAGMENT, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([
        ['warmth', new Uniform(0.045)],
        ['saturation', new Uniform(1.1)],
        ['shadowTint', new Uniform([0.024, 0.017, 0.05])],
      ]),
    });
  }
}

export interface Post {
  readonly plan: PostPlan;
  /** True while the composer draws the frame (otherwise the caller renders directly). */
  readonly enabled: boolean;
  /** Re-applies tier, night amount and motion preference. Cheap: only toggles passes and a few numbers. */
  apply(q: QualitySettings, night: number, reducedMotion: boolean): void;
  setSize(width: number, height: number): void;
  /** Triangles drawn by the colour pass (the RenderPass) of the last frame; the AO pass draws the scene again for depth and normals. */
  readonly colourTriangles: number;
  /** Points every pass at another camera (the interior view is perspective, the overview orthographic). */
  setCamera(camera: Camera): void;
  /** Switches the tilt-shift blur off while the follow camera is up (it blurs the top and bottom of a third-person view). */
  suppressTilt(on: boolean): void;
  render(dtSeconds: number): void;
  /** The passes by name, so tools/perf can switch them off one at a time and see what each costs (never used by the app). */
  readonly passes: Readonly<Record<string, { enabled: boolean }>>;
  dispose(): void;
}

export function createPost(renderer: WebGLRenderer, scene: Scene, camera: Camera, width: number, height: number): Post {
  const composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType, multisampling: 0 });
  const renderPass = new RenderPass(scene, camera);
  const ao = new N8AOPostPass(scene, camera, width, height);
  ao.configuration.gammaCorrection = false; // the effect passes after it convert to the output colour space
  ao.configuration.aoRadius = 1.4;
  ao.configuration.distanceFalloff = 1.0;
  ao.configuration.intensity = 2.6;
  ao.configuration.color.set('#2B2440'); // Night ink: occlusion tints toward the plan palette instead of grey
  const bloom = new BloomEffect({ luminanceThreshold: 1.05, luminanceSmoothing: 0.25, mipmapBlur: true, intensity: 1, radius: 0.7, levels: 6 });
  const tilt = new TiltShiftEffect({ offset: 0, rotation: 0, focusArea: 0.8, feather: 0.3, kernelSize: KernelSize.SMALL, resolutionScale: 0.5 });
  const vignette = new VignetteEffect({ offset: 0.38, darkness: 0.42 });
  const grade = new WarmGradeEffect();
  const bloomPass = new EffectPass(camera, bloom);
  const tiltPass = new EffectPass(camera, tilt);
  const gradePass = new EffectPass(camera, grade, vignette);
  const smaaPass = new EffectPass(camera, new SMAAEffect({ preset: SMAAPreset.MEDIUM }));
  const fxaaPass = new EffectPass(camera, new FXAAEffect());
  let colourTriangles = 0;
  const drawColour = renderPass.render.bind(renderPass) as (...a: unknown[]) => void;
  (renderPass as unknown as { render: (...a: unknown[]) => void }).render = (...a) => {
    const before = renderer.info.render.triangles;
    drawColour(...a);
    colourTriangles = renderer.info.render.triangles - before;
  };
  composer.addPass(renderPass);
  composer.addPass(ao);
  composer.addPass(bloomPass);
  composer.addPass(tiltPass);
  composer.addPass(gradePass);
  composer.addPass(fxaaPass);
  composer.addPass(smaaPass);
  composer.setSize(width, height, false);

  /** The composer draws to the screen from the pass flagged `renderToScreen`, which addPass sets on the last one in the list: with
   *  the last passes switched on and off per tier, flag the last enabled one instead. */
  const flagScreenPass = () => {
    let last: (typeof composer.passes)[number] | null = null;
    for (const pass of composer.passes) {
      pass.renderToScreen = false;
      if (pass.enabled) last = pass;
    }
    if (last) last.renderToScreen = true;
  };
  // The composer's buffers are only resized while it draws (the Low and Battery saver tiers never touch it).
  let size: [number, number] = [width, height];
  let sizeDirty = false;
  const syncSize = () => {
    if (!sizeDirty) return;
    sizeDirty = false;
    composer.setSize(size[0], size[1], false);
  };
  let plan: PostPlan = postPlan({ post: false, ao: 'off', bloomAtNight: false, tiltShift: false, aa: 'none' }, 0, false);
  let aoMode: 'off' | 'low' | 'medium' = 'off';
  let tiltSuppressed = false;
  const apply: Post['apply'] = (q, night, reducedMotion) => {
    plan = postPlan(q, night, reducedMotion);
    ao.enabled = plan.ao !== 'off';
    if (plan.ao !== aoMode && plan.ao !== 'off') {
      aoMode = plan.ao;
      // Medium tier: low sample count at half resolution; High tier: the Medium preset at full resolution
      ao.setQualityMode(plan.ao === 'low' ? 'Low' : 'Medium');
      ao.configuration.halfRes = plan.ao === 'low';
    }
    bloomPass.enabled = plan.bloom;
    bloom.intensity = plan.bloomIntensity;
    tiltPass.enabled = plan.tiltShift && !tiltSuppressed;
    smaaPass.enabled = plan.smaa;
    fxaaPass.enabled = plan.fxaa;
    gradePass.enabled = plan.grade;
    flagScreenPass();
    if (plan.enabled) syncSize();
  };
  apply({ post: false, ao: 'off', bloomAtNight: false, tiltShift: false, aa: 'none' } as QualitySettings, 0, false);

  return {
    get plan() {
      return plan;
    },
    get enabled() {
      return plan.enabled;
    },
    apply,
    get colourTriangles() {
      return colourTriangles;
    },
    setSize(w, h) {
      size = [w, h];
      sizeDirty = true;
      if (plan.enabled) syncSize();
    },
    suppressTilt(on) {
      tiltSuppressed = on;
      tiltPass.enabled = plan.tiltShift && !on;
    },
    setCamera(cam) {
      if (ao.camera === cam) return;
      for (const pass of composer.passes) if (pass !== ao) (pass as unknown as { mainCamera: Camera }).mainCamera = cam;
      ao.camera = cam;
      // N8AO bakes an orthographic flag into its shaders: rebuild them for the new projection
      const depth = ao.configuration.depthBufferType;
      ao.configureAOPass(depth, cam.type === 'OrthographicCamera');
      ao.configureDenoisePass(depth, cam.type === 'OrthographicCamera');
      ao.configureEffectCompositer(depth, cam.type === 'OrthographicCamera');
    },
    render(dt) {
      composer.render(dt);
    },
    passes: { ao, bloom: bloomPass, tilt: tiltPass, grade: gradePass, fxaa: fxaaPass, smaa: smaaPass },
    dispose() {
      composer.dispose();
      ao.dispose();
    },
  };
}
