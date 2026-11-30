# Bloom Garden

A living 3D garden built with react-three-fiber. Phase 1 = functional interactions with
good HDRI lighting + shadows. Phase 2 = polished graphics, FPV + WASD, visible hands.

## Run

```bash
npm install
npm run dev
```

Out of the box you get: HDRI-lit scene, soft shadows, orbit controls, a placeholder
"tree" box (casts a shadow so you can confirm lighting), and two working HUD buttons.

## Two-person split (own your files, never edit the other's)

`src/app.tsx` and `src/scene/scene.tsx` are set up once by Person A, then FROZEN.
Every feature is a self-contained component, so your two Claude Code sessions don't collide.

Person A — the world & the look:
- `src/scene/environment.tsx` — HDRI, sky, sun, soft shadows
- `src/scene/ground.tsx` — terrain + textures
- `src/scene/props.tsx` — trees, bridge, lotus, fountain base (CC0 GLTF)
- `src/scene/foliage.tsx` — instanced wind-blown grass/flowers

Person B — the life & interactions:
- `src/scene/water.tsx` — pond + click ripple
- `src/scene/fountain.tsx` — particle spray
- `src/scene/leaves.tsx` — falling leaves / petals
- `src/scene/butterflies.tsx` — drift + flee on click
- `src/scene/plant-grower.tsx` — seed + grow animation
- `src/state/store.ts`, `src/ui/hud.tsx` — shared state + buttons

## Git flow (2 accounts, ~2 hours)

1. Person A: scaffold is already here — `git init`, first commit, push `main`.
2. Both branch: `feat/world` (A), `feat/life` (B). You only touch your own files.
3. Merge to `main` every ~20 min — disjoint files = clean merges.

## Phase 1 interactions (direct click/hover, orbit camera)
plant + grow · water ripple on click · butterfly flees on click · fountain spray
(hover intensifies) · ambient wind + falling leaves.

## Phase 2 (only after Phase 1 is submit-ready)
polished textures/materials, postprocessing (bloom + AO), FPV + WASD, hand/finger
mesh at the camera, proximity interactions (near fountain feels spray; hand over water ripples).

## Assets (free / CC0)
HDRI + textures: Poly Haven. Nature GLTF (trees, flowers, lotus, bridge, fountain):
Quaternius, Kenney. Keep a primitive fallback if a model fails to load.

## Stack
Vite · React · TypeScript · @react-three/fiber · @react-three/drei ·
@react-three/postprocessing · zustand. No backend, no AI at runtime.
