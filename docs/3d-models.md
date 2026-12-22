# The 3D models: take ours or make your own

![Twelve of the models on their turntables](images/models.webp)

- [Take our models](#take-our-models)
- [How ours are made](#how-ours-are-made)
- [Make one in code](#make-one-in-code)
- [Make one by hand](#make-one-by-hand)
- [Get free ones](#get-free-ones)
- [Put a .glb into a three.js scene](#put-a-glb-into-a-threejs-scene)
- [Does it fit? A checklist](#does-it-fit-a-checklist)

## Take our models

[Open the model page](https://neon-pixel-city.vercel.app/models/), pick a model, turn it around and press **Download .glb**. The same files are in the [models](../models) folder, and they are free to use under the [MIT licence](../LICENSE).

The game itself never loads these files. It builds every model in code when it starts, and `npm run models` saves the results so you can use them in Blender, Godot, Unity, Unreal or your own page.

## How ours are made

Each model is a simple shape wearing a small pixel picture. This is our taxi:

![The taxi's flat picture, its 180 triangles, and the finished taxi](images/taxi-steps.webp)

The shape on its own is a plain box on wheels with 180 triangles. Everything you recognise as a taxi is painted: the checkers, the rain on the bonnet, the sky in the windscreen. Four rules make all the models look like they belong together:

1. **16 pixels per metre, on everything.** A car door and a house wall have pixels of the same size. Before we had this rule, cars and signs didn't look like they belonged to the street.
2. **Paint the light in.** The top edge of a panel gets a light line, the bottom edge a dark one.
3. **Spend triangles on the outline.** If a detail changes the silhouette, model it. If it doesn't, paint it.
4. **Keep the glow separate.** Every pixel stores a colour and how much it shines. That is why neon letters glow while the sign around them stays dark.

## Make one in code

This is a complete model, a phone booth. The code is in [tools/example.ts](../tools/example.ts), and you can [see the result here](https://neon-pixel-city.vercel.app/models/#phone-booth).

```ts
import { bevel, paint } from '../src/render/brushes';
import { Modeller, type Model } from '../src/render/Modeller';
import { darker, lighter } from '../src/render/picture';

export function phoneBoothModel(): Model {
  const BLUE = 0x3a4fb0;
  const GLASS = 0x9fe8ff;
  const DARK = 0x10142e;

  // 1. Paint. A wall of 1 × 2.25 m is 16 × 36 texels. x counts from the left, y from the bottom.
  const wall = paint(1, 2.25, (p, w, h) => {
    bevel(p, 0, 0, w, h, BLUE); //                        a panel with a light and a dark edge
    p.rect(2, 4, 12, 22, GLASS, 0.5); //                  glass; the last number makes it glow
    for (const y of [11, 18]) p.rect(2, y, 12, 1, BLUE); // two bars across it
    p.rect(1, 28, 14, 7, DARK); //                        the sign
    p.text(3, 29, 'TEL', 0xffffff, 1.4); //               letters are 3 × 5 texels
  });
  // The front is the same wall, with a phone behind the glass and a door handle.
  const front = paint(1, 2.25, p => {
    p.blit(0, 0, wall);
    p.rect(8, 12, 4, 6, DARK);
    p.rect(9, 13, 2, 2, 0xf04fa8, 1.2);
    p.rect(3, 13, 1, 4, 0xf8df5b);
  });

  // 2. Build. Sizes are metres: width, height, depth, then where it stands.
  const m = new Modeller();
  m.box(1, 2.25, 1, 0, 0, 0, { front, all: wall });
  m.box(1.16, 0.12, 1.16, 0, 2.25, 0, { all: darker(BLUE, 0.3), top: lighter(BLUE, 0.1) });
  m.limb([0.3, 2.37, -0.3], [0.3, 2.9, -0.3], 0.03, 0.02, DARK);
  m.box(0.1, 0.1, 0.1, 0.3, 2.9, -0.3, { all: [0xf05d6c, 2] });

  // 3. All pictures go on one sheet, all faces into one mesh.
  return m.model();
}
```

(A texel is one pixel of a texture.)

Make your own:

1. Copy `tools/example.ts` under a new name and change the painting and the shape. Start with a small thing, like a mailbox or a parking meter.
2. Add a line for it at the end of the list in [tools/exhibits.ts](../tools/exhibits.ts).
3. Run `npm run models`. It writes `models/your-model.glb`.
4. Run `npm run dev` and open `http://localhost:5173/models/`. Your model is on the shelf.

Besides `box` and `limb`, the [Modeller](../src/render/Modeller.ts) has `lathe` and `tube` for round things, `prism` for anything with a constant outline (a sofa, an awning), `cutout` for flat pictures with holes (leaves, a bicycle) and `blob` for lumpy things like bushes and bin bags. [clutterModels.ts](../src/world/clutterModels.ts) shows all of them at work.

### Put it in the city

The booth isn't in the game. Putting it there is a good first change. In `src/world/CityLevel.ts`, inside the constructor, right after `buildYards(stage, hooks);`:

```ts
const { geometry, skin } = phoneBoothModel();
const booth = new THREE.Mesh(geometry, createPaintedMaterial(uniforms, skin));
booth.position.set(4.2, SIDEWALK_HEIGHT, -27.6); // at the kerb, in front of Pixel Palace
scene.add(booth);
this.world.add({ minX: 3.7, maxX: 4.7, minZ: -28.1, maxZ: -27.1 }); // the courier can't walk through it
```

And at the top of the file:

```ts
import { phoneBoothModel } from '../../tools/example';
import { createPaintedMaterial } from '../render/paintedMaterial';
import { SIDEWALK_HEIGHT } from './cityLayout';
```

The booth then gets the city's light, shows up in the puddles and stops the courier.

![The phone booth in front of the arcade, mirrored in a puddle](images/your-model-in-the-city.webp)

## Make one by hand

Both programs are free.

**[Blockbench](https://www.blockbench.net/)** is made for low-poly models with pixel textures, and it runs in the browser. Start a *Generic Model*. Its grid has 16 pixels to a block, so if one block is one metre, the scale already matches ours. You paint right on the model. Use meshes and tilted faces as well as cubes: our first courier was made of cubes only, and it looked like Minecraft. Save with File > Export > Export glTF Model.

**[Blender](https://www.blender.org/)** can do everything, but it takes longer to learn. For this look:

- Work in metres and look at your model next to our courier (import `courier.glb`, it is 1.65 m tall).
- Put the origin at the feet, let the front face you in the front view (numpad 1), and apply the scale (Ctrl+A > All Transforms).
- Make the texture 16 pixels per metre. A car 4.4 m long gets a picture about 70 pixels wide.
- In the shader editor, set the Image Texture node to **Closest**. Blender's default blurs the pixels.
- For neon, plug a second texture into Emission.
- Export with File > Export > glTF 2.0 as `.glb`.

## Get free ones

| Where | What | Licence |
| --- | --- | --- |
| [Kenney](https://kenney.nl/assets) | Thousands of simple low-poly models: cars, roads, buildings, furniture | CC0: use them freely, no credit needed |
| [Quaternius](https://quaternius.com/) | Low-poly packs with animated characters. The [Cyberpunk Game Kit](https://quaternius.com/packs/cyberpunkgamekit.html) fits this kind of city | CC0 for that kit. Every pack's page names its own licence |
| [Poly Pizza](https://poly.pizza/) | A search engine for over 10,000 low-poly models | Creative Commons or public domain. It differs per model, and some want credit |
| [OpenGameArt](https://opengameart.org/) | Models, pixel art, music and sounds from many people | Differs per entry. Read it before you download |
| [Mixamo](https://www.mixamo.com/) | Ready-made human animations for your own character | Free to use in games, but you may not share the raw files. Keep them out of a public repo |

Write down where each file came from and its licence on the day you download it. It is hard to find out later.

AI tools that turn text or a photo into a 3D model exist too. We used none for this game. If you try one, expect far too many triangles and a blurry texture: reduce the first in Blender with the Decimate modifier, repaint the second at 16 pixels per metre, and read the tool's terms before you publish anything.

## Put a .glb into a three.js scene

```ts
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const { scene: model, animations } = await new GLTFLoader().loadAsync('models/courier.glb');

// Hard pixels instead of blur. Our files have this already, downloaded ones often don't.
model.traverse(part => {
  if (part instanceof THREE.Mesh && part.material.map) part.material.map.magFilter = THREE.NearestFilter;
});
scene.add(model);

// Characters: play one of the movements in the file …
const mixer = new THREE.AnimationMixer(model);
mixer.clipAction(THREE.AnimationClip.findByName(animations, 'Jog')).play();
// … and move it on in every frame.
mixer.update(secondsSinceLastFrame);
```

It works in our city too. A loaded model comes out a little darker there, because the scene's plain lights light it while everything else uses the city's own shader (`createPaintedMaterial`).

[src/viewer/Stage.ts](../src/viewer/Stage.ts) is a complete example: the turntable on the model page, with loading, animations, shadows and the pixel look.

## Does it fit? A checklist

- Size: one unit is one metre. A person is about 1.7, a sedan 4.4 long, a street lamp 5.4 tall, a storey 3.2.
- Origin at the feet, front toward +z.
- Pixels: 16 per metre, nearest filtering, no blur.
- Triangles: our street things have 10 to 376, a shopfront has 400 to 1,168, the courier has 7,348. If a triangle ends up smaller than a pixel on screen, you pay for something nobody can see.
- One mesh and one texture if you can. Each mesh costs a draw call, and a city has a lot of things in it.
- Glow only where light comes from. Too much of it turns the whole picture grey.
- Licence written down.
