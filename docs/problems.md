# The problems we ran into

The bugs and wrong turns that taught us something, with the cause and the fix. If you build something like this, you will meet many of them.

- [Finding the look](#finding-the-look)
- [Light and glow](#light-and-glow)
- [The wet street](#the-wet-street)
- [The camera](#the-camera)
- [Models and movement](#models-and-movement)
- [The rules of the city](#the-rules-of-the-city)
- [Speed](#speed)
- [Tools and code](#tools-and-code)
- [What we would do differently](#what-we-would-do-differently)

## Finding the look

We built this city more than once. These four pictures show the same spot in front of the arcade.

| 1. December 10 | 2. HD-2D |
| --- | --- |
| ![Version 1: a cube figure in front of flat glowing windows](images/look-1.webp) | ![Version 2: a pixel-art sprite under an umbrella that glows white](images/look-2.webp) |
| People made of cubes, windows as glowing squares. | The people became flat pixel-art sprites in a 3D street. |

| 3. Pixelated 3D, first try | 4. December 20 |
| --- | --- |
| ![Version 3: a round 3D courier on a dark, flat street](images/look-3.webp) | ![Version 4: painted arcade, a truck, reflections on wet asphalt](images/look-4.webp) |
| The courier is a real 3D model, and the pixels are bigger. The road is still a black hole. | Painted shopfronts and cars, outlines, light in bands, and a road that mirrors all of it. |

**It looked like Minecraft.** We had built the people and the houses from boxes. Big pixels on top of boxes look like blocks. The shapes have to be round and slanted, and the pixels have to come from the picture itself and from the textures.

**We rebuilt too much at once.** From 1 to 2 we changed the whole city at once. For step 3 we changed one street, looked at it, and only then did the rest. If it had looked wrong, we would have thrown away one street. That's why our [master prompt](../prompt.md) stops after one street corner.

**Things didn't belong together.** The walls had painted bricks, but the cars next to them were plain coloured boxes, and the letters on the signs had a pixel size of their own. Now every painted surface has 16 texels per metre. A texel is one pixel of a texture.

**Dithering covered whole car doors in checks.** Dithering mixes two colours in a checker pattern to fake a third one. That looks right at the edge of a light, but a car door is one flat surface in one light, so the pattern covered all of it. Cars now switch from one band of light to the next with a hard edge.

**The lens effects ate the pixels.** We had colour fringes like those of a cheap lens. In the corners they were five pixels wide and smeared everything. One pixel still showed as a green line along every bright edge. Now there are none, and the corners are as crisp as the middle.

## Light and glow

| The first 24/7 Mart | The same shop today |
| --- | --- |
| ![The first 24/7 Mart: a white glow covers half the screen](images/shop-before.webp) | ![The final 24/7 Mart: shelves with bottles and snacks behind the windows](images/shop-after.webp) |

**The shop turned the screen white.** Its front was one glowing rectangle, 16 metres wide. The glow effect spread that light over half the picture. We painted shelves, bottles and a doorway instead, and only small parts of them shine.

**The glow turned the night into fog.** three.js makes glow from five blurred copies of the picture, from slightly to very blurred. At our small picture size the most blurred ones cover the whole screen, so every neon sign lifted the black to grey. We measured it: the middle brightness of the picture was 61 without glow and 139 with it. We turned the two widest copies almost off, and it went down to 111.

**Nobody could read the signs.** Bright letters bleed into each other, and BUS STOP was one bright smear. Letters now glow less and stand on a dark plate. LED signs had a second problem: street light fell on the dark lamps between the letters, and the whole sign looked like a solid bar. Those lamps hardly react to street light any more.

**The courier was white indoors.** The light that makes them visible in a dark street was far too much in a bright shop. The game now measures how much light reaches the courier and turns it down in bright rooms, and their clothes can't get brighter than 1.35 times their own colour.

**You couldn't see the courier's face.** It is only a few pixels big. A wider hood opening with a pink lining, a thinner visor and lighter clothes fixed it.

**Balconies looked like black holes.** From far away, the light of the windows blends into the painted wall and makes it brighter. The modelled balconies hang in front of that wall and stayed dark. They now get the same extra light, and walls, balconies, cars and street lamps all share one light function.

## The wet street

We faked the reflections again and again: stripes of colour, soft blobs, an orange wash in front of the shops. Each one looked wrong, and the road had lonely glowing dots that belonged to nothing (you can see one in picture 1).

In the end we did what a real puddle does. The game draws the street a second time, from a camera below the road, and the road shows that picture. In puddles it is sharp. On asphalt every texel shows a blurred, slightly shifted piece of it, so the lights smear toward you. Drawing the street twice costs time, so the mirror picture leaves out the small details of the walls. You couldn't make them out in a puddle anyway.

| Without the mirror | With the mirror |
| --- | --- |
| ![The road without reflections: plain and dark](images/frame-4.webp) | ![The same road with a red neon sign and the courier in a puddle](images/frame-5.webp) |

**The rain didn't touch the ground.** For the first nine days it was only falling lines, and nothing happened where they ended. Every line now has a splash that comes from the same formula, so it appears exactly where and when the drop lands: a ring in a puddle, a small crown on stone, and nothing under your umbrella.

## The camera

A long lens that looks down into a narrow street always has something in front of it.

**Houses hid the courier.** We cut a hole. Every material that can stand between the camera and the courier checks how close it is to the line between them and dissolves there in a dither pattern.

**Something flat and dark covered half the screen** whenever we stood close to a house. We guessed the cause twice and were wrong twice. Then we hid one group of objects after the other until it vanished. It was the ledge that runs around a tower: a solid slab as wide as the house, with the camera standing inside the house. Ledges are hollow now, and a test makes sure they stay that way.

**A bright streak crossed the picture** at night. Hiding things one by one found this one too: the head of a street lamp, right in front of the lens, glowing on all sides. The lamps got a dark housing with the light on its underside, as real ones have.

**Door frames shone like light sabers** at the bottom of the screen inside the rooms. The camera looks through the wall behind it, but what hung on that wall was still there. Now it disappears together with the wall.

**Leaving a shop put the camera inside the building.** We had placed it behind the player, where the house is. It now starts on the street, looking at the door you came out of.

**The title screen flew through towers.** We tried three different flights before we found a place where nothing is in the way: the camera now circles the pond. When you press start it swings down to the courier. The longest swings moved almost half a metre per frame, so a long swing now takes more time than a short one.

## Models and movement

**The new cars had no wheels.** They did, but you could only see them from inside the car. A graphics card draws only the front of a triangle, and the order of its corners decides which side that is. Ours were the wrong way round.

**Cars floated.** They had no underside and no shadow, so nothing tied them to the road.

**Feet sank into the road.** The body bobs up and down with every step. Ours also dipped below standing height, and the straight leg under it went through the asphalt. Now the body only moves up from there. The steps follow the distance walked, so the feet don't slide at any speed.

**A bin bag tore open.** We made it lumpy by moving each corner at random. Where three triangles meet there are three corners in the same place, and each moved somewhere else. Now the shift is calculated from the position of the corner, so equal corners move equally.

**The sleeping cat looked like a loaf of bread.** We drew it again.

**The koi hovered 10 cm above the floor** in the exported model files. We hadn't noticed. A test that checks whether every model stands on the ground found it.

## The rules of the city

**We had 0 bins and 0 bus stops for a while.** The code tries a spot and drops it if something is too close. A bin went 1.1 m beside its lamp, and the rule wanted 1.4 m, so every single bin was dropped. Nothing crashed and nothing warned us. Now a test counts them. There are 63 bins and 10 bus stops today.

**The crowd was there, but we never saw anybody.** There were too few people, and their dark coats disappeared against the dark street. We doubled the crowd and gave them lighter coats.

**Steam filled the screen** when the camera stood on a manhole. The puffs now have a largest size and fade out close to the lens.

**A glowing wall blocked the view at the city limit.** When you walk along the edge, the camera stands outside the fence and looks through it. The fence is now visible from the inside only.

## Speed

Our test computer has no separate graphics card, only an AMD Vega 11 inside the processor. If the game runs well there, it should run well on most computers.

**21 frames per second on the first day, and we blamed the wrong thing.** Every pixel added up the light of eight lamps, so we cut that down to three, which move to the neon signs that matter most where you stand. Then we noticed that the browser had slowed the page down because its window was hidden. Once we could see it, the same city ran at 94. We kept the three lights anyway. Their number never changes, and it must not: three.js rebuilds its shaders when it does, and the game stutters.

**The game fell for the same thing.** When a computer is too slow, the game makes its pixels bigger. In a hidden tab it took the slowed-down page for a slow computer. It now ignores very long frames and waits for two bad measurements in a row.

**One change seemed to cost 2 ms per frame, and it really cost about 0.4.** The graphics chip had slowed its clock because it had so little to do. Since then we draw both versions right after each other and compare.

**Nobody needs 94 frames per second here.** A small class holds the game at 60, on any screen from 60 to 240 Hz. The time left over is a cushion for busy streets.

**Big pixels are the best optimisation we have.** In a 1280 × 720 window we draw only 640 × 360 pixels. When we went from 540 rows to 360, a frame took 6.8 ms where it had taken 11.8 ms, with the new outlines included.

**The little things add up.** The details on the house walls had 442,000 triangles. Many of them faced the wall behind them, where nobody can see them. Without those, and with the flattest details painted, 183,000 were left. The courier was 23 separate parts, each with its own call to the graphics card. Now they are one model with a skeleton, and one call.

## Tools and code

**A commit that doesn't build.** We committed in the middle of adding the options menu, so `6702b9e` is broken. Vercel refused to build it, and the live site stayed as it was. GitHub now runs the type check, the tests and the build on every push, and tells us right away.

**The menu lost track of itself.** A browser tells you that a dialog was closed a moment after it happened. If you opened the menu again in that moment, the late message turned it off again. We now update our own state at once and ignore messages that come late.

**Tests failed only sometimes.** Two slow ones ran into the five-second limit when the computer was busy. One searched the same long lists over and over, so we made it faster. The other simulates minutes of street life and got more time.

**The README was wrong.** It said the houses have about 4,000 modelled details. When we finally counted, there were 9,551.

## What we would do differently

- Finish one street corner first. Build the city only when that corner looks right.
- Decide the pixel size on day one and check every new thing against it.
- Write the test that counts things together with the code that places them.
- Look at the game after every step. Almost everything on this page passed the type check and the tests.
