# How it works

- [One frame in six steps](#one-frame-in-six-steps)
- [Painted in code](#painted-in-code)
- [The rules of the city](#the-rules-of-the-city)
- [Speed](#speed)
- [Where things are in the code](#where-things-are-in-the-code)
- [Change it](#change-it)

## One frame in six steps

This is the same moment on the road in front of Neon Noodles. Each picture adds one thing.

| 1. Plain 3D | 2. Big pixels |
| --- | --- |
| ![The courier with an umbrella on a dark road, with smooth edges](images/frame-1.webp) | ![The same picture with visible square pixels](images/frame-2.webp) |
| The street, drawn with every pixel the window has. | We draw only about 360 rows and enlarge them without smoothing.<br>One pixel becomes a block of 2 × 2 in a 720p window and 3 × 3 in a 1080p one. |

| 3. Light in bands | 4. Outlines |
| --- | --- |
| ![The light on the road now fades in a checker pattern](images/frame-3.webp) | ![The courier now has dark lines around arms, legs and backpack](images/frame-4.webp) |
| Light fades in a few flat steps.<br>Where two steps meet, their pixels mix in a checker pattern. This is called dithering. | Where the distance to the camera jumps, the nearer pixel turns dark.<br>Edges that point toward you get a lighter pixel, inner corners a darker one. |

| 5. The wet street | 6. Glow, lens and film |
| --- | --- |
| ![The road mirrors a noodle shop, and a puddle shows the courier and a red sign](images/frame-5.webp) | ![The finished picture, softer at the top and bottom](images/frame-6.webp) |
| The street is drawn a second time from below the road.<br>Puddles show that picture sharply, wet asphalt shows it blurred and broken up. | Neon glows, and whatever is far in front of the courier or behind them gets blurry.<br>A little grain and darker corners finish the picture. |

The graphics card works in a slightly different order. It draws the mirror picture first and then the street, with the light bands and the reflections already in it. Glow, outlines and lens blur work on the finished picture, followed by tone mapping (it squeezes very bright light into what a screen can show) and the film look.

| Step | File |
| --- | --- |
| Number of rows, outlines, glow, lens, film | [`src/render/Renderer.ts`](../src/render/Renderer.ts) |
| Light bands on walls, cars and street furniture | [`src/render/materials.ts`](../src/render/materials.ts) |
| Mirror, puddles, light on the ground | [`src/render/wetGround.ts`](../src/render/wetGround.ts) |

## Painted in code

There are no image files in the game. When it starts, code paints every surface into small pictures with 16 texels per metre (a texel is one pixel of a texture). Besides its colour, each texel stores in its alpha channel how it behaves:

| Alpha | What the texel does |
| --- | --- |
| 0 | takes the colour of the object, so one picture is enough for cars of any colour |
| 128 | nothing special, it is lit like any surface |
| 129 to 253 | glows, at most three times as bright as its colour |
| 254 | scrolls like an LED sign |
| 255 | is animated by the shader: brake lights, screens, flickering tubes |

[`Modeller`](../src/render/Modeller.ts) builds shapes with few triangles and wraps them in these pictures. It packs all pictures of a thing onto one sheet, so a vending machine, or a whole room, is one mesh with one texture. How you make a model with it yourself is in [the model guide](3d-models.md).

The house walls work differently. A shader calculates their bricks, curtains, lit rooms and flickering TVs for every pixel, because the skyline has about 82,000 windows. Only what sticks out is a model: about 9,500 sills, balconies, fire escapes, AC units, pipes and water tanks. The shader and the models use the same grid and the same random numbers, so an AC unit always hangs under a window.

## The rules of the city

![Six views of the streets: shops, traffic, the pond, a bus stop](images/streets.webp)

The city comes from one number, the seed. The same seed always builds the same 5 × 5 blocks, down to the last bin. Change it in [`src/config.ts`](../src/config.ts) and you get another city.

- The 16 crossings have traffic lights that go from green to yellow to red for everyone. On the avenues each light turns green a little later than the one before it, so a car that drives east and catches one green catches the next one too.
- 112 cars follow the car in front of them at a safe distance. They brake for yellow and red, stop when you step onto the road, and honk if you stay there.
- 175 people cross only at crosswalks, only on green, and only if there is enough time left to reach the other side. They open umbrellas in the rain, and late at night there are fewer of them.
- The night runs from 20:00 to 05:00. The sky, the fog and the number of lit windows change with the hour.

All of this is in [`src/sim/`](../src/sim) and [`src/world/cityLayout.ts`](../src/world/cityLayout.ts). Those files know nothing about three.js, so the tests can play through minutes of street life without drawing anything.

## Speed

- A few big pixels are cheaper than many small ones. In a 720p window we draw a quarter of the pixels.
- Things that look alike are drawn together. About 14,000 objects take only 70 calls to the graphics card (this is called instancing), and each crowd is one of them.
- A model is one mesh. The courier, umbrella included, is a single call, and a whole room takes about 40.
- The mirror picture leaves out the small details on the walls, which you couldn't make out in a puddle.
- Exactly three lights are real. They move to the neon signs that matter most where you stand.
- Rain runs on the graphics card: 5,200 drops and their splashes from one formula.
- The rooms load 2.5 seconds after the start, so the city appears sooner.
- The game never draws more than 60 frames per second. If it can't reach 45 for a while, it makes the pixels one step bigger, and goes back when there is time to spare.

We measured this in a 1280 × 720 window on a computer without a separate graphics card (AMD Vega 11). Each number is the median of 60 frames, and the mirror is included. At 60 frames per second there are 16.7 ms for each.

| | Street | Title screen | Rooms |
| --- | --- | --- | --- |
| Graphics card | 4.1 to 4.8 ms | 5.1 ms | 2.1 to 2.4 ms |
| Processor | 4.6 to 5.1 ms | 4.7 ms | 0.4 to 1.6 ms |
| Draw calls | 152 to 159 | 171 to 187 | 41 to 46 |
| Triangles | 424,000 | 425,000 | 12,000 to 18,000 |

The browser downloads about 270 kB before you can play, and 35 kB more for the rooms:

| Part | Compressed |
| --- | --- |
| three.js | 158 kB |
| Game | 79 kB |
| Painting code, shared with the model page | 18 kB |
| Pixel font | 12.5 kB |
| Styles | 3.4 kB |

## Where things are in the code

```
src/
  config.ts              every number you may want to change: colours, city, cameras, shops
  main.ts                start: font, buttons, title screen
  core/                  input, collisions, frame limiter, saved settings, random numbers
  sim/                   traffic lights, cars, people (no three.js in here)
  game/
    Game.ts              the loop, walking in and out of shops, quality
    Level.ts             what a level has to provide
    Player.ts            moves the courier
    CameraRig.ts         the camera that circles the courier
    TitleShot.ts         the title screen's orbit around the pond
  world/
    cityLayout.ts        where everything stands (no three.js)
    facade.ts            the window grid that the wall shader and the models share
    facadeLayout.ts      where balconies, pipes and roof tanks go (no three.js)
    CityLevel.ts         turns the layout into a scene, night colours, the three lights
    FacadeDetail.ts      models on the walls and roofs
    venueFronts.ts       the six painted shopfronts
    venueTrim.ts         their awnings, signs and door frames
    plaza.ts             the koi pond
    streetModels.ts      lamps, benches, bus stops, vending machines
    StreetProps.ts       puts them on the pavement, with shadows and light
    StreetLife.ts        runs src/sim/ and draws the result
    carModels.ts         cars and their paint
    CarRenderer.ts       draws them, with brake lights and headlights
    SignalRenderer.ts    draws the traffic lights
    Rain.ts              drops, splashes, footsteps in puddles
    Traffic.ts           flying cars
    cityLimit.ts         the fence at the edge
  interiors/
    RoomKit.ts           the workshop for building rooms
    room.ts              what a room has to provide
    InteriorLevel.ts     makes a room playable, with a way out
    roomMaterials.ts     walls, mirror floors, screens that run tiny programs
    rooms/               noodle, arcade, hacker, shop, apartment, club
  render/
    Renderer.ts          the frame in six steps
    picture.ts           the pixel pictures described above
    brushes.ts, stamps.ts  signs, tiles, shelves, people, posters
    atlas.ts             packs pictures onto one sheet
    Modeller.ts          shapes that wear pictures
    materials.ts         walls, painted models, sky, steam, the see-through hole
    wetGround.ts         mirror, road, light on the ground
    CourierModel.ts      the courier
    sprites.ts           the other people and their umbrellas
    SpriteBatch.ts       draws a crowd in one call
  audio/AudioEngine.ts   music, rain, footsteps
  ui/                    display, radar, options menu
  viewer/                the model page
models/                  the 3D models as .glb files, and the model page
tools/                   turns the game's models into .glb files
tests/                   run them with npm test
docs/                    this page, the problems, the model guide
prompt.md                the master prompt
```

## Change it

- To add a shop, add an entry to `LANDMARKS` in `config.ts`. The build then fails until the shop has a front (`venueFronts.ts`), an awning (`venueTrim.ts`) and a room (`interiors/rooms/`), so you can't forget one.
- To put something new on the street, follow [the model guide](3d-models.md). It goes through every step with a phone booth.
- To reshape the city, change `CITY` in `config.ts`. The tests check that you can still reach every door, that the roads stay free and that no towers overlap.
- To change the look, try `RENDER` in `config.ts` (rows, colours), `bloom` in each level (glow), `CAMERA` (lens and distance) and `SKY_KEYS` in `CityLevel.ts` (night colours).
- To add a person, add a `Look` to `LOOKS` in `sprites.ts`.
