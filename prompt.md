# The master prompt

One prompt for a game like Neon Pixel City: a small, rainy neon city in pixelated 3D that you walk through in your browser. Paste it into an AI coding tool. Change the list at the top and you get your own world in the same style.

![A street corner built from this prompt](docs/images/prompt-test.webp)

## How to use it

1. Install [Node.js](https://nodejs.org/) 22.12 or newer and make an empty folder.
2. Open the folder in an AI coding tool that can write files and run commands, for example Claude Code, Codex, Cursor or Gemini CLI. It helps a lot if the tool can also look at the running page.
3. Copy the prompt below with the button in its top right corner, change "My choices" if you like, and paste it. Or put this file in the folder and write: *Read prompt.md and build it.*
4. After step 4 the AI stops and shows you one street corner. Take your time there. We changed our whole look twice when the city already existed, and had to redo a lot of finished work.
5. When the chat gets long, start a new one in the same folder: *Read prompt.md and the code. Which step are we at? Go on from there.*

Say what you see in normal words, like "this looks like Minecraft" or "I can't read that sign". You don't have to know the cause. Finding it is the AI's job.

What to expect: we wrote this prompt after the game was finished, from its code and from our list of mistakes. The picture above is a test scene we built from this text alone, to check that its numbers and its code work. Nobody has built the whole city from it yet, so count on talking to your AI a lot. Our own city took from December 10 to December 20.

## The prompt

````text
Build me a small city that I can walk through in the browser, in pixelated 3D.

This text comes from a finished game. Its numbers and the code at the end work, so start from them
and don't invent your own. Read all of it before you begin.


# 1. My choices

Name       Neon Pixel City
World      A downtown square with a round koi pond, streets and towers around it, a skyline behind
Time       Night, from 20:00 to 05:00. One night takes 7 minutes, then it starts again
Weather    Rain. I can switch it off
Mood       Cosy and a little lonely, with dry humour in the short texts
Player     A courier: hood, glowing visor, delivery backpack, an LED umbrella when it rains
People     Townsfolk with umbrellas who mind their own business
Traffic    Sedans, taxis, vans and trucks, and a few flying cars above the streets
Colours    Dark blue-violet everywhere, plus eight neon colours: cyan 42e8e0, magenta f04fa8,
           purple 9b5de5, yellow f8df5b, orange ff955c, red f05d6c, green 65d68a, blue 3979d8
Places     Six places I can enter. Each has its own front, its own room and one thing to do:
           NEON NOODLES   orange    ramen bar      order a bowl
           PIXEL PALACE   magenta   arcade         insert a coin
           NULL SPACE     green     hacker den     jack in
           24/7 MART      yellow    corner shop    stare into the cooler
           HOME / 08      purple    small flat     pet the cat
           AFTERGLOW      cyan      night club     drop the bass

If I changed this list, keep all rules and numbers below and translate the rest: snow instead of rain,
boats instead of cars, paper lanterns instead of neon.


# 2. The look

Real 3D models, real light and a real camera, drawn with few, large, square pixels, so that every
frame could pass for hand-made pixel art.

- All pixels are the same size. The picture is about 360 rows high, and every painted surface has
  16 texels per metre. One unit is one metre.
- Things have a dark one-pixel outline, a light pixel along outer edges and a dark one in corners.
- Light falls in a few flat bands with dithered edges.
- Most of the frame is dark. Neon is small and bright, and the wet street mirrors it.
- The lens is long and looks down from above. The player is sharp, and whatever is far in front or
  behind is soft, like a photo of a model town.

It must not look like Minecraft (people and houses made of cubes), like flat 2D, or like a smooth 3D
game with a pixel filter over it.


# 3. Rules that always hold

- three.js, TypeScript in strict mode, Vite, Vitest, and a self-hosted pixel font (Press Start 2P from
  @fontsource). No other runtime packages.
- Everything is made in code: shapes, textures, sounds. No image, model or audio files. Nothing is
  loaded from other servers.
- The same seed always builds the same city. No Math.random() in anything that builds the world.
- 60 FPS on a laptop with integrated graphics, and never more than 60.
- The rules of the world (layout, traffic lights, cars, walkers, where things stand) live in modules
  that never import three.js, and each of them has tests.
- Every number I might want to change is in src/config.ts.


# 4. How to work with me

- If you must ask something, ask once, before you start. After that, decide and tell me what you chose.
- Follow the order in part 13. After each step run the type check and the tests, open the page and look
  at it. If you can't see the page, ask me for a screenshot.
- Look at it like a stranger would. Can I read the signs? Is anything washed out, floating, hidden or
  flickering? Fix that before the next step.
- Stop after step 4, show me the street corner, and wait until I like it.
- Only say that something works if you saw it or a test proves it. Tell me what you couldn't check.
- If something on screen is wrong and you don't know why, hide things one by one until it is gone.
- Commit or push only when I ask.


# 5. Files

src/config.ts      every number and colour
src/main.ts        start screen, page wiring
src/core/          seeded random numbers, collision grid, input, frame limiter, saved settings
src/sim/           traffic lights, cars, walkers (no three.js)
src/world/         cityLayout (no three.js), facades, shopfronts, street things, cars, rain, wet ground
src/render/        renderer, pictures, model builder, materials, player model, sprites
src/interiors/     the six rooms, a separate chunk that loads in the background
src/game/          main loop, player, camera, going in and out
src/audio/         sound
src/ui/            HUD, radar, options
tests/             one file per set of rules


# 6. From scene to pixels

1. Render innerHeight / scale rows, with scale = round(innerHeight / 360), at least 1 and at most 4.
   The canvas fills the window through CSS with image-rendering: pixelated. Pixel ratio 1, no
   antialiasing. Round the size up to whole pixels.
2. The scene goes into a HalfFloat render target that has a DepthTexture. Hand that target to
   EffectComposer, so both of its buffers carry depth.
3. UnrealBloomPass: strength 0.75, radius 0, threshold 1.05. Set bloomFactors to 1, 0.8, 0.4, 0.1,
   0.02. The default ones spread too far at this size and turn the night into grey fog.
4. Lens pass: outlines and depth of field in one shader (LENS in the reference code).
5. OutputPass, with ACES tone mapping and exposure 1.05.
6. Grade pass: vignette, light grain, 64 levels per colour with a 4 × 4 dither, fade to black (GRADE).


# 7. Pictures and models

- Picture is a small class around a byte array (RGBA, y up) with px, rect, box, line, disc, blit and
  text in 3 × 5 pixel letters. Alpha says how a texel behaves: 0 takes the object's paint colour, 128
  is plain, 129 to 253 glows more and more, 254 and 255 are moved by the shader (tickers, screens).
  So one texture holds car paint, metal, lit windows and neon. PAINTED in the reference code reads it.
- Textures: sRGB, NearestFilter when magnified, mipmaps when minified.
- Paint the light in. A panel gets a light line along its top and a dark one along its bottom.
- The model builder makes boxes, turned profiles, prisms, limbs, tubes and flat cut-outs. Their faces
  wear Pictures. It packs all Pictures of a thing onto one sheet and returns one geometry with one
  texture. Keep UVs 0.02 texels inside their Picture, or its neighbour on the sheet bleeds in.
- Model what changes the outline and paint the rest. Triangles: 50 to 250 for things in the street,
  about 200 for a car, 60 to 700 for a shopfront, about 4,300 for the player.
- Once a texel is smaller than a screen pixel, fade the pattern to its average colour. Otherwise the
  distance shimmers.


# 8. The city

Plan, all of it from the seed:
- 5 × 5 blocks of 36 m, roads 12 m wide, pavements 3 m wide and 0.16 m high. The middle block is the
  square: a round pond with a radius of 3.2 m, benches in a ring around it, lamps along the edge. Two
  more rings of blocks beyond the city limit are only skyline. A fence marks the limit.
- Blocks are cut into lots of 10 to 16 m with alleys of 1 m. A tower is
  max(8, (10 + random^1.7 * 75) * bias) metres high, with bias 1.15 in the middle and less further out.
  Some tall ones carry a second, narrower box.
- My six places are 20 m wide and 14 m deep. Four of them face the square, two are around a corner.
- A street lamp every 12 m, bus stops, vending machines, benches, bins, hydrants, cables with lanterns,
  steaming manholes. Try a spot, and reject it if it crowds a door, a lamp, a crossing or another thing.

Facades:
- One shader paints every wall on the 16 texel grid from its world position. All towers are one
  InstancedMesh without a texture.
- Ground floor 4.4 m, storeys 3.2 m, corner pillars 0.5 m, window bays at least 2.2 m wide. A window
  starts 0.35 m from the sides of its bay, 0.8 m above the floor and 0.55 m below the ceiling.
- Walls are 3b3763 with a little of the tower's own neon colour mixed in.
- Four kinds of wall: panels, bricks, ribbed metal, tiles. Windows show curtains, blinds, furniture or
  a flickering TV, and some have an AC unit under them. 62 percent of the bays along a street are
  shops, the others have their shutters down.
- Add real 3D details to the walls that face a street: window sills, AC units, balconies, awnings, fire
  escapes, pipes, and water tanks and antennas on the roofs. One InstancedMesh per kind.
- Shader and TypeScript must make the same choices, or a modelled sill hangs beside its painted window.
  Use an integer hash such as PCG for that. fract(sin(x)) differs between GPU and CPU.


# 9. Light, night and rain

- Walls, cars, street things and the ground all use CITY_LIGHT: a violet base, moonlight, a glow near
  the ground, and exactly three neon lights. A hundred places want to shine, so four times a second the
  three lights move to the sources that are nearest, measured relative to their reach. Never change the
  number of lights. three.js rebuilds its shaders when you do, and the game stutters.
- Make walls and things darker toward the ground: × 0.55 at 0 m, × 1 from 1 m up.
- The night, blended between these times:
    time    sky      horizon  fog      windows lit
    20:00   0c0a2a   8a3a6a   2a1438   62 %
    22:15   060719   4a1d5a   1a1030   55 %
    01:24   04051a   2a1450   120c28   36 %
    04:06   0a1030   1d4f6a   10203a   22 %
    05:00   like 20:00
- Fog: FogExp2 with density 0.0085, plus 0.006 in the rain.
- Wet ground: draw the street once more through a camera mirrored below the road (Mirror), then let the
  ground show that picture: sharp in puddles, smeared and grainy on asphalt and paving (WET). The
  puddles are the dark blobs of a small repeating noise picture. Asphalt is 232439, paving 413b64 with
  darker joints, and rain makes both a third darker.
- Rain: 5,200 short lines in a box of 70 × 36 × 70 m around the player, falling 26 m per second in the
  vertex shader. Splashes use the same formula, so each one appears where its drop lands: rings in
  puddles, little crowns on stone, nothing under the umbrella.


# 10. Cars and people

- All 16 crossings have traffic lights: 18 s green, 3 s yellow, 2 s red for everyone, then the other
  direction. Shift each crossing by its distance / 11 m/s, which gives the cars a green wave.
- About 110 cars drive on the right, one lane each way, 3 m from the middle line. They follow the
  Intelligent Driver Model: acceleration 2, comfortable braking 3, gap 2.2 m plus 1.3 s, never brake
  harder than 6.5, top speed 9 to 13.5 m/s. A car watches the nearest of these: the car in front, a
  stop line at red, a stop line at yellow if it can still stop comfortably, a person in its lane.
  Anyone who blocks a car for 2.5 s gets honked at.
- Seven people per block walk around it at 1 to 1.5 m/s. They cross only at crossings, only next to
  green traffic, and only if 11 s of green are left. Fewer are out late at night.
- People are pixel sprites on upright planes: 24 × 40 pixels, 23 pixels per metre, four steps each for
  front, back and side, all in one draw call. Only the player is a 3D figure. That keeps a crowd cheap
  and the player easy to find.


# 11. The player and the camera

- 1.7 m tall, built from round low-poly parts (capsules, turned profiles, rounded boxes). One
  SkinnedMesh with bones for hips, spine, chest, head, and thigh, knee, ankle, shoulder, elbow, hand on
  each side. The umbrella belongs to the same mesh.
- MeshToonMaterial with three steps (a gradientMap of 0.36, 0.66 and 1). Add 0.24 of the body's own
  colour as light, and cap the light at 1.35 times that colour. This keeps the player readable in dark
  streets and bright rooms. Visor, seams and soles glow 2.3 times their colour. The clothes are
  lighter than the street.
- The toon material needs lights that three.js knows: a HemisphereLight (6a4a9a above, 0a0a18 below,
  0.9), a moon (9db4ff, 0.7), and three PointLights that move together with the three neon lights.
- Idle with breathing, jog at 4.6 m/s, sprint at 9 m/s, jump at 6.2 m/s with gravity 19, umbrella up
  in the rain. The walk cycle moves with the distance covered, 1 m per step jogging and 1.7 m
  sprinting, so feet don't slide. Hips rise between steps, so feet don't sink.
- Camera: 30 degree lens, 14 m away (9 to 28), looking down 34 degrees (17 to 63) at a point 1.1 m
  above the feet. Dragging turns it, the wheel zooms, and it follows softly.
- Sharp zone 4.5 m around the player, tilt-shift 0.38.
- Whatever stands between camera and player dissolves in a dither pattern (SEE_THROUGH, radius 2.6 m).
- Near plane: camera distance minus 9 m, at least 4 m, but never so far that it cuts into the street
  at the bottom of the frame.


# 12. Rooms, HUD, sound

- Rooms are 12 to 18 m wide, 9 to 12 m deep and 3.4 to 4.6 m high. Walls face inward, so the camera
  looks through the ones it is behind. Hide what hangs on those. 34 degree lens, 12 m away.
- Every room has painted walls, furniture from the model builder, something that moves on its own
  (steam, screens, a cat), and the one thing to do from my list.
- A door fades to black in 0.28 s, changes the level and fades back. Outside again, the camera starts
  on the street side, looking at the door.
- HUD: a round radar that turns with the camera, a compass with the distance to each place, a clock,
  a "places 2/6" counter, a name card when I go in, a floating diamond over each door.
- Options open beside the running game and are remembered: pixel size, outlines, glow, reflections,
  lens blur, grain, rain, three volumes, camera speed, inverted Y, FPS limit.
- Start screen: the camera circles the pond behind the title, then swings down to the player.
- Sound through Web Audio, off until I press a button: a slow pad (Am7, Fmaj7, G7, Em7, 8 s each),
  filtered noise as rain, footsteps that splash, horns, and a club beat at 124 bpm that is dull through
  the wall (low-pass at 220 Hz) and clear inside.
- Keys: WASD or arrows, Shift to run, Space to jump, E to interact, Esc for options. On touch screens
  the left half walks and the right half looks. If the system asks for reduced motion, keep the start
  camera still.


# 13. Order of work

 1. Project, renderer, all of part 6, with some boxes, a glowing sign and a dark floor.
    I see square pixels, outlines, and a glow that stays close to the sign.
 2. Pictures, model builder, painted material. A vending machine and a car as a test.
    I see both next to a 1.7 m box, with pixels of the same size everywhere.
 3. The city plan as plain data with tests (doors reachable, roads clear, nothing overlaps), drawn as
    grey boxes. I walk a 1.7 m box around the whole city and can't walk into anything.
 4. One finished corner: facades, one painted shopfront, lamps, night light, wet ground, rain, camera,
    see-through window. STOP and show me.
 5. The whole city in that quality: all fronts, 3D details, street furniture, the pond, the skyline.
 6. The player model with all its moves.
 7. Traffic lights, cars and people. Rules and tests first, then the drawing.
 8. The six rooms.
 9. HUD, radar, options, start screen, touch controls, sound.
10. Measure, fix, look at every street and every room once more, write a README.


# 14. Speed

Budget for the busiest street at 640 × 360 on integrated graphics, mirror included: 8 ms GPU and 8 ms
CPU per frame, 160 draw calls, 450,000 triangles.

- Use InstancedMesh for everything that appears more than a few times.
- One mesh and one texture per thing.
- The mirror image leaves out the small 3D details of the facades. Nobody misses them in a puddle.
- Cap the frame rate with time slots: when a frame is drawn, the next slot is one interval after the
  last slot, not after now. That gives an even 60 on a 144 Hz screen too.
- Two windows of 2 s in a row below 45 FPS: make the pixels one step larger. Eight windows in a row at
  the cap: one step back. Throw away a window that contains a frame longer than 0.25 s, because the tab
  was hidden.


# 15. Mistakes we made

- A large glowing surface is only a white patch. Paint shelves, goods and people into a shop window
  and let small parts glow. Letters need a dark plate behind them and a glow of 1.2 to 1.6.
- Painted reflections (stripes, blobs) look fake at once. Render the mirror image.
- Dithering covers a whole car door in checks. Cars get hard bands without dither.
- Cars float without undersides and contact shadows.
- A solid ledge seen from inside covers half the screen. Leave out faces the camera can get behind.
- A glowing lamp head right in front of the lens is a bright streak across the picture. Give lamps a
  dark housing, with the light underneath.
- Mirrored parts turn their triangles inside out. Half the wheels of our cars were invisible.
- Random bumps on a lumpy shape must depend on the position of the corner. Otherwise corners that
  belong together drift apart and the shape tears open.
- Rejecting bad spots can reject every spot. We had no bins and no bus stops and didn't notice. Count
  what you place, and test the count.
- Steam right in front of the camera fills the screen. Limit its size and fade it out near the lens.
- Every light must also be on the layer the mirror camera draws, or three.js rebuilds its shaders
  twice per frame.
- GPUs slow their clock when there is little to do, so single timings mislead. Compare two versions
  right after each other.


# 16. Done means

- I can walk from the square into all six places, do the thing there and come out again.
- Cars stop at red, people cross when it is their turn, nobody walks through anything solid.
- Every sign is readable from where I would stand to read it.
- The busiest street stays within the budget of part 14.
- Type check, tests and build pass, the console is clean, and nothing is loaded from other servers.
- You looked at every street and every room yourself, and told me what is still weak.


# 17. Reference code

This file works with three.js r187. Use it as it is.

```ts
// src/render/look.ts
import * as THREE from 'three';

export const BAYER = /* glsl */ `
float bayer4(vec2 p) {
  ivec2 i = ivec2(mod(p, 4.0));
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (m[i.x + i.y * 4] + 0.5) / 16.0;
}`;

/** Lens pass: outlines and depth of field. tDepth is the depthTexture of the composer's read buffer. */
export const LENS = /* glsl */ `
#include <packing>
uniform sampler2D tColor, tDepth;
uniform vec2 uTexel;             // 1 / render size
uniform float uNear, uFar;       // of the camera
uniform float uFoot;             // 2 * tan(fov / 2) / rows: metres per pixel, one metre away
uniform float uFocus, uRange;    // distance to the player, size of the sharp zone
uniform float uTilt, uMaxBlur;   // tilt-shift; largest blur in pixels: 5.5 * rows / 540
varying vec2 vUv;
float depthAt(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar); }
float blurAt(vec2 uv) {
  float d = depthAt(uv) - uFocus;
  float far = smoothstep(uRange * 1.5, uRange * 8.0, d);
  float near = smoothstep(uRange * 0.6, uRange * 2.0, -d);
  return max(max(far, near), smoothstep(0.22, 0.5, abs(uv.y - 0.46)) * uTilt);
}
vec3 outline(vec3 col) {
  float d = depthAt(vUv);
  vec2 x = vec2(uTexel.x, 0.0), y = vec2(0.0, uTexel.y);
  // About 0 on flat surfaces, positive if this pixel is nearer than its neighbours, negative in corners.
  float lx = (depthAt(vUv - x) + depthAt(vUv + x)) * 0.5 - d;
  float ly = (depthAt(vUv - y) + depthAt(vUv + y)) * 0.5 - d;
  float hi = max(lx, ly), lo = min(lx, ly);
  float px = d * uFoot;
  float limit = max(0.07, px * 4.0);
  float rim = step(limit, hi);
  float edge = step(px * 0.4, hi) * (1.0 - rim);
  float corner = step(px * 0.4, -lo) * step(-lo, limit) * (1.0 - rim);
  float k = (1.0 - smoothstep(45.0, 140.0, d)) * step(d, uFar * 0.95);
  float neon = smoothstep(0.9, 1.8, dot(col, vec3(0.299, 0.587, 0.114))); // neon gets no ink
  col = mix(col, col * 0.22 + vec3(0.012, 0.004, 0.03), rim * k * (1.0 - neon));
  return col * (1.0 + 0.3 * edge * k * (1.0 - neon)) * (1.0 - 0.3 * corner * k);
}
void main() {
  float c = blurAt(vUv);
  vec3 sum = outline(texture2D(tColor, vUv).rgb);
  float weight = 1.0;
  if (c > 0.02) {
    for (int i = 0; i < 14; i++) {
      float a = (float(i) + 0.5) * 2.39996;
      vec2 at = vUv + vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 14.0) * c * uMaxBlur * uTexel;
      float w = clamp(blurAt(at) / c, 0.0, 1.0); // sharp things must not smear into the blur
      sum += texture2D(tColor, at).rgb * w;
      weight += w;
    }
  }
  gl_FragColor = vec4(sum / weight, 1.0);
}`;

/** Last pass, after OutputPass. uFade = 1 is black. */
export const GRADE = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uTime, uFade;
varying vec2 vUv;
${BAYER}
void main() {
  vec2 q = vUv - 0.5;
  vec3 c = texture2D(tDiffuse, vUv).rgb * (1.0 - dot(q, q) * 0.85);
  vec2 seed = gl_FragCoord.xy + floor(mod(uTime * 24.0, 997.0));
  c += (fract(sin(dot(seed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.012;
  c = floor(c * 64.0 + bayer4(gl_FragCoord.xy)) / 64.0;
  gl_FragColor = vec4(c * (1.0 - uFade), 1.0);
}`;

/** The light on every surface of the city. Needs BAYER. n: normal, at: world position, cell: texel. */
export const CITY_LIGHT = /* glsl */ `
uniform vec3 uMoonDir;           // normalize(vec3(-0.45, 0.62, -0.5))
uniform vec3 uSky;               // the horizon colour
uniform vec3 uLightPos[3];
uniform vec3 uLightColor[3];     // neon colour * strength, about 1.3 for a shop sign
uniform float uLightRange[3];    // about 20 m for a shop sign
vec3 cityLight(vec3 n, vec3 at, vec3 tint, vec2 cell) {
  float edge = bayer4(cell);
  vec3 light = vec3(0.255, 0.225, 0.39) + uSky * 0.6 * clamp(at.y / 50.0, 0.0, 1.0);
  light += vec3(0.33, 0.36, 0.55) * max(dot(n, uMoonDir), 0.0);
  float street = floor((1.0 - smoothstep(0.0, 7.0, at.y)) * 4.0 + edge) / 4.0;
  light += mix(vec3(1.0, 0.55, 0.62), tint, 0.5) * 0.6 * street * step(abs(n.y), 0.5);
  for (int i = 0; i < 3; i++) {
    vec3 to = uLightPos[i] - at;
    float d = length(to);
    float pool = pow(clamp(1.0 - d / uLightRange[i], 0.0, 1.0), 2.0) * max(dot(n, to / max(d, 0.001)), 0.0);
    light += uLightColor[i] * floor(pool * 5.0 + edge) / 5.0;
  }
  return light;
}`;

/** Colour of the texel t of a Picture on an object with this paint colour, in this light. */
export const PAINTED = /* glsl */ `
vec3 painted(vec4 t, vec3 paint, vec3 light) {
  float look = (t.a * 255.0 - 128.0) / 125.0; // -1 takes the paint, 0 is plain, 1 glows most
  float glow = max(look, 0.0) * 3.0;
  vec3 albedo = t.rgb * mix(vec3(1.0), paint, clamp(-look, 0.0, 1.0));
  return albedo * (light * max(1.0 - glow * 2.0, 0.0) + glow);
}`;

/** Call first in every material that can hide the player. Needs BAYER. */
export const SEE_THROUGH = /* glsl */ `
uniform vec3 uCutA, uCutB;       // camera, and the player's chest
uniform float uCutR;             // 2.6 in the street, 1.3 in rooms
void seeThrough(vec3 at) {
  vec3 ab = uCutB - uCutA;
  float t = clamp(dot(at - uCutA, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0);
  float r = uCutR * mix(1.35, 1.0, t);
  float cut = (1.0 - smoothstep(r * 0.55, r, length(at - uCutA - ab * t))) * (1.0 - smoothstep(0.86, 0.93, t));
  if (cut > bayer4(gl_FragCoord.xy)) discard;
}`;

/**
 * The street as the wet ground sees it. Put everything that stands in the street, and every light, on
 * layer 1 as well. The ground itself, the rain and flat shadows stay off it.
 */
export class Mirror {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    magFilter: THREE.NearestFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
  });
  private readonly camera = new THREE.PerspectiveCamera();
  readonly uniforms = { uMirror: { value: this.target.texture }, uMirrorVP: { value: new THREE.Matrix4() } };

  constructor() {
    this.camera.layers.set(1);
  }

  /** Call before drawing the frame itself. */
  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, view: THREE.PerspectiveCamera): void {
    const size = gl.getDrawingBufferSize(new THREE.Vector2());
    if (this.target.width !== size.x || this.target.height !== size.y) this.target.setSize(size.x, size.y);
    const ahead = view.getWorldDirection(new THREE.Vector3());
    const cam = this.camera;
    cam.position.set(view.position.x, -view.position.y, view.position.z);
    cam.lookAt(cam.position.x + ahead.x, cam.position.y - ahead.y, cam.position.z + ahead.z);
    cam.projectionMatrix.copy(view.projectionMatrix);
    cam.projectionMatrixInverse.copy(view.projectionMatrixInverse);
    cam.updateMatrixWorld();
    this.uniforms.uMirrorVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    gl.setRenderTarget(this.target);
    gl.render(scene, cam);
    gl.setRenderTarget(null);
  }
}

/** For the ground. groundTexel() gives the texel at p, wetGround() puts the reflection on its colour. */
export const WET = /* glsl */ `
uniform sampler2D uMirror;
uniform mat4 uMirrorVP;
uniform float uWet, uTime;
// 16 texels per metre nearby, larger ones far away, so that none is smaller than a screen pixel.
void groundTexel(vec2 p, out vec2 cell, out vec2 centre) {
  float px = max(max(fwidth(p.x), fwidth(p.y)) * 16.0, 0.0001);
  float size = exp2(max(0.0, ceil(log2(px * 0.8)))) / 16.0;
  cell = floor(p / size);
  centre = (cell + 0.5) * size;
}
vec3 mirrored(vec3 at, vec2 shift, float blur) {
  vec4 c = uMirrorVP * vec4(at, 1.0);
  return textureLod(uMirror, c.xy / c.w * 0.5 + 0.5 + shift, blur).rgb;
}
vec3 wetGround(vec3 col, vec3 at, vec2 cell, vec2 centre, bool puddle) {
  float graze = pow(1.0 - max(normalize(cameraPosition - at).y, 0.0), 2.0);
  if (puddle) {
    vec2 wave = vec2(sin(dot(cell, vec2(0.7, 1.1)) + uTime * 5.0), sin(dot(cell, vec2(1.3, -0.5)) + uTime * 4.1));
    vec3 image = mirrored(at, wave * vec2(0.0022, 0.0035) * uWet, 0.0) * vec3(0.86, 0.93, 1.05);
    return mix(col * 0.5, image, 0.4 + 0.6 * graze);
  }
  // Rough ground: each texel mirrors a blur of what is above and below it, so lights smear toward the viewer.
  float r = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 5; i++) {
    float t = (float(i) + r) * 0.2 - 0.45;
    sum += mirrored(vec3(centre.x, at.y, centre.y), vec2(0.0, t * 0.3), 2.5) * (1.0 - abs(t) * 1.5);
  }
  return col + sum * 0.32 * (0.75 + 0.5 * r) * uWet * (0.1 + 0.5 * graze);
}`;
```
````

## Other worlds

These are ideas for your own list. We haven't built them.

| | Harbour town | Mountain village in winter |
| --- | --- | --- |
| World | A quay with fishing boats, narrow lanes behind it, a lighthouse | A square with a frozen fountain, wooden houses, a lift up the slope |
| Time and weather | Before sunrise, fog | Blue hour, snow |
| Player | A postwoman with a lantern | A baker with a sledge |
| Traffic | Boats, bicycles, a tram | Snow ploughs, sledges |
| Colours | Grey-blue, with orange and green lamps | Dark blue, with warm yellow windows |
| Places | Fish market, net loft, harbour pub, chandler, lighthouse, tram depot | Bakery, ski workshop, chapel, sauna, post office, hut |

[The problems we ran into](docs/problems.md) explains the mistakes in part 15 with pictures, and [how it works](docs/how-it-works.md) shows where each part lives in our code.
