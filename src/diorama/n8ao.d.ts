// n8ao ships no type declarations; this covers the part of N8AOPostPass that src/diorama/post.ts uses.
declare module 'n8ao' {
  import type { Pass } from 'postprocessing';
  import type { Camera, Color, Scene } from 'three';

  export interface N8AOConfiguration {
    aoRadius: number;
    distanceFalloff: number;
    intensity: number;
    color: Color;
    halfRes: boolean;
    gammaCorrection: boolean;
    accumulate: boolean;
    depthBufferType: number;
    [key: string]: unknown;
  }

  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: Camera, width?: number, height?: number);
    camera: Camera;
    readonly configuration: N8AOConfiguration;
    configureAOPass(depthBufferType?: number, ortho?: boolean): void;
    configureDenoisePass(depthBufferType?: number, ortho?: boolean): void;
    configureEffectCompositer(depthBufferType?: number, ortho?: boolean): void;
    setQualityMode(mode: 'Performance' | 'Low' | 'Medium' | 'High' | 'Ultra'): void;
  }
}
