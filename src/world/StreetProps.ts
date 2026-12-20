/**
 * Draws everything that stands on the pavements (see streetModels.ts): one
 * instanced mesh per kind of thing, one for all their shadows and one for all
 * the light they throw on the ground. Also the manhole covers, the cables
 * overhead with their lanterns, and the light cones under the street lamps.
 */
import * as THREE from 'three';
import { NEON } from '../config';
import { instanced } from '../render/geometry';
import { createPaintedMaterial, pictureTexture, type TowerUniforms } from '../render/materials';
import type { Model } from '../render/Modeller';
import { createLightPoolMaterial, createShadowMaterial } from '../render/wetGround';
import { SIDEWALK_HEIGHT, type CityLayout, type Prop } from './cityLayout';
import { benchModel, binModel, coverPicture, hydrantModel, LAMP, lampModel, paperLantern, shelterGlass, shelterModel, vendingModel } from './streetModels';

/** Something that faces −z, turned by `rotY`. */
interface Spot {
  x: number;
  z: number;
  rotY: number;
}

/** A light that may fall on people and walls when the courier is near (see CityLevel.assignLights). */
export interface LightSource {
  pos: THREE.Vector3;
  color: number;
  intensity: number;
  distance: number;
}

export interface StreetProps {
  lights: LightSource[];
  update(time: number, rain: number): void;
}

/** A rectangle on the ground around a spot: its size, and how far it reaches out in front. */
interface Patch extends Spot {
  w: number;
  d: number;
  ahead: number;
  color?: THREE.Color;
}

const stand = (o: THREE.Object3D, p: Spot): void => {
  o.position.set(p.x, SIDEWALK_HEIGHT, p.z);
  o.rotation.y = p.rotY;
};

/** One quad per patch, lying on the pavement. */
function lay(patches: readonly Patch[], y: number, material: THREE.Material, order: number): THREE.InstancedMesh {
  const mesh = instanced(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, patches, (p, o) => {
    stand(o, p);
    o.position.y += y;
    o.translateZ(-p.ahead);
    o.scale.set(p.w, 1, p.d);
    return p.color;
  });
  mesh.renderOrder = order;
  return mesh;
}

export function buildStreetProps(layout: CityLayout, scene: THREE.Scene, tower: TowerUniforms): StreetProps {
  const of = (kind: Prop['kind']): Prop[] => layout.props.filter(p => p.kind === kind);
  const [hydrants, bins, benches, shelters] = [of('hydrant'), of('bin'), of('bench'), of('shelter')];

  const put = (model: Model, spots: readonly Spot[], glass = false): void => {
    const mesh = instanced(model.geometry, createPaintedMaterial(tower, model.skin, { glass }), spots, (p, o) => stand(o, p));
    if (glass) mesh.renderOrder = 4;
    scene.add(mesh);
  };
  put(lampModel(), layout.lamps);
  put(hydrantModel(), hydrants);
  put(binModel(), bins);
  put(benchModel(), benches);
  put(shelterModel(), shelters);
  put(shelterGlass(), shelters, true);
  const vending = vendingModel();
  scene.add(
    instanced(vending.geometry, createPaintedMaterial(tower, vending.skin), layout.vending, (v, o) => {
      stand(o, v);
      return new THREE.Color(NEON[v.tint]);
    }),
  );

  const patch = (spots: readonly Spot[], w: number, d: number, ahead: number, color?: THREE.Color): Patch[] => spots.map(({ x, z, rotY }) => ({ x, z, rotY, w, d, ahead, color }));
  scene.add(
    lay(
      [...patch(layout.lamps, 0.75, 0.75, 0), ...patch(hydrants, 0.85, 0.85, 0), ...patch(bins, 1.25, 0.85, 0), ...patch(benches, 2.1, 0.95, 0), ...patch(shelters, 4.1, 1.5, 0), ...patch(layout.vending, 2.8, 1.15, 0)],
      0.03,
      createShadowMaterial(),
      1,
    ),
    lay(
      [
        ...patch(layout.lamps, 7, 7, 1.4, new THREE.Color(0xffb060).multiplyScalar(0.3)),
        ...patch(benches, 2.6, 1.5, 0.35, new THREE.Color(NEON.cyan).multiplyScalar(0.28)),
        ...patch(shelters, 5, 3.2, 0.2, new THREE.Color(0xbfe0ff).multiplyScalar(0.34)),
        ...layout.vending.map(({ x, z, rotY, tint }) => ({ x, z, rotY, w: 4, d: 3.4, ahead: 1.2, color: new THREE.Color(NEON[tint]).lerp(new THREE.Color(0xffffff), 0.35).multiplyScalar(0.42) })),
      ],
      0.04,
      createLightPoolMaterial(new THREE.Color(1, 1, 1)),
      2,
    ),
  );

  const shining = (p: Spot, y: number, ahead: number, color: number, intensity: number, distance: number): LightSource => ({
    pos: new THREE.Vector3(p.x - Math.sin(p.rotY) * ahead, y, p.z - Math.cos(p.rotY) * ahead),
    color,
    intensity,
    distance,
  });
  const lights = [
    ...layout.vending.map(v => shining(v, 1.7, 1.1, new THREE.Color(NEON[v.tint]).lerp(new THREE.Color(0xffffff), 0.4).getHex(), 8, 7)),
    ...shelters.map(p => shining(p, 2.3, 0.3, 0xcfe6ff, 8, 7)),
  ];

  // Manhole covers, with something warm going on below.
  scene.add(instanced(new THREE.CircleGeometry(0.75, 16).rotateX(-Math.PI / 2), createPaintedMaterial(tower, coverPicture()), layout.vents, (v, o) => void o.position.set(v.x, 0.03, v.z)));

  buildCables(layout, scene);
  const cones = buildLampCones(layout, scene);
  return { lights, update: (time, rain) => cones.update(time, rain) };
}

/** Sagging cables between facing facades; some carry a string of glowing lanterns. */
function buildCables(layout: CityLayout, scene: THREE.Scene): void {
  const SEG = 14;
  const pts: number[] = [];
  const lanterns: { x: number; y: number; z: number; c: THREE.Color }[] = [];
  for (const c of layout.cables) {
    const at = (t: number): [number, number, number] => [
      c.ax + (c.bx - c.ax) * t,
      c.ay + (c.by - c.ay) * t - c.sag * 4 * t * (1 - t),
      c.az + (c.bz - c.az) * t,
    ];
    for (let k = 0; k < SEG; k++) pts.push(...at(k / SEG), ...at((k + 1) / SEG));
    if (!c.lanterns) continue;
    const len = Math.hypot(c.bx - c.ax, c.bz - c.az);
    const n = Math.max(2, Math.floor(len / 1.7));
    const col = new THREE.Color(NEON[c.tint]).multiplyScalar(1.9);
    for (let k = 1; k < n; k++) {
      const [x, y, z] = at(k / n);
      lanterns.push({ x, y: y - 0.3, z, c: col });
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x0b0a16 }));
  lines.matrixAutoUpdate = false;
  scene.add(lines);
  const paper = paperLantern();
  scene.add(
    instanced(paper.geometry, new THREE.MeshBasicMaterial({ map: pictureTexture(paper.skin) }), lanterns, (l, o) => {
      o.position.set(l.x, l.y, l.z);
      return l.c;
    }),
  );
}

/**
 * Light cones under the lamps: additive, brightest at the lamp and in the
 * middle of the cone, and denser when rain fills the air.
 */
function buildLampCones(layout: CityLayout, scene: THREE.Scene): { update(time: number, rain: number): void } {
  const H = LAMP.y - 0.05;
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(1, 0.72, 0.4) }, uStrength: { value: 0.1 } },
    vertexShader: /* glsl */ `
      varying float vH;
      varying float vFacing;
      varying float vFade;
      varying float vDepth;
      flat varying float vNear;
      void main() {
        vH = position.y / ${H.toFixed(1)};
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vec3 nv = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        vFacing = abs(nv.z);
        // Additive light must fade out with distance rather than turn fog-coloured.
        vFade = clamp(1.0 - (-mvPosition.z - 45.0) / 70.0, 0.0, 1.0);
        vDepth = -mvPosition.z;
        vNear = projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0);
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uStrength;
      varying float vH;
      varying float vFacing;
      varying float vFade;
      varying float vDepth;
      flat varying float vNear;
      void main() {
        float a = uStrength * pow(clamp(vH, 0.0, 1.0), 1.4) * pow(vFacing, 2.0) * vFade;
        // The diorama camera clips what is close to it: fade out first, or the beam ends in a hard slice.
        a *= smoothstep(0.5, 4.5, vDepth - vNear);
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
  });
  const geo = new THREE.CylinderGeometry(0.22, 2.7, H, 14, 1, true).translate(0, H / 2, 0);
  const mesh = instanced(geo, material, layout.lamps, (l, o) => {
    o.position.set(l.x, 0.2, l.z);
    o.rotation.y = l.rotY;
    o.translateZ(-LAMP.reach);
  });
  mesh.renderOrder = 3;
  scene.add(mesh);
  return {
    update(time: number, rain: number): void {
      material.uniforms.uStrength!.value = (0.07 + rain * 0.09) * (0.94 + 0.06 * Math.sin(time * 1.7));
    },
  };
}
