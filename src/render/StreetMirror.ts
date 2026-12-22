/**
 * Draws whatever stands in the street (or a room) once more from below the
 * floor, with the camera mirrored in the ground. That picture has the same
 * pixel grid as the frame itself, so reflections are as crisp as the rest.
 */
import * as THREE from 'three';
import { RENDER } from '../config';

/** Meshes and lights on this layer show up in the wet street. Every light must, or three recompiles the shaders. */
export const MIRROR_LAYER = 1;

const size = new THREE.Vector2();
const ahead = new THREE.Vector3();

export class StreetMirror {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    // Crisp in puddles; rough ground reads the blurred mip levels.
    magFilter: THREE.NearestFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
  });
  private readonly camera = new THREE.PerspectiveCamera();
  readonly uniforms = {
    uMirror: { value: this.target.texture },
    /** World position of a point on the ground → where the mirror image shows what it reflects. */
    uMirrorVP: { value: new THREE.Matrix4() },
    uMirrorOn: { value: 1 },
  };

  constructor() {
    this.camera.layers.set(MIRROR_LAYER);
  }

  set enabled(on: boolean) {
    this.uniforms.uMirrorOn.value = on ? 1 : 0;
  }

  /** Draws the street as `view` sees it in a mirror at y = 0. Call before the frame itself. */
  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, view: THREE.PerspectiveCamera): void {
    if (!this.uniforms.uMirrorOn.value) return;
    gl.getDrawingBufferSize(size);
    // One mirror pixel per frame pixel, up to the size the pixel look is made for.
    const rows = Math.min(size.y, RENDER.targetHeight);
    const cols = Math.max(1, Math.round((size.x * rows) / size.y));
    if (this.target.width !== cols || this.target.height !== rows) this.target.setSize(cols, rows);

    const cam = this.camera;
    view.getWorldDirection(ahead);
    cam.position.set(view.position.x, -view.position.y, view.position.z);
    cam.lookAt(cam.position.x + ahead.x, cam.position.y - ahead.y, cam.position.z + ahead.z);
    cam.near = view.near;
    cam.far = view.far;
    cam.projectionMatrix.copy(view.projectionMatrix);
    cam.projectionMatrixInverse.copy(view.projectionMatrixInverse);
    cam.updateMatrixWorld();
    this.uniforms.uMirrorVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);

    const before = gl.getRenderTarget();
    gl.setRenderTarget(this.target);
    gl.render(scene, cam);
    gl.setRenderTarget(before);
  }
}
