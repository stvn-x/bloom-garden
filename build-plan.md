# Bloom Garden — build plan (2 hours, 2 Claude Code sessions)

Living 3D garden. Phase 1 = working interactions + good HDRI/shadows. Keep it smooth and
shippable; polish is Phase 2. Only edit YOUR track's files. Commit + push every ~20 min.

## Shared conventions (so A's props and B's water line up)
- Pond region: a flat area centered at `[-2, 0, 4]`, radius ~3. A puts the bridge + lotus here; B puts the water plane here.
- Fountain base at `[3, 0, -1]`. B's spray emits from `[3, 1.6, -1]`.
- Ground is 60x60 centered at origin; keep props within ~x[-12..12], z[-12..12].
- If a GLTF or texture fails to load, fall back to a primitive — never leave a broken scene.

## Step 0 — both, first 10 min
- `npm install && npm run dev` and confirm the baseline renders (lit scene, shadow under the placeholder box, both HUD buttons work).
- Person A commits the scaffold, pushes `main`. Both branch: `feat/world` (A), `feat/life` (B).

---

## Track A — the world  (Person A)
Edit only: `scene/ground.tsx`, `scene/props.tsx`, `scene/foliage.tsx`. You may add `scene/post.tsx` and `scene/layout.ts`.

1. ground.tsx (10 min) — give the plane a grass look: a tiled grass texture (Poly Haven) or a tinted standard material with slight roughness/normal. Keep `receiveShadow`.
   - Done when: ground reads as grass and shadows land on it.
2. props.tsx (25 min) — load CC0 GLTF (Quaternius/Kenney): 3–5 trees, a small bridge over the pond region, lotus pads on the pond, a fountain base at `[3,0,-1]`. Place them; all `castShadow`. Delete the placeholder box.
   - Done when: a recognizable garden with trees, bridge, lotus, fountain base, all casting shadows.
3. foliage.tsx (15 min) — a few hundred instanced grass blades + a few flowers across the ground (drei `<Instances>`); animate a sine-wind sway in `useFrame`.
   - Done when: grass visibly sways and the scene still runs smoothly.
4. If ahead: `post.tsx` — add `@react-three/postprocessing` Bloom + AO (render inside the Canvas via `<EffectComposer>`; import it in `scene.tsx` — coordinate the one-line add with B). Tune the sun intensity/exposure.

## Track B — the life & interactions  (Person B)
Edit only: `scene/water.tsx`, `scene/fountain.tsx`, `scene/leaves.tsx`, `scene/butterflies.tsx`, `scene/plant-grower.tsx`, `state/store.ts`, `ui/hud.tsx`.

1. water.tsx (20 min) — a plane over the pond region with drei `MeshReflectorMaterial`. On `onPointerDown`, spawn an expanding ripple ring at the hit point (animated ring meshes or a small ripple shader) that fades out.
   - Done when: clicking the water makes ripples spread.
2. plant-grower.tsx (20 min) — the store already holds planted seeds and the button adds one. For each seed, grow a plant over ~3s: scale a stem up, sprout a couple of branches and leaves (simple procedural). 
   - Done when: clicking "Plant seed" grows a visible plant where it landed.
3. butterflies.tsx (15 min) — 3–5 butterflies wandering with sine/noise drift and flapping wings; on click, dart away from the camera.
   - Done when: clicking a butterfly makes it fly off.
4. fountain.tsx (15 min) — a particle spray from `[3,1.6,-1]` (points/instanced, upward velocity + gravity arcs, recycle). Hover/click intensifies it.
   - Done when: the fountain visibly sprays water.
5. leaves.tsx (10 min) — instanced falling leaves/petals drifting down with sine sway; respawn at the top when they hit the ground.
   - Done when: leaves drift down continuously.

---

## Integration + polish — both, 1:15–1:45
- Merge to `main`. Check the water sits correctly under the bridge/lotus and the fountain spray starts at its base.
- Add Bloom + AO (if not already), tune light and HDRI exposure so it looks lush.
- Fallback-proof every asset load. Keep instance/particle counts modest; test on the demo laptop.

## Final — 1:45–2:00
- Final merge + `npm run build` to confirm it builds. Record a short clip + a couple of screenshots. Commit and submit.

## Phase 2 (only after Phase 1 is submit-ready)
- FPV: swap OrbitControls for PointerLockControls + WASD (keyboard state → move the camera on the ground plane).
- A simple hand/finger mesh pinned to the camera.
- Proximity interactions: near the fountain → spray reacts; hand over water → ripples follow.
- Nicer materials/textures, a downloaded Poly Haven HDRI, day/night with fireflies at dusk (`dusk` is already in the store).

## Phase 1.5 — "alive" wishlist (pick by impact for effort; only after the Final checklist builds)
Status: already done on `main` — day/dusk/dawn/night cycle (`sky-state.ts`, mode switcher in `ui/time-switcher.tsx`), sun/moon/clouds/stars,
fireflies at dusk/night, light shafts, bloom + AO (`post.tsx`), curved "planet" ground (flat inside r=14, then curves away).
Anything new must read the time of day from `skyState` / `useTimeOfDay` in `scene/sky-state.ts` instead of adding its own clock.

Owner tags: A = world & light (Stavan), B = water & plants (Dhrumil), C = ambient life (Dhruvi). New files are fine; edit only your own.

### 1. Near-free, big "alive" payoff
- **Ambient audio layers (A, new `audio.tsx`)** — day: birds + water + breeze; night: crickets, frogs, an owl. Cross-fade on `skyState.elev`
  (dayness) so it follows the transition. Start audio on the first user click (browser autoplay rule); add a mute button. Use CC0 loops
  (Freesound/Pixabay), keep files small, and play nothing if a file fails to load.
- **Sun shafts through the trees (A)** — upgrade the current shaft planes to postprocessing GodRays if the budget allows.
- **Pollen / petals catching the light (C)** — drifting instanced sprites, lit when the sun is up. **Wind-gust button (B hud + C)** —
  bends grass (`foliage.tsx`) and scatters leaves (`leaves.tsx`) for a few seconds.

### 2. More life where the camera looks (cheap particles / boids)
- **Koi under the water (B)** — dart away on pond touch. **Dragonflies (C)** over the water; **bees (C)** between flowers.
- **Birds (C)** — fly across the sky, occasionally land in a tree; click a tree → birds scatter + leaf shower.
- **Fireflies near flowers at dusk, drifting from the cursor (A, extend `fireflies.tsx`)**.

### 3. Showstopper interactions (what people remember on stage)
- **Flowers as an instrument (B + C)** — click a bloom: it opens with a petal burst and plays a note; each flower type = a different note
  (pentatonic scale so it always sounds nice). Highest "grin" factor — do this one.
- **Floating lanterns on the water at night (A + B)** — glowing paper lanterns drift across the pond with reflections; only at night.
- **Pebble drop (B)** — splash + big ripple + fish scatter. **Frog (C)** hops + ribbits on click; **lily pads (A props)** bob when touched.

### 4. Atmosphere / weather (demoable moments)
- **Rain toggle (A)** — rain particles + ripples on the water + darker clouds + fog, then clearing reveals a faint rainbow.
- **Seasons / snow (A)** — autumn oranges or light snowfall; swap the grass tint and tree colors.
- **Night sky extras (A)** — shooting stars now and then; moon reflection in the water (B reads `skyState.moonDir`).

### 5. Lean into the curved "earth"
- **Tiny-planet camera (A, needs `app.tsx` change)** — let the camera orbit the whole planet; atmosphere rim-glow; the moon visibly orbiting;
  day/night as the planet turns past the sun. The curved land is our unique hook — push it.

Suggested order (about 2 hours of work total): audio → flowers-as-instrument → lanterns → rain toggle → birds/koi → tiny-planet camera.

## Guardrails
- Never edit another track's file. `scene.tsx` and `app.tsx` are frozen (Person A only, by agreement).
- Commit + push every ~20 min; disjoint files mean clean merges.
- If something breaks the scene, revert that one component to `return null` and move on — a smaller working garden beats a broken ambitious one.
