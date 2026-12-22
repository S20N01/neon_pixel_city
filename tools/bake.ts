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
import { BLINK, GLOW_MAX, GLOW_STEPS, LIVE, lookByte, Picture, PLAIN, TICKER } from '../src/render/picture';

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

/**
 * Freezes the texels a shader animates in the game: screens, tickers, brake
 * lights. `glow` says how bright each one is, or null for a hole. Blinking ones are lit.
 */
export function still(p: Picture, glow: (x: number, y: number, kind: typeof LIVE | typeof TICKER) => number | null): Picture {
  const out = new Picture(p.width, p.height);
  out.data.set(p.data);
  for (let y = 0; y < p.height; y++) {
    for (let x = 0; x < p.width; x++) {
      const a = (y * p.width + x) * 4 + 3;
      if (out.data[a]! >= 254) {
        const k = glow(x, y, out.data[a] === 255 ? LIVE : TICKER);
        if (k === null) out.data.fill(0, a - 3, a + 1);
        else out.data[a] = lookByte(k);
      } else if (out.data[a]! >= BLINK) out.data[a] = lookByte(1.9);
    }
  }
  return out;
}

/** Gives the texels that take an object's paint a colour of their own. */
export function dye(p: Picture, color: number): Picture {
  const out = new Picture(p.width, p.height);
  const coat = [color >> 16, (color >> 8) & 255, color & 255].map(v => LINEAR[v]!);
  out.data.set(p.data);
  for (let i = 0; i < out.data.length; i += 4) {
    const painted = Math.min(Math.max((PLAIN - out.data[i + 3]!) / GLOW_STEPS, 0), 1);
    if (!painted || !(out.data[i]! + out.data[i + 1]! + out.data[i + 2]!)) continue;
    for (let c = 0; c < 3; c++) out.data[i + c] = toByte(LINEAR[out.data[i + c]!]! * (1 - painted + painted * coat[c]!));
    out.data[i + 3] = PLAIN;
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

/** A part of a bigger thing as a model of its own: its sheet holds only the pictures it wears. */
export function cutOut(geometry: THREE.BufferGeometry, sheet: Picture, places: ReadonlyMap<Picture, readonly [x: number, y: number]>): Model {
  const spots = [...places].map(([p, [x, y]]) => {
    const now = new Picture(p.width, p.height);
    now.blit(-x, -y, sheet);
    return { x, y, now };
  });
  const uv = geometry.getAttribute('uv');
  // The corners of a triangle all wear the same picture, so its middle says which one.
  const worn = Array.from({ length: uv.count / 3 }, (_, t) => {
    const mean = (of: (corner: number) => number): number => (of(t * 3) + of(t * 3 + 1) + of(t * 3 + 2)) / 3;
    const [u, v] = [mean(i => uv.getX(i)) * sheet.width, mean(i => uv.getY(i)) * sheet.height];
    return spots.find(({ x, y, now }) => u >= x && u <= x + now.width && v >= y && v <= y + now.height)!;
  });
  const { picture, at } = packPictures(worn.map(s => s.now));
  const g = geometry.clone();
  const moved = g.getAttribute('uv');
  worn.forEach(({ x, y, now }, t) => {
    const [toX, toY] = at.get(now)!;
    for (let i = t * 3; i < t * 3 + 3; i++) moved.setXY(i, (uv.getX(i) * sheet.width - x + toX) / picture.width, (uv.getY(i) * sheet.height - y + toY) / picture.height);
  });
  return { geometry: g, skin: picture };
}

export interface BakeOptions {
  name: string;
  /** Colour for the texels that take the object's paint. */
  paint?: number;
  /** The picture's looks are opacity, as on the bus stop's panes. */
  glass?: boolean;
  /** Draw the backs of faces too. */
  bothSides?: boolean;
  /** Leave out what was never painted, like the gaps between spokes. Unless told, `bake` looks for itself. */
  holes?: boolean;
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

export function bakeMaterial(skin: Picture, { name, paint = 0xffffff, glass = false, bothSides = glass, holes = false }: BakeOptions): THREE.MeshStandardMaterial {
  const { width, height, data } = skin;
  const base = new Uint8Array(data.length);
  const shine = new Uint8Array(data.length);
  const coat = new THREE.Color(paint).toArray();
  const looks = Float32Array.from({ length: width * height }, (_, i) => (data[i * 4 + 3]! - PLAIN) / GLOW_STEPS);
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
      const hole = holes && !data.subarray(from * 4, from * 4 + 4).some(Boolean);
      base[to + 3] = glass ? Math.round(Math.min(Math.max(look, 0), 1) * 255) : hole ? 0 : 255;
      shine[to + 3] = 255;
    }
  }
  const material = new THREE.MeshStandardMaterial({
    name,
    map: texture(width, height, base),
    roughness: 1,
    metalness: 0,
    transparent: glass,
    alphaTest: holes ? 0.5 : 0,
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

/** Whether any face wears texels that were never painted. A sheet always has some between its pictures: those don't count. */
function hasHoles({ geometry, skin: { width, height, data } }: Model): boolean {
  const uv = geometry.getAttribute('uv');
  const [x, y] = [(i: number): number => uv.getX(i) * width, (i: number): number => uv.getY(i) * height];
  /** Which side of the line through two corners a point is on. */
  const side = (a: number, b: number, px: number, py: number): number => (x(b) - x(a)) * (py - y(a)) - (y(b) - y(a)) * (px - x(a));
  for (let t = 0; t < uv.count; t += 3) {
    const corners = [t, t + 1, t + 2];
    const [left, right, low, high] = [Math.min(...corners.map(x)), Math.max(...corners.map(x)), Math.min(...corners.map(y)), Math.max(...corners.map(y))];
    for (let row = Math.floor(low); row < high; row++) {
      for (let col = Math.floor(left); col < right; col++) {
        const sides = [side(t, t + 1, col + 0.5, row + 0.5), side(t + 1, t + 2, col + 0.5, row + 0.5), side(t + 2, t, col + 0.5, row + 0.5)];
        if (!sides.every(s => s > 0) && !sides.every(s => s < 0)) continue;
        const i = (row * width + col) * 4;
        if (!(data[i]! + data[i + 1]! + data[i + 2]! + data[i + 3]!)) return true;
      }
    }
  }
  return false;
}

/** A finished model as a mesh any glTF program can show. */
export function bake(model: Model, options: BakeOptions): THREE.Mesh {
  const mesh = new THREE.Mesh(tidy(model.geometry), bakeMaterial(model.skin, { holes: hasHoles(model), ...options }));
  mesh.name = options.name;
  return mesh;
}
