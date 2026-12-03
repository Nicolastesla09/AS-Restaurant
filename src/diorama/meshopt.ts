// glTF loading that survives a page where WebAssembly is blocked (strict CSP). The shipped glb files use meshopt
// geometry compression, whose decoder is wasm. When the decoder cannot start, the uncompressed twins in
// models/plain/ are loaded instead (same content, bigger files).
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

let supported: Promise<boolean> | null = null;

export function meshoptSupported(): Promise<boolean> {
  supported ??= Promise.resolve(MeshoptDecoder.ready).then(
    () => true,
    () => {
      console.warn('Mini Phoenix: WebAssembly is blocked, loading the uncompressed models');
      return false;
    },
  );
  return supported;
}

export interface GlbLoader {
  load(baseUrl: string, file: string): Promise<Awaited<ReturnType<GLTFLoader['loadAsync']>>>;
}

export async function createGlbLoader(): Promise<GlbLoader> {
  const ok = await meshoptSupported();
  const loader = new GLTFLoader();
  if (ok) loader.setMeshoptDecoder(MeshoptDecoder);
  return { load: (baseUrl, file) => loader.loadAsync(ok ? `${baseUrl}${file}` : `${baseUrl}plain/${file}`) };
}
