/**
 * The six places with a door: neon outline, sign, painted front, modelled
 * trim, a marker you can see from across the city, and one thing on top or in
 * front that makes each of them easy to tell apart from afar.
 */
import * as THREE from 'three';
import { NEON, type LandmarkId } from '../config';
import { Rng } from '../core/rng';
import { createScreenMaterial } from '../render/effectMaterials';
import { Modeller, type Model, type Vec } from '../render/Modeller';
import { neonColor } from '../render/neonColor';
import { createPaintedMaterial, LIVE_KIND } from '../render/paintedMaterial';
import { darker, lighter } from '../render/picture';
import { SIDEWALK_HEIGHT, type LandmarkPlacement } from './cityLayout';
import { FACADE } from './facade';
import type { Stage } from './stage';
import { FRONT, FRONT_ROWS, paintFront, paintLantern } from './venueFronts';
import { AWNING, venueTrim } from './venueTrim';

/** What moves in each venue's windows. */
const FRONT_LIVE: Record<LandmarkId, number> = {
  shop: LIVE_KIND.still,
  arcade: LIVE_KIND.games,
  noodle: LIVE_KIND.steam,
  club: LIVE_KIND.bars,
  apartment: LIVE_KIND.still,
  hacker: LIVE_KIND.code,
};

export function buildVenues(stage: Stage, enter: (id: LandmarkId) => void): void {
  for (const place of stage.layout.landmarks) buildVenue(stage, place, enter);
}

function buildVenue(stage: Stage, place: LandmarkPlacement, enter: (id: LandmarkId) => void): void {
  const { def, h } = place;
  const color = NEON[def.color];
  const g = new THREE.Group();
  g.position.set(place.x, 0, place.z);
  g.rotation.y = place.rotY;
  // In local space the entrance face is at −z, width along x.
  const [along, depth] = Math.abs(place.front.z) > 0 ? [place.w, place.d] : [place.d, place.w];
  const faceZ = -depth / 2;

  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(along + 0.1, h + 0.1, depth + 0.1).translate(0, h / 2, 0)),
    new THREE.LineBasicMaterial({ color: neonColor(def.color, 2.4) }),
  );

  // Sign, awning and door frame, and the painted front between them.
  const trim = venueTrim(def.id, color);
  const body = new THREE.Mesh(trim.geometry, createPaintedMaterial(stage.uniforms, trim.skin, { tint: neonColor(def.color) }));
  body.position.z = faceZ;
  const front = buildFront(stage, def.id, neonColor(def.color));
  front.position.z = faceZ - 0.04;

  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), new THREE.MeshBasicMaterial({ color: neonColor(def.color, 3), wireframe: true }));
  marker.position.set(0, h + 5, 0);

  g.add(outline, body, front, marker);
  FLAIR[def.id](stage, g, { along, depth, h, faceZ });
  stage.scene.add(g);

  // Low and out over the pavement: it lights people and the wet street, not the awning's roof.
  const glow = new THREE.Vector3(0, 2.4, faceZ - 4.5).applyAxisAngle(THREE.Object3D.DEFAULT_UP, place.rotY).add(g.position);
  stage.shine({ pos: glow, color, intensity: 16, distance: 16 });

  const phase = place.x * 0.1;
  stage.animate(t => {
    marker.rotation.y = t * 1.2;
    marker.position.y = h + 5 + Math.sin(t * 1.6 + phase) * 0.5;
  });
  stage.offer({ x: place.door.x, z: place.door.z, radius: 3.2, label: `ENTER ${def.name}`, use: () => enter(def.id) });
}

/** The painted ground floor: shop windows and the door. Faces −z, its bottom edge on the pavement. */
function buildFront({ uniforms }: Stage, id: LandmarkId, tint: THREE.Color): THREE.Mesh {
  const w = FRONT.width / FACADE.texels;
  const h = FRONT.height / FACADE.texels;
  const geo = new THREE.PlaneGeometry(w, h).rotateY(Math.PI).translate(0, SIDEWALK_HEIGHT + h / 2, 0);
  // The rows above the front hold the ticker's message.
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) * FRONT.height) / FRONT_ROWS);
  const ticker = { row: FRONT.height, y: FRONT.tickerY };
  return new THREE.Mesh(geo, createPaintedMaterial(uniforms, paintFront(id), { live: FRONT_LIVE[id], tint, ticker }));
}

/** Size of a venue in its own space: width, depth and height, and where its entrance face is. */
interface Shape {
  along: number;
  depth: number;
  h: number;
  faceZ: number;
}

/** A satellite dish on a stand, tipped up toward +z. */
function dishModel(): Model {
  const m = new Modeller();
  const [shell, steel] = [0x8a90c0, 0x4a4f80];
  m.tube(0.35, 0.25, 1.1, 0, 0, 0, steel, steel, 8);
  const [sin, cos] = [Math.sin(0.95), Math.cos(0.95)];
  const tip = (x: number, y: number, z: number): Vec => [x, 1.5 + y * cos - z * sin, y * sin + z * cos];
  const ring = (r: number, y: number): Vec[] => Array.from({ length: 14 }, (_, k) => tip(Math.sin((k / 14) * Math.PI * 2) * r, y, Math.cos((k / 14) * Math.PI * 2) * r));
  // A bowl is a few rings. Every piece has an inside and an outside.
  const rings = [ring(0.005, 0), ring(1.1, 0.22), ring(1.8, 0.62), ring(2.25, 1.1)];
  for (let i = 1; i < rings.length; i++) {
    for (let k = 0; k < 14; k++) {
      const [a, b, c, d] = [rings[i - 1]![k]!, rings[i - 1]![(k + 1) % 14]!, rings[i]![(k + 1) % 14]!, rings[i]![k]!];
      m.quad(d, c, b, a, i === 2 ? lighter(shell, 0.25) : shell);
      m.quad(a, b, c, d, i === 3 ? darker(shell, 0.25) : darker(shell, 0.45));
    }
  }
  const focus = tip(0, 1.9, 0);
  for (const k of [0, 5, 9]) m.limb(rings[3]![k]!, focus, 0.05, 0.05, steel, 4);
  m.box(0.34, 0.34, 0.34, focus[0], focus[1] - 0.17, focus[2], [NEON.green, 2.4]);
  return m.model();
}

/** What sets each place apart. */
const FLAIR: Record<LandmarkId, (stage: Stage, g: THREE.Group, shape: Shape) => void> = {
  /** Paper lanterns swinging under the awning. */
  noodle({ uniforms, animate }, g, { along, faceZ }) {
    const paper = createPaintedMaterial(uniforms, paintLantern());
    const belly = [[0.13, -0.36], [0.24, -0.25], [0.3, -0.11], [0.3, 0.11], [0.24, 0.25], [0.13, 0.36]].map(([r, y]) => new THREE.Vector2(r, y));
    const shape = new THREE.LatheGeometry(belly, 10);
    for (let i = 0; i < 6; i++) {
      const lantern = new THREE.Mesh(shape, paper);
      lantern.position.set(-along * 0.27 + (i * along * 0.54) / 5, AWNING.front - AWNING.drop - 0.38, faceZ - AWNING.reach + 0.05);
      g.add(lantern);
      animate(t => (lantern.rotation.z = Math.sin(t * 1.5 + i) * 0.12));
    }
  },
  /** A crown of moving colour. */
  arcade({ animate }, g, { along, depth, h }) {
    const plasma = createScreenMaterial(neonColor('magenta', 1), 1.4);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(along * 0.7, 2.4, depth * 0.6).translate(0, h + 1.2, 0), plasma));
    animate(t => (plasma.uniforms.uTime.value = t));
  },
  /** A dish that listens around. */
  hacker({ uniforms, animate }, g, { along, h }) {
    const model = dishModel();
    const dish = new THREE.Mesh(model.geometry, createPaintedMaterial(uniforms, model.skin));
    dish.position.set(along * 0.2, h, 0);
    g.add(dish);
    animate(t => (dish.rotation.y = Math.PI + Math.sin(t * 0.4) * 0.8));
  },
  /** A bright band under the roof. */
  shop(_, g, { along, h, faceZ }) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(along + 0.3, 0.8, 0.3), new THREE.MeshBasicMaterial({ color: neonColor('yellow', 1.8) }));
    band.position.set(0, h - 0.6, faceZ - 0.1);
    g.add(band);
  },
  /** Neon rails on the balconies. */
  apartment(_, g, { along, h, faceZ }) {
    const rng = new Rng('apartment'.length * 31);
    const neon = new THREE.MeshBasicMaterial({ color: neonColor('purple', 2) });
    for (let y = 8; y < h - 2; y += 3.2) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(rng.range(3, 6), 0.08, 0.08), neon);
      rail.position.set(rng.range(-along * 0.3, along * 0.3), y, faceZ - 0.6);
      g.add(rail);
    }
  },
  /** Searchlights. */
  club({ animate }, g, { along, h }) {
    const beams = [-1, 0, 1].map(i => {
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 1.2, 60, 8, 1, true).translate(0, 30, 0),
        new THREE.MeshBasicMaterial({ color: neonColor(i === 0 ? 'magenta' : 'cyan', 0.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      beam.position.set(i * along * 0.3, h, 0);
      return beam;
    });
    g.add(...beams);
    animate(t => beams.forEach((b, i) => b.rotation.set(Math.sin(t * 0.6 + i * 2) * 0.5, 0, Math.cos(t * 0.5 + i) * 0.5)));
  },
};
