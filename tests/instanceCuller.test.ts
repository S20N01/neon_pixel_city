import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { InstanceCuller } from '../src/render/InstanceCuller';
import { MIRROR_LAYER } from '../src/render/StreetMirror';
import { instanced } from '../src/render/geometry';

interface Piece {
  x: number;
  y: number;
  z: number;
  size: number;
}

const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 900);
const aim = (x: number, y: number, z: number, yaw: number, pitch: number): void => {
  camera.position.set(x, y, z);
  camera.rotation.set(-pitch, yaw, 0, 'YXZ');
};

const rng = new Rng(5);
/** All over a city: boxes from the ground up to the roofs. Each has a colour that says which one it is. */
const PIECES: Piece[] = Array.from({ length: 900 }, () => ({ x: rng.range(-110, 110), y: rng.range(0, 50), z: rng.range(-110, 110), size: rng.range(0.3, 6) }));

function town(pieces = PIECES): { scene: THREE.Scene; mesh: THREE.InstancedMesh } {
  const mesh = instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), pieces, (p, o, i) => {
    o.position.set(p.x, p.y, p.z);
    o.scale.setScalar(p.size);
    return new THREE.Color(i, 0, 0);
  });
  mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from(pieces, (_, i) => i / 2), 1));
  return { scene: new THREE.Scene().add(mesh), mesh };
}

/** Which pieces are drawn, told by their colours. */
const drawn = (mesh: THREE.InstancedMesh): number[] => (mesh.visible ? Array.from({ length: mesh.count }, (_, k) => mesh.instanceColor!.getX(k)) : []);

const corner = new THREE.Vector3();
/** Whether a corner of the piece is in the picture. `floor` −1 looks at its reflection in the ground. */
const shows = (p: Piece, floor: 1 | -1 = 1): boolean =>
  [-1, 1].some(a => [-1, 1].some(b => [-1, 1].some(c => {
    corner.set(p.x + (a * p.size) / 2, floor * (p.y + (b * p.size) / 2), p.z + (c * p.size) / 2).project(camera);
    return Math.abs(corner.x) < 1 && Math.abs(corner.y) < 1 && Math.abs(corner.z) < 1;
  })));

const missing = (mesh: THREE.InstancedMesh): number[] => {
  camera.updateMatrixWorld();
  const there = new Set(drawn(mesh));
  return PIECES.flatMap((p, i) => (shows(p) && !there.has(i) ? [i] : []));
};

describe('InstanceCuller', () => {
  it('draws every piece in the picture, and few others', () => {
    const { scene, mesh } = town();
    const culler = new InstanceCuller(scene);
    const counts: number[] = [];
    for (let k = 0; k < 40; k++) {
      aim(rng.range(-100, 100), rng.range(1, 9), rng.range(-100, 100), rng.range(0, 7), rng.range(-0.3, 0.6));
      culler.update(camera);
      expect(missing(mesh)).toEqual([]);
      counts.push(mesh.count);
    }
    expect(counts.reduce((a, b) => a + b) / counts.length).toBeLessThan(PIECES.length * 0.25);
  });

  it('keeps everything that belongs to a piece together', () => {
    const { scene, mesh } = town();
    const at = new THREE.Matrix4();
    aim(40, 3, -20, 2, 0.1);
    new InstanceCuller(scene).update(camera);
    expect(mesh.count).toBeGreaterThan(5);
    drawn(mesh).forEach((i, k) => {
      mesh.getMatrixAt(k, at);
      expect(at.elements[12]).toBeCloseTo(PIECES[i]!.x, 4);
      expect(at.elements[0]).toBeCloseTo(PIECES[i]!.size, 4);
      expect(mesh.geometry.getAttribute('aSeed').getX(k)).toBe(i / 2);
    });
  });

  it('never misses a piece on a walk, and does not look again at every step', () => {
    const { scene, mesh } = town();
    const culler = new InstanceCuller(scene);
    const walk = { x: 0, z: 0, yaw: 0, pitch: 0.1 };
    const uploads = new Set<number>();
    for (let k = 0; k < 600; k++) {
      walk.yaw += 0.012 * Math.sin(k / 40);
      walk.pitch = 0.1 + 0.25 * Math.sin(k / 90);
      walk.x -= Math.sin(walk.yaw) * 0.09;
      walk.z -= Math.cos(walk.yaw) * 0.09;
      aim(walk.x, 2.5, walk.z, walk.yaw, walk.pitch);
      culler.update(camera);
      expect(missing(mesh)).toEqual([]);
      uploads.add(mesh.instanceMatrix.version);
    }
    expect(uploads.size).toBeGreaterThan(5);
    expect(uploads.size).toBeLessThan(80);
  });

  it('notices another lens', () => {
    const { scene, mesh } = town();
    const culler = new InstanceCuller(scene);
    aim(0, 3, 60, 0, 0);
    culler.update(camera);
    const before = mesh.count;
    camera.fov = 80;
    camera.updateProjectionMatrix();
    culler.update(camera);
    expect(missing(mesh)).toEqual([]);
    expect(mesh.count).toBeGreaterThan(before);
    camera.fov = 38;
    camera.updateProjectionMatrix();
  });

  it('counts what only shows in the wet street, if it is reflected at all', () => {
    // Over the top of the picture, but not over the top of its reflection.
    const sign: Piece = { x: 0, y: 16, z: -14, size: 1 };
    aim(0, 3, 10, 0, 0.35);
    camera.updateMatrixWorld();
    expect([shows(sign), shows(sign, -1)]).toEqual([false, true]);
    for (const reflected of [true, false]) {
      const { scene, mesh } = town([sign]);
      if (reflected) mesh.layers.enable(MIRROR_LAYER);
      new InstanceCuller(scene).update(camera);
      expect(mesh.visible).toBe(reflected);
    }
  });

  it('leaves alone what moves by itself', () => {
    const { scene, mesh } = town();
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const lamps = town();
    lamps.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    scene.add(lamps.mesh);
    aim(0, 3, 0, 1, 0);
    new InstanceCuller(scene).update(camera);
    for (const m of [mesh, lamps.mesh]) {
      expect(m.count).toBe(PIECES.length);
      expect(m.instanceMatrix.version).toBe(0);
    }
  });
});
