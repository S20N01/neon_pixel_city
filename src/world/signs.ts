/** Builds the signs (see signLayout.ts): boxes with a lamp inside, dark boards with neon tubes, and the big screens. One mesh for all of them. */
import * as THREE from 'three';
import { createPaintedMaterial } from '../render/paintedMaterial';
import { Modeller } from '../render/Modeller';
import type { Picture } from '../render/picture';
import { paintSign, type SignArt } from './signArt';
import { BRACKET, THICK } from './signLayout';
import type { Stage } from './stage';

const METAL = 0x23203a;

export function buildSigns({ layout, scene, uniforms }: Stage): void {
  const pictures = new Map<string, Picture>();
  const paint = (art: SignArt): Picture => {
    const key = JSON.stringify(art);
    let p = pictures.get(key);
    if (!p) pictures.set(key, (p = paintSign(art)));
    return p;
  };

  const m = new Modeller();
  for (const s of layout.signs) {
    const face = paint(s.art);
    m.place(s.x, s.z, s.rotY, () => {
      if (s.blade) {
        // Turned a quarter: its two faces look up and down the street.
        m.place(0, BRACKET + s.w / 2, Math.PI / 2, () => m.box(s.w, s.h, THICK, 0, 0, 0, { front: face, back: face, all: METAL }));
        for (const y of s.h > 1.5 ? [0.2, s.h - 0.28] : [s.h / 2 - 0.04]) m.box(0.08, 0.08, BRACKET, 0, y, BRACKET / 2, { back: null, front: null, all: METAL });
      } else {
        const deep = s.art.kind === 'ad' ? 0.3 : 0.22;
        m.box(s.w, s.h, deep, 0, 0, deep / 2, { front: face, back: null, all: METAL });
      }
    }, s.y);
  }
  const { geometry, skin } = m.model();
  scene.add(new THREE.Mesh(geometry, createPaintedMaterial(uniforms, skin)));
}
