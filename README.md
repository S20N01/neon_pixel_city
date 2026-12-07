# Neon Pixel City

A tiny, atmospheric top-down cyberpunk city built with Phaser 3, TypeScript (strict mode), and Vite. It is a static client-side game: no account, server, backend, quests, combat, score, or multiplayer.

## Run it

```bash
npm install
npm run dev
```

Create a production build with `npm run build`; preview it with `npm run preview`.

## Controls

- Desktop: WASD or arrow keys to walk; E or Space near a doorway to enter/leave.
- Touch devices: on-screen D-pad and A action button.
- RAIN toggles rain. SOUND toggles a minimal Web Audio tone; it is off by default and only starts after the button is pressed.

## Project layout

- `src/config/game.ts` — internal resolution, tile size, movement/ambience constants, the shared 24-color palette, and building registry.
- `src/scenes/` — boot, city, and interior scenes.
- `src/entities/Player.ts` — player movement and input state.
- `src/systems/ProceduralArt.ts` — generated placeholder textures; this is the replacement seam for a future atlas loader.
- `src/systems/MapFactory.ts` — city layout, building shells, collision bodies, signs, and props.
- `src/systems/Ambience.ts` — stepped time tint, pooled rain drops, and optional Web Audio.
- `src/maps/city.json` — Tiled-compatible map scaffold (64×64, 16px tiles). The current prototype creates its playable geometry procedurally in `MapFactory` so it can run without external assets.

## Add a building

1. Add a record to `BUILDINGS` in `src/config/game.ts`. Choose a unique `id`, a name, a subtitle, a palette key, and tile coordinates that do not overlap existing buildings.
2. Add that `id` to the `BuildingId` union automatically by keeping it in the `BUILDINGS` array (the type is derived from the array).
3. Add interior-specific furniture or layout in `InteriorScene.ts`, branching on `buildingId`.
4. `MapFactory` reads the registry and creates the shell, sign, collision footprint, and doorway. The interior scene receives the building ID and returns to the corresponding exterior door.

## Edit the map

`src/maps/city.json` is the Tiled-compatible 64×64 map scaffold. To move the current procedural buildings, update their tile coordinates in `src/config/game.ts`. To move toward a fully authored Tiled workflow, export tile layers/object layers from Tiled and replace `MapFactory`'s procedural ground and object placement with a loader that reads those layers. Keep tile size at 16px and preserve the palette indices/material mapping.

## Replace placeholder art

`ProceduralArt.create()` owns all current generated textures. Replace its implementation with a loader/atlas adapter that registers the same texture keys (`player`, `floor`, `road`, `wall`, `vending`, `prop`, and `rain-drop`) or update their consumers together. Keep nearest-neighbor sampling, integer source pixels, and the shared palette in `game.ts`. Sprite-sheet animations can be added to `Player` without changing scene responsibilities.

## Pixel pipeline notes

The game uses a 320×180 logical canvas, Phaser FIT scaling, pixel-art rendering, round pixels, a 16px tile grid, and CSS `image-rendering: pixelated`. The canvas uses an integer CSS scale factor and is letterboxed. On viewports smaller than 320×180, it remains at native size and the outer viewport may crop; fractional downscaling is deliberately avoided to preserve crisp pixels. Avoid CSS filters, blur, fractional sprite scaling, and non-pixel fonts.
