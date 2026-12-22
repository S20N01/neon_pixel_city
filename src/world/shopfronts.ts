/** Opens the shops (see shopLayout.ts): the fronts themselves, and the light that falls out of them onto the pavement. */
import * as THREE from 'three';
import { instanced } from '../render/geometry';
import { createShopMaterial } from '../render/shopMaterial';
import { createLightPoolMaterial } from '../render/wetGround';
import { SIDEWALK_HEIGHT } from './cityLayout';
import { FACADE } from './facade';
import { lay } from './patches';
import { shopWidth, type ShopPlace } from './shopLayout';
import { paintShop, SHOP_IDS, shopDef } from './shops/catalogue';
import { SHOP, SHOP_LIVE } from './shops/kit';
import type { Stage } from './stage';

/** The fronts stand this far out of the wall. */
const RELIEF = 0.04;
/** What a dark front gets from the street. */
const DIM = 0x6a4a80;

export function buildShopfronts({ layout, scene, uniforms, shine }: Stage): void {
  const { shops } = layout;
  const front = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const each = (size: number, values: (s: ShopPlace) => number[]): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(shops.flatMap(values)), size);
  front.setAttribute('aShop', each(4, s => [SHOP_IDS.indexOf(s.id), shopDef(s.id).w, shopDef(s.id).live ?? SHOP_LIVE.still, s.seed]));
  front.setAttribute('aLight', each(4, s => {
    const { light, open } = shopDef(s.id);
    return [...new THREE.Color(light?.[0] ?? DIM).toArray(), open ? 0 : 1];
  }));
  scene.add(
    instanced(front, createShopMaterial(uniforms, SHOP_IDS.map(paintShop)), shops, (s, o) => {
      o.position.set(s.x, SIDEWALK_HEIGHT, s.z);
      o.rotation.y = s.rotY;
      o.translateZ(RELIEF);
      o.scale.set(shopWidth(s.id), SHOP.h / FACADE.texels, 1);
      return new THREE.Color(s.paint);
    }),
  );

  const lit = shops.flatMap(s => {
    const light = shopDef(s.id).light;
    return light ? [{ ...s, color: new THREE.Color(light[0]), strength: light[1] }] : [];
  });
  scene.add(
    lay(
      // Patches reach out along −z, the shops face +z.
      lit.map(({ x, z, id, rotY, color, strength }) => ({ x, z, rotY: rotY + Math.PI, w: shopWidth(id) * 1.7, d: 4.4, ahead: 0.7, color: color.clone().multiplyScalar(0.5 * strength) })),
      0.035,
      createLightPoolMaterial(new THREE.Color(1, 1, 1)),
      2,
    ),
  );
  for (const { x, z, rotY, color, strength } of lit) {
    const pos = new THREE.Vector3(x + Math.sin(rotY) * 1.9, 2.1, z + Math.cos(rotY) * 1.9);
    shine({ pos, color: color.getHex(), intensity: 9 * strength, distance: 8 });
  }
}
