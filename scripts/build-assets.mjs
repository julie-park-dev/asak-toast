// Curates the models used by the scene from the raw packs in asset-src/
// and writes one meshopt-compressed GLB per pack into public/models/.
//
//   npm run assets
//
// asset-src/ is git-ignored: download the packs first (see CREDITS.md).
import { readdirSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, meshopt, mergeDocuments, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const KAYKIT_DIR = (() => {
  const base = 'asset-src/kaykit/x';
  const top = readdirSync(base)[0];
  return join(base, top, 'addons/kaykit_restaurant_bits/Assets/gltf');
})();
const KENNEY_DIR = 'asset-src/kenney/x/Models/GLB format';

const PACKS = {
  kitchen: {
    dir: KAYKIT_DIR,
    ext: '.gltf',
    models: [
      'kitchencounter_straight_A_backsplash',
      'wall',
      'wall_orderwindow',
      'crate',
      'bowl',
      'food_ingredient_cheese_slice',
      'mustard',
      'jar_A_small',
      'cuttingboard',
    ],
  },
  food: {
    dir: KENNEY_DIR,
    ext: '.glb',
    models: ['egg'], // bread is a code-made square slice (src/scene/Models.tsx)
  },
};

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

mkdirSync('public/models', { recursive: true });

for (const [packName, pack] of Object.entries(PACKS)) {
  const target = new Document();
  const scene = target.createScene(packName);

  for (const model of pack.models) {
    const src = await io.read(join(pack.dir, model + pack.ext));
    const srcScene = src.getRoot().getDefaultScene() ?? src.getRoot().listScenes()[0];
    const map = mergeDocuments(target, src);
    const merged = map.get(srcScene);
    // Wrap each model in a node named after its file so the app can pick it by name.
    const wrapper = target.createNode(model);
    for (const child of merged.listChildren()) wrapper.addChild(child);
    scene.addChild(wrapper);
    merged.dispose();
  }

  target.getRoot().setDefaultScene(scene);
  await target.transform(
    unpartition(), // single .bin buffer
    dedup(), // shares the pack's one texture/material across models
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );

  const out = `public/models/${packName}.glb`;
  await io.write(out, target);
  console.log(`${out}  ${(statSync(out).size / 1024).toFixed(1)} KB  (${pack.models.length} models)`);
}
