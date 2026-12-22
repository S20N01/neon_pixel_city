import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import cards from '../models/models.json';
import { GLOW_MAX, PAINT, Picture } from '../src/render/picture';
import { bakeMaterial } from '../tools/bake';
import { EXHIBITS } from '../tools/exhibits';
import { toGlb } from '../tools/exportModels';

const FOLDER = new URL('../models/', import.meta.url);

interface Gltf {
  accessors: object[];
  animations?: object[];
  bufferViews: { byteOffset?: number; byteLength: number }[];
  images: { bufferView: number }[];
  materials: object[];
  meshes: object[];
  nodes: object[];
  samplers: { magFilter: number }[];
}

/** Splits a .glb into what it describes and the plain pixels of its textures. */
function open(glb: Uint8Array): { about: Omit<Gltf, 'bufferViews' | 'images'>; pictures: Buffer[]; json: Gltf } {
  const file = Buffer.from(glb);
  expect(file.toString('latin1', 0, 4)).toBe('glTF');
  expect(file.readUInt32LE(8)).toBe(file.length);
  const size = file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, 20 + size)) as Gltf;
  const data = file.subarray(28 + size);
  const pictures = json.images.map(({ bufferView }) => {
    const { byteOffset = 0, byteLength } = json.bufferViews[bufferView]!;
    const png = data.subarray(byteOffset, byteOffset + byteLength);
    const at = png.indexOf('IDAT', 0, 'latin1');
    return inflateSync(png.subarray(at + 4, at + 4 + png.readUInt32BE(at - 4)));
  });
  const { accessors, animations, materials, meshes, nodes, samplers } = json;
  return { about: { accessors, animations, materials, meshes, nodes, samplers }, pictures, json };
}

describe('the files in models/', () => {
  it('are the ones on the list', () => {
    const files = readdirSync(FOLDER).filter(f => f.endsWith('.glb'));
    expect(files.sort()).toEqual(EXHIBITS.map(e => `${e.file}.glb`).sort());
    expect(cards.map(c => c.file)).toEqual(EXHIBITS.map(e => e.file));
  });

  it('stand together by shelf', () => {
    const shelves = EXHIBITS.map(e => e.group).filter((g, i, all) => g !== all[i - 1]);
    expect(shelves).toEqual([...new Set(shelves)]);
  });

  it('are built where the list says', () => {
    for (const { file, source } of EXHIBITS) expect(existsSync(new URL(`../${source}`, import.meta.url)), `${file}: ${source}`).toBe(true);
  });

  // Fails after a model was changed in the code: run `npm run models` and commit the new files.
  it.each(EXHIBITS.map(e => [e.file, e] as const))('%s.glb is what the code builds', async (file, exhibit) => {
    const { glb, card } = await toGlb(exhibit);
    const fresh = open(glb);
    const saved = open(readFileSync(new URL(`${file}.glb`, FOLDER)));
    expect(saved.about).toEqual(JSON.parse(JSON.stringify(fresh.about)));
    // Pixels, not bytes: another version of Node may squeeze them differently.
    expect(saved.pictures.length).toBe(fresh.pictures.length);
    saved.pictures.forEach((p, i) => expect(p.equals(fresh.pictures[i]!)).toBe(true));
    expect(cards.find(c => c.file === file)).toMatchObject(card);
  });

  it.each(EXHIBITS.map(e => [e.file, e] as const))('%s stands on the ground and has hard-edged pixels', (_, exhibit) => {
    const { object } = exhibit.build();
    object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object);
    expect(box.min.y).toBeGreaterThan(-0.08);
    expect(box.min.y).toBeLessThan(0.08);
    object.traverse(o => {
      if (o instanceof THREE.Mesh) expect((o.material as THREE.MeshStandardMaterial).map!.magFilter).toBe(THREE.NearestFilter);
    });
  });
});

describe('the courier file', () => {
  const { object, clips } = EXHIBITS.find(e => e.file === 'courier')!.build();

  it('has the bones a person has, and some for what it carries', () => {
    const bones: string[] = [];
    object.traverse(o => void (o instanceof THREE.Bone && bones.push(o.name)));
    const limbs = ['thigh', 'knee', 'ankle', 'shoulder', 'elbow', 'hand'].flatMap(n => [`${n}_L`, `${n}_R`]);
    const extras = ['box', 'charm', 'stowed', 'ear_L', 'ear_R'];
    expect(bones.sort()).toEqual(['hips', 'spine', 'chest', 'head', ...limbs, ...extras].sort());
  });

  it.each(['Idle', 'Jog', 'Sprint'])('loops %s without a jump', name => {
    const clip = clips!.find(c => c.name === name)!;
    for (const track of clip.tracks) {
      const n = track.getValueSize();
      const first = track.values.slice(0, n);
      const last = track.values.slice(-n);
      // A quaternion and its negative are the same turn.
      const same = n === 4 ? Math.abs(first.reduce((sum, v, i) => sum + v * last[i]!, 0)) : 1 - Math.max(...first.map((v, i) => Math.abs(v - last[i]!)));
      expect(same, `${name} ${track.name}`).toBeGreaterThan(0.998);
    }
  });
});

describe('bakeMaterial', () => {
  const texel = (t: THREE.Texture | null): number[] => [...(t!.image as { data: Uint8Array }).data.slice(0, 4)];
  const one = (color: number, look?: number): Picture => {
    const p = new Picture(1, 1);
    p.px(0, 0, color, look);
    return p;
  };

  it('keeps a plain texel as it is, without a glow texture', () => {
    const m = bakeMaterial(one(0x336699), { name: 't' });
    expect(texel(m.map)).toEqual([0x33, 0x66, 0x99, 255]);
    expect(m.emissiveMap).toBeNull();
  });

  it('moves light into the glow texture', () => {
    const m = bakeMaterial(one(0x336699, 1.5), { name: 't' });
    expect(texel(m.map)).toEqual([0, 0, 0, 255]);
    expect(m.emissiveIntensity).toBeCloseTo(1.5, 1);
    expect(m.emissiveIntensity).toBeLessThanOrEqual(GLOW_MAX);
    texel(m.emissiveMap).forEach((v, i) => expect(Math.abs(v - [0x33, 0x66, 0x99, 255][i]!)).toBeLessThanOrEqual(1));
  });

  it('paints the texels that take the object’s colour', () => {
    expect(texel(bakeMaterial(one(0xffffff, PAINT), { name: 't', paint: 0xc84a3e }).map)).toEqual([0xc8, 0x4a, 0x3e, 255]);
    expect(texel(bakeMaterial(one(0xffffff), { name: 't', paint: 0xc84a3e }).map)).toEqual([255, 255, 255, 255]);
  });
});
