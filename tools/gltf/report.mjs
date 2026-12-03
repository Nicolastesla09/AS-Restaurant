// Budget report for the optimized glbs in public/models (plan 8.5): nodes, markers, triangles, draw-call estimate, size.
//   node tools/gltf/report.mjs
import { statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const dir = new URL('../../public/models/', import.meta.url).pathname;
const rows = [];
let totalTris = 0;
let totalDraws = 0;
for (const f of ['env_corner', 'restaurant', 'props', 'chars_base', 'anims', 'vehicles']) {
  const doc = await io.read(`${dir}${f}.glb`);
  const nodes = doc.getRoot().listNodes();
  let tris = 0;
  let draws = 0;
  const materials = new Set();
  for (const n of nodes) {
    const mesh = n.getMesh();
    const extras = n.getExtras() ?? {};
    if (!mesh || extras.hidden) continue;
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      tris += (idx ? idx.getCount() : prim.getAttribute('POSITION').getCount()) / 3;
      draws += 1;
      const m = prim.getMaterial();
      if (m) materials.add(m.getName());
    }
  }
  const markers = nodes.filter((n) => /^(SPOT|SEAT|PATH|LIGHT)_/.test(n.getName())).length;
  const size = statSync(`${dir}${f}.glb`).size;
  rows.push({ file: `${f}.glb`, nodes: nodes.length, markers, tris: Math.round(tris), drawCalls: draws, materials: materials.size, KiB: +(size / 1024).toFixed(1) });
  if (f === 'env_corner' || f === 'restaurant') {
    totalTris += tris;
    totalDraws += draws;
  }
}
console.table(rows);
for (const j of ['paths.json', 'spots.json']) console.log(j, (statSync(`${dir}${j}`).size / 1024).toFixed(1), 'KiB');
console.log(`frame total (env_corner + restaurant): ${Math.round(totalTris)} triangles, ${totalDraws} draw calls (before instanced actors)`);
