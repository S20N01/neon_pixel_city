/**
 * Builds the yards beside the venues (see layout.ts). Everything in a yard is
 * one mesh, the painted wall behind it is another, and all yards share one
 * mesh of shadows and one of light.
 */
import * as THREE from 'three';
import { TX } from '../../render/brushes';
import { Modeller, type Model } from '../../render/Modeller';
import { createPaintedMaterial, LIVE_KIND, type PaintedOptions } from '../../render/paintedMaterial';
import { createLightPoolMaterial, createShadowMaterial } from '../../render/wetGround';
import { SIDEWALK_HEIGHT } from '../cityLayout';
import { lay, type Patch } from '../patches';
import type { Stage } from '../stage';
import { inYard, SIZE, YARDS, type Thing, type Yard, type YardId, type YardPlan, type YardSound } from './layout';
import { IRON } from '../parts';
import { LAMPS, MURAL, paintMural } from './murals';
import { buildPetals } from './petals';
import { THINGS } from './things';

export interface YardHooks {
  toast(text: string): void;
  sfx(kind: YardSound): void;
  /** The courier has reason to jump. */
  cheer(): void;
}

/** What moves in a yard's pictures. */
const LIVE: Partial<Record<YardId, number>> = { cart: LIVE_KIND.steam, speakers: LIVE_KIND.beat, screens: LIVE_KIND.tv, antennas: LIVE_KIND.code };

/** What throws its shadow further down than on the ground right below, or hardly any. */
const AIRY: ReadonlySet<string> = new Set(['canopy', 'queue', 'laundry']);

export function buildYards(stage: Stage, hooks: YardHooks): void {
  const { layout, scene, uniforms, shine } = stage;
  const shadows: Patch[] = [];
  const glows: Patch[] = [];
  for (const yard of layout.yards) {
    const plan: YardPlan = YARDS[yard.id];
    for (const { kind, x, z, turn = 0 } of plan.things) {
      if (!AIRY.has(kind)) shadows.push({ ...inYard(yard, x, z), rotY: yard.rotY + turn * yard.entrance, w: SIZE[kind].w + 0.35, d: SIZE[kind].d + 0.35, ahead: 0 });
    }
    const put = ({ geometry, skin }: Model, y: number, options: PaintedOptions): void => {
      const mesh = new THREE.Mesh(geometry, createPaintedMaterial(uniforms, skin, options));
      mesh.position.set(yard.x, y, yard.z);
      mesh.rotation.y = yard.rotY;
      scene.add(mesh);
    };
    put(yardModel(yard), SIDEWALK_HEIGHT, { cut: 'prop', live: LIVE[yard.id] });
    put(wallModel(yard), 0, { cut: 'fixture' });

    for (const { x, z, w, d, color, strength, lamp } of plan.glows) {
      const at = inYard(yard, x, z);
      glows.push({ ...at, rotY: yard.rotY, w, d, ahead: 0, color: new THREE.Color(color).multiplyScalar(strength) });
      if (lamp) shine({ pos: new THREE.Vector3(at.x, lamp, at.z), color, intensity: 9, distance: 9 });
    }
    offerUses(stage, hooks, plan, (x, z) => inYard(yard, x, z));
  }
  const garden = layout.yards.find(y => y.id === 'garden')!;
  const tree = YARDS.garden.things.find(t => t.kind === 'tree')!;
  buildPetals(stage, inYard(garden, tree.x, tree.z));
  scene.add(lay(shadows, 0.031, createShadowMaterial(), 1), lay(glows, 0.041, createLightPoolMaterial(new THREE.Color(1, 1, 1)), 2));
}

/** Everything that stands in a yard. */
export function yardModel({ id, entrance }: Pick<Yard, 'id' | 'entrance'>): Model {
  const m = new Modeller();
  for (const { kind, x, z, turn = 0, color = 0xffffff } of YARDS[id].things as readonly Thing[]) m.place(x * entrance, z, turn * entrance, () => THINGS[kind](m, color));
  return m.model();
}

/** The mural, just off the wall, and the lamps that light it. */
export function wallModel({ id, entrance }: Pick<Yard, 'id' | 'entrance'>): Model {
  const m = new Modeller();
  const [w, h] = [MURAL.w / TX, MURAL.h / TX];
  m.quad([-w / 2, 0, 0.05], [w / 2, 0, 0.05], [w / 2, h, 0.05], [-w / 2, h, 0.05], paintMural(YARDS[id].venue, entrance));
  for (const at of LAMPS) {
    const x = (at - 0.5) * w;
    m.box(0.16, 0.26, 0.06, x, h + 0.18, 0.03, IRON);
    m.hose([[x, h + 0.3, 0.05], [x, h + 0.52, 0.3], [x, h + 0.54, 0.62], [x, h + 0.42, 0.84]], 0.035, IRON, 5);
    m.lathe([[0.24, h + 0.12], [0.2, h + 0.24], [0.07, h + 0.4]], x, 0.88, IRON, IRON, 8);
    m.box(0.28, 0.03, 0.28, x, h + 0.1, 0.88, [0xffe2b0, 2]);
  }
  return m.model();
}

function offerUses({ offer }: Stage, { toast, sfx, cheer }: YardHooks, plan: YardPlan, at: (x: number, z: number) => { x: number; z: number }): void {
  for (const u of plan.uses) {
    let n = 0;
    offer({
      ...at(u.x, u.z),
      radius: u.radius,
      label: u.label,
      use: () => {
        sfx(u.sound);
        if (u.cheer) cheer();
        toast(u.lines[n++ % u.lines.length]!);
      },
    });
  }
}
