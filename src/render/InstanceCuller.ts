/**
 * Leaves out what the lens can't see, piece by piece. three.js only does that
 * for whole meshes, and here one mesh is "every balcony in the city": one of
 * them is always in view, so all of them would be drawn. The culler moves the
 * pieces in view to the front of their buffers and has only those drawn.
 *
 * Going through the whole city in every frame would eat up part of what that
 * brings. So it takes in a little more than the picture shows, and looks again
 * when the lens has moved or turned by that much.
 */
import * as THREE from 'three';
import { MIRROR_LAYER } from './StreetMirror';

/** How far the lens may move (in metres) and turn (in radians) before a mesh is looked at again, at most. */
const SLACK = { move: 2.4, turn: 0.12 } as const;

/** One mesh and its pieces. */
class Pieces {
  /** Four numbers per piece: the middle of the ball around it, and the radius. */
  private readonly balls: Float32Array;
  /** All a piece has of its own (its place, colour, seed …): the buffer that is drawn, and everybody's values. */
  private readonly data: readonly { readonly buffer: THREE.BufferAttribute; readonly all: THREE.TypedArray }[];
  /** Which pieces are in the buffers, in order. */
  private readonly kept: Uint32Array;
  /** The wet ground shows it too. */
  private readonly reflected: boolean;
  private readonly slack: { readonly move: number; readonly turn: number };
  /** Where the lens was at the last look, and which way the four sides of its view faced (inwards). */
  private readonly eye = new THREE.Vector3(Infinity, 0, 0);
  private readonly sides = Array.from({ length: 4 }, () => new THREE.Vector3());

  /** @param share of the slack this mesh gets, up to 1 */
  constructor(private readonly mesh: THREE.InstancedMesh, share: number) {
    const { geometry, count } = mesh;
    this.slack = { move: SLACK.move * share, turn: SLACK.turn * share };
    this.reflected = mesh.layers.isEnabled(MIRROR_LAYER);
    this.kept = Uint32Array.from({ length: count }, (_, i) => i);
    this.balls = new Float32Array(count * 4);
    geometry.computeBoundingSphere();
    mesh.updateWorldMatrix(true, false);
    const ball = new THREE.Sphere();
    const at = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      mesh.getMatrixAt(i, at);
      ball.copy(geometry.boundingSphere!).applyMatrix4(at.premultiply(mesh.matrixWorld));
      this.balls.set([ball.center.x, ball.center.y, ball.center.z, ball.radius], i * 4);
    }
    const seeds = Object.values(geometry.attributes).filter(a => a instanceof THREE.InstancedBufferAttribute);
    this.data = [mesh.instanceMatrix, ...(mesh.instanceColor ? [mesh.instanceColor] : []), ...seeds].map(buffer => ({ buffer: buffer.setUsage(THREE.DynamicDrawUsage), all: buffer.array.slice() }));
    // three.js only knows the ball around the whole city.
    mesh.frustumCulled = false;
  }

  /** @param planes of the view: the first four are its sides */
  update(eye: THREE.Vector3, planes: readonly THREE.Plane[]): void {
    const { mesh, balls, kept, reflected, data } = this;
    if (this.stillGood(eye, planes)) return;
    this.eye.copy(eye);
    this.sides.forEach((side, i) => side.copy(planes[i]!.normal));

    let n = 0;
    let changed = false;
    for (let i = 0; i < kept.length; i++) {
      const x = balls[i * 4]!;
      const y = balls[i * 4 + 1]!;
      const z = balls[i * 4 + 2]!;
      const r = balls[i * 4 + 3]!;
      // A mirror on the ground shows what the lens would see if everything hung upside down below it.
      if (!this.sees(x, y, z, r) && !(reflected && this.sees(x, -y, z, r))) continue;
      changed ||= kept[n] !== i;
      kept[n++] = i;
    }
    if (n === mesh.count && !changed) return;
    mesh.count = n;
    mesh.visible = n > 0;
    if (!n) return;
    for (const { buffer, all } of data) {
      const { array, itemSize } = buffer;
      for (let k = 0; k < n; k++) {
        const from = kept[k]! * itemSize;
        for (let c = 0; c < itemSize; c++) array[k * itemSize + c] = all[from + c]!;
      }
      buffer.clearUpdateRanges();
      buffer.addUpdateRange(0, n * itemSize);
      buffer.needsUpdate = true;
    }
  }

  /** Whether the last look still covers everything the lens can see from here. A new focal length turns the sides, too. */
  private stillGood(eye: THREE.Vector3, planes: readonly THREE.Plane[]): boolean {
    if (eye.distanceTo(this.eye) > this.slack.move) return false;
    const least = Math.cos(this.slack.turn);
    return this.sides.every((side, i) => side.dot(planes[i]!.normal) > least);
  }

  /** Whether any of the ball can come into the picture before the next look. */
  private sees(x: number, y: number, z: number, r: number): boolean {
    const { eye, sides, slack } = this;
    const dx = x - eye.x;
    const dy = y - eye.y;
    const dz = z - eye.z;
    const reach = r + slack.move + slack.turn * Math.sqrt(dx * dx + dy * dy + dz * dz);
    for (let i = 0; i < 4; i++) {
      const side = sides[i]!;
      if (side.x * dx + side.y * dy + side.z * dz < -reach) return false;
    }
    return true;
  }
}

/** Pieces that move or change colour have to say so with DynamicDrawUsage. Those are not ours to sort. */
const standsStill = (mesh: THREE.InstancedMesh): boolean => [mesh.instanceMatrix, mesh.instanceColor].every(b => !b || b.usage === THREE.StaticDrawUsage);

export class InstanceCuller {
  private readonly meshes: readonly Pieces[];
  private readonly frustum = new THREE.Frustum();
  private readonly view = new THREE.Matrix4();

  /** Takes over every mesh below `root` that has many pieces and stands still. */
  constructor(root: THREE.Object3D) {
    const meshes: THREE.InstancedMesh[] = [];
    root.traverse(o => {
      if (o instanceof THREE.InstancedMesh && standsStill(o)) meshes.push(o);
    });
    // Everybody's slack is different, so that they come due one after another and no frame has to sort the whole city.
    this.meshes = meshes.map((mesh, i) => new Pieces(mesh, 0.5 + 0.5 * ((i * 0.618) % 1)));
  }

  /** Call when the lens is where it will be for this frame, before anything is drawn. */
  update(camera: THREE.PerspectiveCamera): void {
    camera.updateMatrixWorld();
    const { planes } = this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const pieces of this.meshes) pieces.update(camera.position, planes);
  }
}
