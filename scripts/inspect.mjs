// Prints bbox, vertex count, materials and textures of glTF/GLB files.
import { NodeIO, getBounds } from '@gltf-transform/core';
const io = new NodeIO();
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const b = getBounds(scene);
  const r = (v) => v.map((x) => x.toFixed(3)).join(',');
  let verts = 0;
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) verts += p.getAttribute('POSITION').getCount();
  const mats = root.listMaterials().map((m) => `${m.getName()}[${m.getBaseColorFactor().map((x) => x.toFixed(2))}]${m.getBaseColorTexture() ? '+tex' : ''}`);
  const tex = root.listTextures().map((t) => `${t.getURI() || t.getName()}(${t.getImage()?.byteLength}B)`);
  console.log(`${f.split(/[\\/]/).pop()}  min ${r(b.min)} max ${r(b.max)}  verts ${verts}  mats ${mats.join(' ')}  tex ${tex.join(' ')}`);
}
