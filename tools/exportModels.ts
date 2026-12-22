/**
 * Writes every model of the game into models/ as a .glb file, plus the list
 * the model viewer reads. Run it with `npm run models`.
 *
 * The files come from three's own GLTFExporter. It is made for browsers: it
 * draws textures on a canvas and reads blobs with a FileReader. Node has
 * neither, so the small pieces it needs are filled in below.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { EXHIBITS, type Exhibit } from './exhibits';

interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** A PNG file: a header, the rows squeezed together, and an end mark. */
function png({ data, width, height }: Pixels): Uint8Array<ArrayBuffer> {
  const chunk = (type: string, body: Uint8Array): Buffer => {
    const named = Buffer.concat([Buffer.from(type, 'latin1'), body]);
    const size = Buffer.alloc(4);
    size.writeUInt32BE(body.length);
    const check = Buffer.alloc(4);
    check.writeUInt32BE(crc32(named));
    return Buffer.concat([size, named, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6], 8); // 8 bits each for red, green, blue and alpha
  const rows = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) rows.set(data.subarray(y * width * 4, (y + 1) * width * 4), y * (1 + width * 4) + 1);
  return new Uint8Array(
    Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', new Uint8Array())]),
  );
}

/** The bits of a browser the exporter touches. */
Object.assign(globalThis, {
  ImageData: class {
    constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {}
  },
  OffscreenCanvas: class {
    width = 1;
    height = 1;
    private pixels: Pixels | null = null;
    getContext(): object {
      return { putImageData: (p: Pixels) => void (this.pixels = p) };
    }
    async convertToBlob(): Promise<Blob> {
      return new Blob([png(this.pixels!)], { type: 'image/png' });
    }
  },
  FileReader: class {
    result: ArrayBuffer | null = null;
    onloadend = (): void => {};
    readAsArrayBuffer(blob: Blob): void {
      void blob.arrayBuffer().then(buffer => {
        this.result = buffer;
        this.onloadend();
      });
    }
  },
});

/** What the viewer shows next to a model. */
export interface Card extends Omit<Exhibit, 'build'> {
  triangles: number;
  bytes: number;
  /** Width, height and depth in metres. */
  size: [number, number, number];
  /** Texels of the colour texture. */
  texture: [number, number];
  clips: string[];
}

export async function toGlb({ build }: Exhibit): Promise<{ glb: Uint8Array; card: Pick<Card, 'triangles' | 'size' | 'texture' | 'clips'> }> {
  const { object, clips = [] } = build();
  object.userData = { license: 'MIT', from: 'https://github.com/S20N01/neon_pixel_city' };
  object.updateMatrixWorld(true);
  let triangles = 0;
  let texture: [number, number] = [0, 0];
  object.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    triangles += o.geometry.index!.count / 3;
    const { width, height } = (o.material as THREE.MeshStandardMaterial).map!.image as Pixels;
    if (width * height > texture[0] * texture[1]) texture = [width, height];
  });
  const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3()).toArray().map(v => Math.round(v * 100) / 100) as [number, number, number];
  const glb = new Uint8Array((await new GLTFExporter().parseAsync(object, { binary: true, animations: clips })) as ArrayBuffer);
  return { glb, card: { triangles, size, texture, clips: clips.map(c => c.name) } };
}

export async function exportModels(folder: string): Promise<void> {
  const cards: Card[] = [];
  for (const exhibit of EXHIBITS) {
    const { build: _, ...about } = exhibit;
    const { glb, card } = await toGlb(exhibit);
    writeFileSync(join(folder, `${exhibit.file}.glb`), glb);
    cards.push({ ...about, bytes: glb.length, ...card });
    console.log(`${exhibit.file.padEnd(22)} ${String(card.triangles).padStart(5)} triangles ${String(Math.ceil(glb.length / 1024)).padStart(5)} KB`);
  }
  writeFileSync(join(folder, 'models.json'), `${JSON.stringify(cards, null, 2)}\n`);
  console.log(`${cards.length} models, ${Math.round(cards.reduce((sum, c) => sum + c.bytes, 0) / 1024)} KB in all`);
}
