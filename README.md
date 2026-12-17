# Neon Pixel City

A small, rainy neon city in a pixelated-3D style: real 3D rendered at a low resolution with crisp one-pixel outlines and flat bands of light, seen through a telephoto lens with tilt-shift blur, bloom and wet reflections. You play a 3D courier; the townsfolk are hand-pixelled sprites. Walk the streets, follow the floating diamonds, and step into six places that are open tonight. Press **V** to compare with the previous HD-2D look (sprite courier, finer pixels, no outlines). Built with **three.js**, **TypeScript (strict)** and **Vite**. There are no image or audio assets: every sprite, facade, sign and sound is generated at runtime. The only file besides code is the self-hosted pixel font (12.5 kB).

## Run it

```bash
npm install
npm run dev        # dev server
npm test           # unit tests (layout, collision, frame pacing, traffic sim)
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
| V | Compare the new pixelated-3D look with the old HD-2D look |

On touch screens, drag on the left half to walk and on the right half to look. The on-screen buttons handle interact and jump.

## What's in the city

- **Your courier in 3D**: a hooded courier built in code from rounded low-poly parts (no model files): glowing visor, neon hood rim and cuffs, a delivery backpack with a lit logo, track pants and sneakers with glowing soles. A small rigid skeleton animates an idle, a jog, a full sprint, a jump and holding an LED umbrella in the rain; the body turns smoothly and leans into turns.
- **Pixel outlines**: one-pixel outlines come from the depth buffer (dark on silhouettes, light on convex edges, dark in inner corners), so the 3D scene reads as hand-drawn pixel art. Neon tubes are left glowing.
- **HD-2D townsfolk**: 7 original pixel-art pedestrians (24×40 px, 3 facings × 4-frame walk cycle) drawn by code with hue-shifted shading, rendered as camera-facing billboards in the 3D set. Facades are pixel art too: a 16 texel/m shader paints panels, brick, ribbed metal and tiles, window frames, curtains and blinds, lit rooms with flickering TVs, AC units, shopfronts with shelves and goods, rolling shutters and blocky neon sign bands, and neon light falls on them in flat, dither-edged bands.
- **Diorama camera**: a 30° telephoto boom with depth-of-field and tilt-shift blur focused on the player. Buildings between the lens and the player dissolve through a dithered cutaway, and interiors open like dollhouses.
- **A small, dense city**: a 5×5 block grid plus a skyline ring beyond the city limit, generated from one seed, so the same city appears every time.
- **Six venues**: Neon Noodles, Pixel Palace, Null Space, 24/7 Mart, Home / 08, Afterglow. Each has a neon facade, a waypoint diamond and its own interior with props and things to do: order noodles, play the cabinets, jack into a terminal, buy snacks, pet the cat, drop the bass.
- **Night cycle**: 20:00 → 05:00. The sky, fog and the share of lit windows change with the hour.
- **Weather**: GPU rain, thicker fog, wet streets and fake neon reflections.
- **Synth soundscape** (opt-in): a pad progression, a rain bed, footsteps, and the club's beat, muffled when you hear it through the walls.
- **A city that follows rules**:
  - 16 signalised intersections run green → yellow → all-red cycles, offset to form a green wave along the avenues.
  - 112 cars drive their lanes with car-following (IDM): they keep their distance, brake for yellow and red, stop for you if you step into the road and honk if you linger.
  - 175 pedestrians walk the sidewalks and cross only at crosswalks, only on their walk signal, and only if the crossing fits in the green. They open LED umbrellas when it rains and thin out late at night.
  - Shop signs and shopfronts appear only on facades that face a street.
- **Street life**: signal masts with walk lamps, hydrants, benches, bus shelters, lantern cables, lamp light cones in the rain, steaming manholes, neon blade signs, flying cars above, a moon and a cloud deck lit from below.
- **Wet streets**: puddles mirror a prefiltered neon environment map, and dry asphalt stays matte.
- **Title fly-over**: the start screen glides down a rainy avenue in real time.
- **Navigation**: a compass ribbon with venue distances, a minimap, venue title cards, and a "places found" counter that is saved between visits.

## Architecture

```
src/
  config.ts              all tunables: palette, city, player, camera, render, venues
  main.ts                boot: font load, DOM wiring, start screen
  core/
    Collision.ts         2.5D AABB world on a uniform grid (circle resolve, camera ray)
    Input.ts             keyboard / mouse / touch → polled intent + edge-triggered actions
    FrameLimiter.ts      display-independent 60 FPS pacing
    rng.ts               deterministic PRNG
  sim/                   PURE simulation (no three.js) → unit-tested
    signals.ts           signal network: phases, green wave, walk windows
    roadTraffic.ts       lane traffic with IDM car-following, red lights, obstacles
    pedestrians.ts       sidewalk walkers and signal-aware crosswalk crossings
  world/
    cityLayout.ts        PURE data generation (no three.js) → unit-tested
    CityLevel.ts         layout → instanced GPU geometry, night grading, light pool
    StreetLife.ts        drives the three sims and their renderers each frame
    CarRenderer.ts       cars as 6 instanced meshes sharing one matrix buffer
    SignalRenderer.ts    signal masts; bulb colours re-uploaded only on change
    StreetProps.ts       hydrants, benches, shelters, cables, lanterns, light cones
    Traffic.ts           instanced flying cars
    Rain.ts              vertex-shader rain
  interiors/
    InteriorLevel.ts     shared room shell + one set-dresser per venue (lazy-loaded chunk)
  game/
    Game.ts              frame loop, level transitions, interaction, quality scaling
    Level.ts             Level / Interactable contracts
    Player.ts            controller; draws the 3D courier (or the sprite, for the comparison)
    CameraRig.ts         diorama orbit camera, per-level view presets
  render/
    Renderer.ts          low-res target → bloom → pixel outlines + diorama DOF/tilt-shift → tone map → dither
    CourierModel.ts      the 3D courier: rounded low-poly parts, toon bands, rigid-part animation
    sprites.ts           procedural pixel-art character and umbrella atlases
    SpriteBatch.ts       instanced billboard sprites: facing, walk frames, blob shadows
    materials.ts         pixel-art facade shader, cutaway, sky, rain, screen shaders
    pixelTextures.ts     paving and asphalt pixel textures
    textures.ts          canvas-generated signs, billboards, glows
    geometry.ts          instancing and vertex-coloured merge helpers
  audio/AudioEngine.ts   Web Audio synthesis
  ui/Hud.ts              DOM HUD + minimap
tests/                 layout, ground height, collision, frame pacing, signals, traffic, pedestrians
```

### Performance choices

- **Pixel pipeline as the optimisation.** The scene renders at about 360 rows (2× on a 720p window, 3× on 1080p, 4× on 1440p) and CSS upscales it with nearest-neighbour sampling, so the GPU shades a small fraction of the screen. Outlines are computed inside the existing lens pass from the depth buffer it already reads, so they cost four extra depth reads per pixel and no extra pass.
- **Instancing everywhere.** About 7,000 instances (towers, sprites, cars, props, lamps, signals) share 53 instanced meshes. Each crowd is one draw call; the shader picks the facing and walk frame per instance.
- **Detail in shaders, not textures.** Every facade detail is computed in the tower fragment shader from world position. It fades to its average colour once a texel gets smaller than a screen pixel, so nothing shimmers.
- **Small textures.** Sprite atlases are 288×320, signs 512 px wide, and the glow and streak textures are shared single instances.
- **Lazy interiors.** Interiors are a separate 11 kB chunk, prefetched 2.5 s after start; the fade holds at black if it hasn't arrived yet.
- **Light pool.** Venues and the plaza register light *sources*, and three real `PointLight`s are reassigned to the nearest ones. The light count never changes, so shaders never recompile and the per-pixel cost stays fixed.
- **GPU rain.** About 5,200 streaks follow the camera and animate entirely in the vertex shader. The CPU only writes two uniforms per frame.
- **Frame cap: 60 FPS, floor 45 FPS.** `FrameLimiter` paces rendering on a fixed cadence regardless of the monitor (60–240 Hz all average ~60; unit-tested), so frame times stay even instead of jittering at 90+.
- **Adaptive quality.** Two 2-second windows below 45 FPS make pixels chunkier; a long run pinned at the cap brings detail back (never finer than the default). Hitches void the window, and choosing a pixel size by hand turns this off.
- No per-frame allocations in the hot paths (camera, traffic, sky grading). Simulations write straight into instance buffers, and signal colours upload only when they change.

### Measured (street level, 1280×720 window)

| | Before | Now |
| --- | --- | --- |
| Draw calls | 115 | 76 |
| Triangles | 166,604 | 88,392 |
| GPU textures | 45 | 28 |
| Scene texture memory | ≈10.8 MB | ≈5.1 MB |
| Geometries | 153 | 84 |
| Frame time at 1×, GPU-synced | – | ≈12 ms |
| Frame time at 2× (640×360), GPU-synced | – | ≈8 ms |

The table is the HD-2D build. The pixelated-3D look at the same spot renders 640×360 in ≈6.8 ms (GPU-synced) with 91 draw calls; the 3D courier accounts for 23 of them, which can be merged later.

Bundle: 41 kB gzipped game code, 142 kB gzipped three.js (cached separately), 4.8 kB gzipped interiors (lazy), 12.5 kB font.

## Extending

- **Add a venue**: add an entry to `LANDMARKS` in `config.ts` (pick a free block and a face), then add a set-dresser function under the same id in `DRESSERS` in `InteriorLevel.ts`. TypeScript fails the build until both exist.
- **Reshape the city**: change `CITY` in `config.ts`, or the seed. The tests check that doors stay reachable, roads stay clear and towers don't overlap.
- **Retune the look**: bloom per level (`bloom` on each `Level`), colour levels and target height in `RENDER`, lens, framing and tilt-shift per level in `CAMERA`, night colour keyframes in `SKY_KEYS` (`CityLevel.ts`).
- **Add a character**: add a `Look` to `LOOKS` in `sprites.ts`. The atlas, pedestrian variants and sprite rows follow automatically.
