# Neon Pixel City

A small, rainy neon city in a pixelated-3D style: real 3D rendered at a low resolution, with one-pixel outlines, flat dithered bands of light and wet streets that mirror all of it, seen through a telephoto lens with tilt-shift blur. You play a 3D courier; the townsfolk are pixel-art sprites. Walk the streets, follow the floating diamonds, and step into six places that are open tonight.

Built with **three.js**, **TypeScript (strict)** and **Vite**. There are no image, model or audio files: every building, sign, fish and sound is made in code at runtime. The only file besides code is the self-hosted pixel font (12.5 kB).

## Run it

```bash
npm install
npm run dev        # dev server
npm test           # unit tests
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
| O / Esc | Options |
| R · M · P · H | Rain · Sound · Pixel size · Help |
| V | Switch between the pixelated-3D look and the older HD-2D look |

On touch screens, drag on the left half to walk and on the right half to look. The on-screen buttons handle interact and jump.

**Options** opens next to the running game, so every change shows right away, and it is remembered between visits. *Look* has the art style, pixel size, outlines, neon glow, reflections, lens blur, film grain and rain. *Sound* has separate levels for music, effects and ambience. *Controls* has camera speed and inverted Y. *Screen* has the minimap, compass, FPS counter and FPS limit.

## What's in the city

**You**

- **A courier in 3D**, built in code from rounded low-poly parts: glowing visor, neon hood rim and cuffs, a delivery backpack with a lit logo, sneakers with glowing soles. A small skeleton animates an idle, a jog, a sprint, a jump and holding an LED umbrella in the rain.
- **Places to go.** Neon Noodles, Pixel Palace, Null Space, 24/7 Mart, Home / 08 and Afterglow each have a hand-painted front, an awning to match and a furnished room: order a bowl, insert a coin, jack in, stare into the cooler, pet the cat, drop the bass.
- **Small things on the way.** Make a wish at the pond, buy a drink from a machine, read the timetable at a bus stop.
- **Finding your way.** A round radar that turns with the camera, a compass with the distance to each place, and a "places found" counter.

**The street**

- **A koi pond** in the middle of the plaza, with holographic koi climbing a beam of light above it. It is also the title screen: the camera circles the pond, then swings down to the courier when you start.
- **Pixel-art buildings with real depth.** A shader paints brick, panels, ribbed metal and tiles, curtains, lit rooms and flickering TVs at 16 texels per metre. On top of that sit about 9,500 modelled details: sills, planters, AC units, balconies, fire escapes, awnings, pipes, water tanks, antennas.
- **Wet ground.** Puddles mirror the street sharply; wet asphalt and paving break the picture up. Every raindrop you see lands where you see it land: rings in puddles, small crowns on stone, nothing under your umbrella. Footsteps splash.
- **Street furniture**: lamps, bus stops with people waiting, benches, vending machines, bins with a sack beside them, hydrants, traffic lights, lantern cables, steaming manholes.
- **Cars** with painted skins (sedans, taxis, delivery vans, trucks), working headlights, brake lights and turning wheels. Flying ones overhead.
- **Night cycle**: 20:00 → 05:00. The sky, the fog and the share of lit windows change with the hour.
- **Synth soundscape** (opt-in): a pad progression, a rain bed, footsteps, and the club's beat, muffled when you hear it through the walls.

**A city that follows rules**

- The same seed always builds the same city: a 5×5 block grid with a skyline beyond the city limit.
- 16 signalised intersections run green → yellow → all-red cycles, offset to form a green wave along the avenues.
- 112 cars drive their lanes with car-following (IDM): they keep their distance, brake for yellow and red, stop for you if you step into the road and honk if you linger.
- 175 pedestrians cross only at crosswalks, only on their walk signal, and only if the crossing fits in the green. They open umbrellas when it rains and thin out late at night.
- Shop signs and shopfronts appear only on facades that face a street.

## Architecture

```
src/
  config.ts              all tunables: palette, city, player, cameras, title shot, render, venues
  main.ts                boot: font load, DOM wiring, start screen
  core/                  input, collision grid, frame limiter, saved settings, seeded random numbers
  sim/                   PURE simulation (no three.js): signals, lane traffic, pedestrians
  game/
    Game.ts              frame loop, level transitions, interaction, quality scaling
    Level.ts             contracts a level has to meet
    Player.ts            controller; draws the 3D courier, or the sprite in HD-2D
    CameraRig.ts         diorama orbit camera, view presets per level
    TitleShot.ts         the orbit around the pond, and the handover to the rig
  world/
    cityLayout.ts        PURE layout: blocks, towers, furniture, colliders
    facade.ts            window grid shared by the facade shader and the modelled details
    facadeLayout.ts      PURE placement of facade and rooftop details
    CityLevel.ts         layout → GPU geometry, night grading, light pool
    FacadeDetail.ts      the detail models, one instanced mesh per kind
    venueFronts.ts       the six painted shopfronts
    venueTrim.ts         awnings, sign boards and door frames
    plaza.ts             koi pond
    streetModels.ts      lamps, benches, shelters, machines … as painted models
    StreetProps.ts       places them, with their shadows and light pools
    StreetLife.ts        drives the three sims and their renderers each frame
    carModels.ts         car shells and their skins
    CarRenderer.ts       cars, brake lights, headlight beams
    SignalRenderer.ts    traffic lights and walk signals
    Rain.ts              streaks, splashes, footstep spray
    Traffic.ts           flying cars
    cityLimit.ts         the fence at the edge
  interiors/             lazy-loaded chunk
    RoomKit.ts           the workshop rooms are built in
    room.ts              what a venue has to provide
    InteriorLevel.ts     a room as a playable level, with the way out
    roomMaterials.ts     painted walls, mirror floors, screens that run tiny programs
    rooms/               noodle, arcade, hacker, shop, apartment, club
  render/
    Renderer.ts          low-res target → bloom → outlines + depth of field → tone map → grade
    picture.ts           pixel pictures: colour plus a look (paint, plain, glow, live) per texel
    brushes.ts, stamps.ts  boards, tiles, neon lettering, shelves, people, posters
    atlas.ts             packs pictures onto one sheet
    Modeller.ts          boxes, turned profiles, prisms and limbs that wear pictures
    materials.ts         facades, painted models, sky, steam, the see-through window
    wetGround.ts         planar mirror, ground, light pools
    CourierModel.ts      the courier
    sprites.ts           townsfolk and umbrellas
    SpriteBatch.ts       instanced billboards
    geometry.ts, pixelTextures.ts, textures.ts
  audio/AudioEngine.ts   Web Audio synthesis
  ui/                    HUD, radar, Options menu
tests/                   layout, street furniture, facades, pictures, models, title shot,
                         collision, frame pacing, signals, traffic, pedestrians, radar, settings
```

### How things get their look

Everything on the 16 texels per metre grid is a `Picture`: a byte array painted by code at boot. Its alpha channel says how a texel behaves, so one texture holds paint that takes the object's colour, plain surfaces, neon of any brightness and parts the shader animates. `Modeller` builds low-poly shapes whose faces wear pictures and packs them onto one sheet, which makes any thing (a vending machine, a whole room) one mesh with one texture.

Light falls in a few flat bands with dithered edges. The same GLSL function lights walls, cars, street furniture and the pond, so a lamp colours all of them alike.

### Performance choices

- **The pixel pipeline is the optimisation.** The scene renders at about 360 rows (2× on a 720p window, 3× on 1080p, 4× on 1440p) and is upscaled with nearest-neighbour sampling. Outlines come from the depth buffer inside the existing lens pass, so they need no pass of their own.
- **Instancing everywhere.** About 14,000 instances share 70 instanced meshes. Each crowd is one draw call; the shader picks the facing and walk frame per person.
- **One mesh per thing.** The courier, umbrella included, is one skinned mesh. A room is about 40 draw calls.
- **A mirror that skips what nobody sees.** The street is drawn a second time from below the road for the puddles, without the facade trim that is too fine to make out in a puddle.
- **A light pool.** Venues, shelters and machines register light *sources*, and three real lights are handed to the ones that matter most near you. The light count never changes, so shaders never recompile.
- **GPU rain.** 5,200 drops and their splashes run in the vertex shader from one shared formula.
- **Lazy interiors.** The rooms are a separate chunk, fetched 2.5 s after the start. The fade holds at black if it hasn't arrived yet.
- **Frame cap 60 FPS, floor 45 FPS.** `FrameLimiter` paces rendering on a fixed cadence whatever the monitor does. Two 2-second windows below 45 FPS make pixels chunkier; a long run at the cap brings detail back. Choosing a pixel size by hand turns this off.

### Measured

1280×720 window (640×360 rendered), AMD Vega 11 integrated graphics, median of 60 frames:

| | Street | Title screen | Rooms |
| --- | --- | --- | --- |
| GPU time | 4.1–4.8 ms | 5.1 ms | 2.1–2.4 ms |
| CPU time | 4.6–5.1 ms | 4.7 ms | 0.4–1.6 ms |
| Draw calls (mirror included) | 152–159 | 171–187 | 41–46 |
| Triangles (mirror included) | 424,000 | 425,000 | 12,000–18,000 |

At 60 FPS a frame has 16.7 ms. Switching *Reflections* off is the quickest way to save some of it.

Gzipped bundle: 96 kB game code, 148 kB three.js (cached separately), 35 kB rooms (lazy), 12.5 kB font.

## Extending

- **Add a venue**: add an entry to `LANDMARKS` in `config.ts` (a free block and a face), then a front in `venueFronts.ts`, an awning in `venueTrim.ts` and a room in `interiors/rooms/`. TypeScript fails the build until all of them exist.
- **Add something to the street**: build it in `streetModels.ts`, place it in `cityLayout.ts` and draw it in `StreetProps.ts`. The tests check that it stays out of people's way.
- **Reshape the city**: change `CITY` in `config.ts`, or the seed. The tests check that doors stay reachable, roads stay clear and towers don't overlap.
- **Retune the look**: bloom per level (`bloom` on each `Level`), target height and colour levels in `RENDER`, lens, framing and tilt-shift in `CAMERA` and `TITLE_SHOT`, night colours in `SKY_KEYS` (`CityLevel.ts`).
- **Add a character**: add a `Look` to `LOOKS` in `sprites.ts`. The sheet, the crowd and the sprite rows follow.
