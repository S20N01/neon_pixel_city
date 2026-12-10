# Neon Pixel City

A rainy, explorable cyberpunk city in pixel-art 3D. Walk the streets as a voxel courier, follow the floating diamonds, and step into six places that are open tonight. Built with **three.js**, **TypeScript (strict)** and **Vite**. There are no image or audio assets: every texture, window, sign and sound is generated at runtime.

## Run it

```bash
npm install
npm run dev        # dev server
npm test           # unit tests (layout + collision)
npm run build      # typecheck + production build → dist/
```

## Controls

| Input | Action |
| --- | --- |
| WASD / arrows | Walk (Shift to run) |
| Space | Jump |
| Mouse drag, Q / C | Look around |
| Wheel | Zoom |
| E / Enter | Enter a building, interact |
| R · M · P · H | Rain · Sound · Pixel size · Help |

On touch screens, drag on the left half to walk and on the right half to look. The on-screen buttons handle interact and jump.

## What's in the city

- **Procedural city**: a 7×7 block grid plus a skyline ring beyond the city limit, generated from one seed, so the same city appears every time.
- **Six venues**: Neon Noodles, Pixel Palace, Null Space, 24/7 Mart, Home / 08, Afterglow. Each has a neon facade, a waypoint diamond and its own interior with props and things to do: order noodles, play the cabinets, jack into a terminal, buy snacks, pet the cat, drop the bass.
- **Night cycle**: 20:00 → 05:00. The sky, fog and the share of lit windows change with the hour.
- **Weather**: GPU rain, thicker fog, wet streets and fake neon reflections.
- **Synth soundscape** (opt-in): a pad progression, a rain bed, footsteps, and the club's beat, muffled when you hear it through the walls.
- **Minimap** with venue markers and your view cone.

## Architecture

```
src/
  config.ts              all tunables: palette, city, player, camera, render, venues
  main.ts                boot: font load, DOM wiring, start screen
  core/
    Collision.ts         2.5D AABB world on a uniform grid (circle resolve, camera ray)
    Input.ts             keyboard / mouse / touch → polled intent + edge-triggered actions
    rng.ts               deterministic PRNG
  world/
    cityLayout.ts        PURE data generation (no three.js) → unit-tested
    CityLevel.ts         layout → instanced GPU geometry, night grading, light pool
    Traffic.ts           instanced flying cars
    Rain.ts              vertex-shader rain
  interiors/
    InteriorLevel.ts     shared room shell + one set-dresser function per venue
  game/
    Game.ts              frame loop, level transitions, interaction, quality scaling
    Level.ts             Level / Interactable contracts
    Player.ts            voxel character + controller
    CameraRig.ts         third-person orbit with wall avoidance
  render/
    Renderer.ts          low-res target → bloom → tone map → dither/posterize
    materials.ts         tower (procedural windows), sky, rain, screen shaders
    textures.ts          canvas-generated signs, billboards, glows
  audio/AudioEngine.ts   Web Audio synthesis
  ui/Hud.ts              DOM HUD + minimap
tests/world.test.ts
```

### Performance choices

- **Pixel pipeline as the optimisation.** The scene renders at 1/3 of the screen resolution (about 11% of the pixels) and CSS upscales it with nearest-neighbour sampling. That gives the pixel-art look and cuts the GPU cost by roughly an order of magnitude.
- **Instancing everywhere.** About 700 towers, lamps, billboards, kerbs and cars are each drawn as one `InstancedMesh`, so the whole city takes roughly 90 draw calls.
- **Shader windows.** Every lit window is computed in the tower fragment shader from world position, with no textures, and fades to its average colour at a distance to avoid shimmering.
- **Light pool.** Venues and the plaza register light *sources*, and three real `PointLight`s are reassigned to the nearest ones. The light count never changes, so shaders never recompile and the per-pixel cost stays fixed.
- **GPU rain.** About 7,000 streaks animate entirely in the vertex shader. The CPU only writes two uniforms per frame.
- **Adaptive quality.** If the average frame time stays over budget for two windows in a row, the pixel size steps up. Hitches (tab hidden, GC) void the sample window. Choosing a pixel size by hand turns this off.
- No per-frame allocations in the hot paths (camera, traffic, sky grading).

## Extending

- **Add a venue**: add an entry to `LANDMARKS` in `config.ts` (pick a free block and a face), then add a set-dresser function under the same id in `DRESSERS` in `InteriorLevel.ts`. TypeScript fails the build until both exist.
- **Reshape the city**: change `CITY` in `config.ts`, or the seed. The tests check that doors stay reachable, roads stay clear and towers don't overlap.
- **Retune the look**: bloom per level (`bloom` on each `Level`), colour levels and pixel scales in `RENDER`, night colour keyframes in `SKY_KEYS` (`CityLevel.ts`).
