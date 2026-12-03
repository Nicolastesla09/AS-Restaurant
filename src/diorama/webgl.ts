// WebGL availability check, so a missing GPU shows a message instead of blanking the app.
export function webglAvailable(doc: Pick<Document, 'createElement'> | undefined = typeof document !== 'undefined' ? document : undefined): boolean {
  if (!doc) return false;
  try {
    const canvas = doc.createElement('canvas') as HTMLCanvasElement;
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | WebGL2RenderingContext | null;
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext(); // free the probe context straight away
    return true;
  } catch {
    return false;
  }
}
