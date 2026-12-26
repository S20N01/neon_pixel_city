/**
 * The shoes you get when every parcel has arrived: each step leaves a ring of
 * light that runs outward over the ground and goes out. One draw call, and a
 * handful of rings that take turns.
 */
import * as THREE from 'three';
import { NEON } from '../config';
import { BAYER } from '../render/glsl';

/** More than anybody can walk while one of them is lit. */
const RINGS = 12;
/** Seconds a ring lasts, and how far it gets in metres. */
const LASTS = 0.75;
const REACH = 1.05;
const COLORS = [NEON.cyan, NEON.magenta, NEON.yellow, NEON.purple, NEON.green].map(c => new THREE.Color(c));

export class NeonSteps {
  readonly mesh: THREE.InstancedMesh;
  on = false;
  private readonly time = { value: 0 };
  private readonly born: THREE.InstancedBufferAttribute;
  private readonly place = new THREE.Matrix4();
  private count = 0;

  constructor() {
    const quad = new THREE.PlaneGeometry(REACH * 2, REACH * 2).rotateX(-Math.PI / 2);
    this.born = new THREE.InstancedBufferAttribute(new Float32Array(RINGS).fill(-LASTS), 1);
    quad.setAttribute('aBorn', this.born);
    this.mesh = new THREE.InstancedMesh(quad, ringMaterial(this.time), RINGS);
    for (let i = 0; i < RINGS; i++) {
      this.mesh.setMatrixAt(i, this.place.makeTranslation(0, -100, 0));
      this.mesh.setColorAt(i, COLORS[i % COLORS.length]!);
    }
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  /** A foot came down here. */
  step(x: number, y: number, z: number): void {
    if (!this.on) return;
    const i = this.count % RINGS;
    this.mesh.setMatrixAt(i, this.place.makeTranslation(x, y + 0.035, z));
    this.mesh.setColorAt(i, COLORS[this.count % COLORS.length]!);
    this.born.setX(i, this.time.value);
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = this.born.needsUpdate = true;
    this.count++;
  }

  update(dt: number): void {
    this.time.value += dt;
    this.mesh.visible = this.on;
  }
}

function ringMaterial(time: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aBorn;
      uniform float uTime;
      varying vec2 vAt;
      varying vec3 vInk;
      flat varying float vAge;
      void main() {
        vAt = position.xz;
        vInk = instanceColor;
        vAge = (uTime - aBorn) / ${LASTS.toFixed(3)};
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vAt;
      varying vec3 vInk;
      flat varying float vAge;
      ${BAYER}
      void main() {
        if (vAge < 0.0 || vAge >= 1.0) discard;
        // On the grid of everything else that lies on the ground: 16 texels per metre.
        vec2 cell = floor(vAt * 16.0);
        float r = length(cell + 0.5) / 16.0;
        float front = ${REACH.toFixed(3)} * (1.0 - pow(1.0 - vAge, 2.2)) - 0.04;
        float ring = smoothstep(0.17, 0.0, abs(r - front));
        float pool = smoothstep(front, front * 0.2, r) * 0.3;
        float fade = 1.0 - vAge;
        float a = (ring * 1.5 + pool) * fade * fade;
        a = floor(a * 6.0 + bayer4(cell)) / 6.0;
        gl_FragColor = vec4(vInk * a * 1.5, 1.0);
      }`,
  });
}
