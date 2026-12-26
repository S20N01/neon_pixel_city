# Neon Pixel City

[![Checks](https://github.com/S20N01/neon_pixel_city/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/S20N01/neon_pixel_city/actions/workflows/ci.yml)
[![Play it online](https://img.shields.io/badge/play-online-f04fa8)](https://neon-pixel-city.vercel.app)
[![MIT licence](https://img.shields.io/badge/licence-MIT-42e8e0)](LICENSE)

[![The camera circles a glowing koi pond on a rainy plaza, with neon signs all around](docs/images/hero.webp)](https://neon-pixel-city.vercel.app)

A small neon city in the rain that runs in your browser. You are a courier, it is night, six places are still open, and twelve parcels have to get across town. The buildings, people, cars, signs and music are all made in code.

- [Play it](https://neon-pixel-city.vercel.app)
- [Look at the 3D models](https://neon-pixel-city.vercel.app/models/) and download them
- [Build your own city](prompt.md) with our master prompt

This is also a repo to learn from. We wrote down what we used and why, and which problems we ran into, so you can build something similar with fewer detours.

## What we used, and why

| What | Why |
| --- | --- |
| [three.js](https://threejs.org/) | Our first try was a flat city seen from above, made with Phaser. We wanted real depth, and three.js draws 3D in the browser and lets us write our own shaders. |
| Our own shaders | A shader is a small program that runs on the graphics card. Ours paint the walls, the wet road, the outlines and the rain. The skyline has about 70,000 windows, far too many to build as models. |
| Models and pictures made in code | The download stays small, everything has the same pixel size, and there are no licences to keep track of. |
| [TypeScript](https://www.typescriptlang.org/), strict | It finds mistakes before the game runs. If we add a shop and forget its room, the build fails. |
| [Vite](https://vite.dev/) | It shows a change in the browser as soon as we save. For the finished game it splits the code, so the rooms can load later. |
| Web Audio | The browser itself makes the music, the rain and the footsteps, so there are no sound files. |
| [Vitest](https://vitest.dev/) | It checks the rules without opening a browser: traffic lights, cars, people, doors you must be able to reach. |
| [Press Start 2P](https://fontsource.org/fonts/press-start-2p) | A pixel font. It is part of the download, so the game never asks Google for it. |
| [Vercel](https://vercel.com/) | Puts every push to `main` online. |
| [Claude Code](https://claude.com/claude-code) | The AI tool that wrote the code with us, step by step. |

## How the look works

| Plain 3D | The same moment in the game |
| --- | --- |
| ![The courier on a dark, empty road](docs/images/frame-1.webp) | ![The same road mirrors a noodle shop and a red neon sign](docs/images/frame-6.webp) |

In between there are bigger pixels, light in flat bands, dark outlines, a road that mirrors the street, and some glow. [How it works](docs/how-it-works.md) adds them one at a time, with a picture for each, and shows where everything is in the code.

## The problems we ran into

| December 10 | December 20 |
| --- | --- |
| ![First version: a figure made of cubes in front of glowing squares](docs/images/look-1.webp) | ![Today: a painted arcade, a truck and a road full of reflections](docs/images/look-4.webp) |

- It looked like Minecraft, because we had built everything from boxes. We tried flat pixel-art people next, and then the pixelated 3D you see now.
- The neon glow turned the black night grey and made the signs unreadable. We nearly switched off its two widest blurs.
- Every reflection we painted on the road looked fake. Now the game draws the street a second time from below, and the puddles show that picture.
- Something dark kept covering half the screen near houses. We guessed wrong twice, then hid one thing after the other until we found it.
- For a while the city had 0 bins and 0 bus stops, and nothing warned us. Now a test counts them.

[All the problems](docs/problems.md), with causes, fixes and more pictures.

## The 3D models

[![Twelve of the models: courier, cars, lamps, a noodle shop, koi](docs/images/models.webp)](https://neon-pixel-city.vercel.app/models/)

There are 58 of them, and you may use them in your own projects. Take them from the [model page](https://neon-pixel-city.vercel.app/models/) or the [models](models) folder. They are `.glb` files, which Blender, Godot, Unity, Unreal and three.js can read.

[The model guide](docs/3d-models.md) shows how to make your own, in code or by hand, and where to find free ones.

## Build your own: the master prompt

[![A rainy street corner with a neon laundry, built from the prompt](docs/images/prompt-test.webp)](prompt.md)

[prompt.md](prompt.md) is one long prompt for an AI coding tool. It holds our numbers, our rules and the code for the look. You change a short list at the top (the world, the weather, the player, the places) and paste it.

We built the street corner above from its text to test it. Nobody has built a whole city from it yet.

## Run it yourself

You need [Node.js](https://nodejs.org/) 22.12 or newer.

```bash
git clone https://github.com/S20N01/neon_pixel_city.git
cd neon_pixel_city
npm install
npm run dev
```

Then open the address it prints, usually `http://localhost:5173`. The model page is at `/models/`.

| Command | What it does |
| --- | --- |
| `npm test` | runs the tests |
| `npm run build` | checks the types and builds the finished game into `dist/` |
| `npm run models` | writes the 3D models into `models/` again |

### What is in the folders

| Folder or file | What it is |
| --- | --- |
| [`src`](src) | the game, and the page that shows the models |
| [`models`](models) | the 3D models as `.glb` files |
| [`public`](public) | the icon in the browser tab, the picture for shared links |
| [`docs`](docs) | how it works, the problems, the model guide |
| [`prompt.md`](prompt.md) | the master prompt |
| [`tools`](tools) | writes the models from the code |
| [`tests`](tests) | what `npm test` runs |

## Controls

| Key | Action |
| --- | --- |
| WASD or arrows | walk (hold Shift to run) |
| Space | jump |
| Drag the mouse, or Q and C | look around |
| Mouse wheel | zoom |
| E or Enter | go inside, use things |
| N, or click the radar | open the map of the whole city |
| O or Esc | options |
| R, M, P, H | rain, sound, pixel size, help |
| V | switch to the older HD-2D look and back |

On a touch screen, drag on the left half to walk and on the right half to look. Tap the radar for the map.

![Six rooms: noodle bar, arcade, club, hacker den, corner shop, flat](docs/images/rooms.webp)

## Questions and changes

Are you stuck, or did you find a mistake? [Open an issue](https://github.com/S20N01/neon_pixel_city/issues/new/choose). Beginner questions are welcome. If you want to change something, read [how to contribute](.github/CONTRIBUTING.md) first.

## Licence

[MIT](LICENSE). Use the code and the models for whatever you like, and keep the licence text with them. The font has its own licence, the [SIL Open Font License](https://openfontlicense.org/).
