# Credits

All 3D models are CC0 (public domain). Attribution is not required, but kept here on purpose.
The 2D characters are the project owner's own original work (see below).
The original license files are in [`licenses/`](licenses/).

## KayKit : Restaurant Bits 1.0 — Kay Lousberg

- Author: Kay Lousberg — https://www.kaylousberg.com
- Source: https://kaylousberg.itch.io/restaurant-bits
- Downloaded from: https://github.com/KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0 (commit `153c8a7`)
- License: CC0 1.0 — [`licenses/KayKit-Restaurant-Bits-LICENSE.txt`](licenses/KayKit-Restaurant-Bits-LICENSE.txt)
- Used (→ `public/models/kitchen.glb`): `kitchencounter_straight_A_backsplash`, `wall`, `wall_orderwindow`,
  `crate` (bins), `bowl` (egg / corn / cabbage bowls), `food_ingredient_cheese_slice`, `mustard` (used as the
  "sweet sauce" bottle), `jar_A_small`, `cuttingboard` (assembly board)
- Stage 2 dropped `crate_cheese`, `crate_ham`, `crate_lettuce`, `crate_tomatoes` (fixed contents; the ham crate holds
  drumsticks). `food_ingredient_ham` / `_cooked` were checked first: also a drumstick, so the ham slice is made in code.

## Food Kit 2.0 — Kenney

- Author: Kenney — https://www.kenney.nl
- Source: https://kenney.nl/assets/food-kit
- License: CC0 1.0 — [`licenses/Kenney-Food-Kit-License.txt`](licenses/Kenney-Food-Kit-License.txt)
- Used (→ `public/models/food.glb`): `egg` (prop by the egg bowl and in the fried-egg bin).
  `egg-cooked` was dropped in stage 2 (the egg is poured and shaped on the griddle, code mesh). `bread` was dropped
  in stage 3: the toast is now a code-made square sandwich slice.

## Made in code (no external asset)

- Griddle: oiled steel plate with canvas-drawn color / roughness (scratch, oil) maps (`src/scene/Griddle.tsx`, `src/scene/steelTextures.ts`)
- Cream counter slab, ledge cap and mint tile backsplash with a canvas-drawn tile texture (`src/scene/Counter.tsx`)
- Light environment for reflections: drei `Lightformer`s, no HDRI file (`src/scene/Scene.tsx`)
- Food (`src/scene/food/FoodModels.tsx`): ham slice (two-sided doneness), beaten egg patty (radial mesh rebuilt per
  frame: puddle → curd → shaped square), corn kernels and shredded cabbage (instanced), sweet-sauce swirl
- Spatula, paper wrap, ingredient icons (inline SVG, `src/ui/icons.tsx`)
- Stage 3 (no new external 3D assets; no CC0 model fit, so all made in code):
  square sandwich bread slice (rounded crust box + crumb faces, crumb / crust browning ramps, `src/scene/Models.tsx`),
  fried egg (see-through → white → lacy brown edge, yolk), hash brown (oval patty, two-sided doneness),
  bacon (two wavy striped strips, two-sided), egg steam puffs (`src/scene/food/FoodModels.tsx`),
  trash bin with a lid that opens (`src/scene/Trash.tsx`), view-switch button icon.

## 2D characters — Julie Park

- Original characters made for this project (AI-generated images, selected and edited by the author). Not based on any real person or existing character.
- Used (→ `public/characters/*.webp`, HTML UI only, never in the 3D scene): Cheese Cat (the owner), Strawberry Rabbit,
  Peach Hamster, Blueberry Puppy, Lemon Chick, Orange Fox — `idle` and `blink` frame each (12 images).
- Processing: `node scripts/build-characters.mjs <folder>` scales the 512 px PNGs to 256 px with nearest-neighbour and
  saves WebP (quality 88): 12 files, 62 KB in all. Drawn with `image-rendering: pixelated`.

## Processing

Only the models listed above are committed. `npm run assets` (`scripts/build-assets.mjs`) merges them into one GLB
per pack, dedups the shared texture, and applies meshopt compression (`EXT_meshopt_compression`, medium level).
The raw downloads live in the git-ignored `asset-src/` folder.

## Sound effects

No audio files: every sound is synthesised in code with Web Audio (`src/audio/engine.ts`). No third-party audio is used.

## Font in the share image

The title on `public/og.png` is set in Pretendard Black (SIL Open Font License 1.1, https://github.com/orioncactus/pretendard), rendered into the image only. The font is not shipped with the game.
