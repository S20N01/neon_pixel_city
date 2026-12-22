/**
 * Turns the game's painted models into ordinary ones. In the game a single
 * picture says everything about a surface, glow included, and a shader reads
 * it (see src/render/picture.ts). Blender, Unity and Godot expect a colour
 * texture and a separate glow texture, so `bake` splits the picture in two.
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { packPictures } from '../src/render/atlas';
import type { Model } from '../src/render/Modeller';
import { GLOW_MAX, LIVE, lookByte, Picture, TICKER } from '../src/render/picture';

/** sRGB byte → linear light, and back. */
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
const toByte = (v: number): number => Math.round(255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));

/** Rewrites a picture texel by texel. `to` returns linear light: what it reflects, or what it gives off when `glow` is set. */
export function recolour(p: Picture, to: (r: number, g: number, b: number) => readonly [r: number, g: number, b: number], glow?: number): Picture {
  const out = new Picture(p.width, p.height);
  for (let y = 0; y < p.height; y++) {
    for (let x = 0; x < p.width; x++) {
      const i = (y * p.width + x) * 4;
      const rgb = to(LINEAR[p.data[i]!]!, LINEAR[p.data[i + 1]!]!, LINEAR[p.data[i + 2]!]!);
      // Brighter than white: keep the hue in the colour and the rest in the glow.
      const top = glow ?? Math.max(...rgb, 1e-4);
      const [r, g, b] = rgb.map(v => toByte(glow === undefined ? v / top : v)) as [number, number, number];
      out.px(x, y, (r << 16) | (g << 8) | b, top);
    }
  }
  return out;
}

/** Freezes the texels a shader animates in the game: screens, tickers, brake lights. `glow` says how bright each one is. */
export function still(p: Picture, glow: (x: number, y: number, kind: typeof LIVE | typeof TICKER) => number): Picture {
  const out = new Picture(p.width, p.height);
  out.data.set(p.data);
  for (let y = 0; y < p.height; y++) {
    for (let x = 0; x < p.width; x++) {
      const a = (y * p.width + x) * 4 + 3;
      if (out.data[a]! >= 254) out.data[a] = lookByte(glow(x, y, out.data[a] === 255 ? LIVE : TICKER));
    }
  }
  return out;
}

/** Several models as one: their pictures on one sheet, their triangles in one mesh. */
export function join(parts: readonly { model: Model; at?: THREE.Matrix4 }[]): Model {
  const { picture, at: places } = packPictures(parts.map(p => p.model.skin));
  const geometries = parts.map(({ model, at }) => {
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) g.setAttribute(name, model.geometry.getAttribute(name).clone());
    if (at) g.applyMatrix4(at);
    const [x, y] = places.get(model.skin)!;
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * model.skin.width) / picture.width, (y + uv.getY(i) * model.skin.height) / picture.height);
    return g;
  });
  return { geometry: mergeGeometries(geometries), skin: picture };
}

/**
 * A model without a texture, whose corners carry a colour and a glow each,
 * gets a tiny palette to wear instead: one 4×4 swatch per colour.
 */
export function withPalette(geometry: THREE.BufferGeometry): Model {
  const color = geometry.getAttribute('color');
  const glow = geometry.getAttribute('aGlow');
  const swatches = new Map<string, readonly [index: number, color: number, look: number]>();
  const c = new THREE.Color();
  const wears = Array.from({ length: color.count }, (_, i) => {
    const hex = c.fromBufferAttribute(color as THREE.BufferAttribute, i).getHex();
    const key = `${hex}:${glow.getX(i)}`;
    if (!swatches.has(key)) swatches.set(key, [swatches.size, hex, glow.getX(i)]);
    return swatches.get(key)![0];
  });
  const skin = new Picture(swatches.size * 4, 4);
  for (const [index, hex, look] of swatches.values()) skin.rect(index * 4, 0, 4, 4, hex, look);
  const g = geometry.clone();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(wears.flatMap(i => [(i + 0.5) / swatches.size, 0.5]), 2));
  return { geometry: g, skin };
}

export interface BakeOptions {
  name: string;
  /** Colour for the texels that take the object's paint. */
  paint?: number;
  /** The picture's looks are opacity, as on the bus stop's panes. */
  glass?: boolean;
  /** Draw the backs of faces too. */
  bothSides?: boolean;
}

/** Textures read from the top row down, pictures from the bottom up: hence the turned rows here and the flipped v below. */
function texture(width: number, height: number, data: Uint8Array<ArrayBuffer>): THREE.DataTexture {
  const t = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  // Hard square texels up close; mip levels keep them calm far away.
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export function bakeMaterial(skin: Picture, { name, paint = 0xffffff, glass = false, bothSides = glass }: BakeOptions): THREE.MeshStandardMaterial {
  const { width, height, data } = skin;
  const base = new Uint8Array(data.length);
  const shine = new Uint8Array(data.length);
  const coat = new THREE.Color(paint).toArray();
  const looks = Float32Array.from({ length: width * height }, (_, i) => (data[i * 4 + 3]! - 128) / 125);
  const brightest = glass ? 0 : looks.reduce((m, k) => Math.max(m, k), 0) * GLOW_MAX;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const from = y * width + x;
      const to = ((height - 1 - y) * width + x) * 4;
      const look = looks[from]!;
      const glow = glass ? 0 : Math.max(look, 0) * GLOW_MAX;
      // The same rules as the game's shader: the more a texel glows, the less light it reflects.
      const reflects = Math.max(1 - glow * 2, 0);
      const painted = Math.min(Math.max(-look, 0), 1);
      for (let c = 0; c < 3; c++) {
        const v = LINEAR[data[from * 4 + c]!]! * (1 - painted + painted * coat[c]!);
        base[to + c] = toByte(v * reflects);
        shine[to + c] = brightest ? toByte((v * glow) / brightest) : 0;
      }
      base[to + 3] = glass ? Math.round(Math.min(Math.max(look, 0), 1) * 255) : 255;
      shine[to + 3] = 255;
    }
  }
  const material = new THREE.MeshStandardMaterial({
    name,
    map: texture(width, height, base),
    roughness: 1,
    metalness: 0,
    transparent: glass,
    side: bothSides ? THREE.DoubleSide : THREE.FrontSide,
  });
  if (brightest) {
    material.emissiveMap = texture(width, height, shine);
    material.emissive.set(0xffffff);
    material.emissiveIntensity = brightest;
  }
  return material;
}

/** What other programs need of a geometry: the standard attributes, every corner stored once, v counted from the top. */
export function tidy(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) {
    if (geometry.hasAttribute(name)) g.setAttribute(name, geometry.getAttribute(name).clone());
  }
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  return mergeVertices(g, 1e-5);
}

/** A finished model as a mesh any glTF program can show. */
export function bake(model: Model, options: BakeOptions): THREE.Mesh {
  const mesh = new THREE.Mesh(tidy(model.geometry), bakeMaterial(model.skin, options));
  mesh.name = options.name;
  return mesh;
}
