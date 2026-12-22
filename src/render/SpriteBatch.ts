/**
 * HD-2D sprite renderer: pixel-art characters as camera-facing billboards in
 * the 3D world, lit by the scene's real lights and fog.
 *
 * One draw call per batch. Each instance carries only (x, y, z, yaw) and
 * (row, frame, scale, lift); the vertex shader:
 *   - billboards the quad around the vertical axis, leaning it slightly back
 *     toward the camera so sprites aren't squashed by the high diorama pitch
 *   - picks the front / back / side column from the walker's heading relative
 *     to the camera, mirroring the side frames for left-facing walkers
 * so turning the camera re-orients every sprite with zero CPU work.
 */
import * as THREE from 'three';
import { calmLamps } from './cityLight';
import { injectCutaway } from './cutaway';
import type { SpriteAtlas } from './sprites';

export interface SpriteBatchOptions {
  atlas: SpriteAtlas;
  capacity: number;
  /** World size of one atlas cell in metres. */
  width: number;
  height: number;
  /** Walk frames per direction. */
  frames: number;
  /** Three directional column groups (front, back, side) or a single column. */
  directional: boolean;
  /** 0 = upright, 1 = fully facing the camera. */
  lean?: number;
  /** Emissive strength of the glow atlas. */
  glow?: number;
  /** Push the quad toward (+) or away from (−) the camera, to layer batches without z-fighting. */
  depthBias?: number;
  /** Self-illumination so sprites stay readable against the night set (0..1). */
  lift?: number;
  /** False for things that are lights themselves: the scene's lights leave them alone. */
  lit?: boolean;
  /** Blob shadow radius in metres; 0 = none. */
  shadow?: number;
}

const VERTEX_HEAD = /* glsl */ `
  attribute vec4 aPos;
  attribute vec4 aCell;
  uniform vec2 uGrid;
  uniform vec2 uSize;
  uniform float uFrames;
  uniform float uDirectional;
  uniform float uLean;
  uniform float uDepthBias;
`;

/** Runs first in main(): computes the billboard corner, normal and atlas UV. */
const VERTEX_SPRITE = /* glsl */ `
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 camBack = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec3 sRight = normalize(vec3(camRight.x, 0.0, camRight.z));
  vec3 sBack = normalize(vec3(camBack.x, 0.0, camBack.z));
  vec3 sUp = normalize(mix(vec3(0.0, 1.0, 0.0), camUp, uLean));
  float sScale = aCell.z;
  vec3 spritePos = aPos.xyz + sBack * uDepthBias
    + sRight * position.x * uSize.x * sScale
    + sUp * (position.y * uSize.y * sScale + aCell.w);
  vec3 spriteNormal = sBack;

  // Heading (model faces -z) against the view: front, back or side.
  vec2 facing = vec2(-sin(aPos.w), -cos(aPos.w));
  float toward = dot(facing, sBack.xz);
  float group = 0.0;
  float mirror = 0.0;
  if (uDirectional > 0.5) {
    if (toward > 0.62) group = 0.0;
    else if (toward < -0.62) group = 1.0;
    else { group = 2.0; mirror = step(dot(facing, sRight.xz), 0.0); }
  }
  vec2 cellUv = vec2(mix(uv.x, 1.0 - uv.x, mirror), uv.y);
  cellUv = clamp(cellUv, 0.002, 0.998);
  vec2 spriteUv = (vec2(group * uFrames + aCell.y, uGrid.y - 1.0 - aCell.x) + cellUv) / uGrid;
`;

export class SpriteBatch {
  readonly group = new THREE.Group();
  readonly material: THREE.MeshLambertMaterial;
  /** The sprite quads (the blob shadow is a separate mesh in `group`). */
  readonly mesh: THREE.Mesh;
  private readonly geometry: THREE.InstancedBufferGeometry;
  private readonly pos: THREE.InstancedBufferAttribute;
  private readonly cell: THREE.InstancedBufferAttribute;
  private readonly shadowGeometry: THREE.InstancedBufferGeometry | null = null;
  count = 0;

  constructor(readonly options: SpriteBatchOptions) {
    const { atlas, capacity } = options;
    const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    this.geometry = new THREE.InstancedBufferGeometry();
    this.geometry.index = quad.index;
    this.geometry.setAttribute('position', quad.getAttribute('position'));
    this.geometry.setAttribute('normal', quad.getAttribute('normal'));
    this.geometry.setAttribute('uv', quad.getAttribute('uv'));
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.cell = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('aPos', this.pos);
    this.geometry.setAttribute('aCell', this.cell);
    this.geometry.instanceCount = 0;

    const cols = atlas.cols;
    const uniforms = {
      uGrid: { value: new THREE.Vector2(cols, atlas.rows) },
      uSize: { value: new THREE.Vector2(options.width, options.height) },
      uFrames: { value: options.frames },
      uDirectional: { value: options.directional ? 1 : 0 },
      uLean: { value: options.lean ?? 0.45 },
      uDepthBias: { value: options.depthBias ?? 0 },
      uLift: { value: options.lift ?? 0.22 },
      uLit: { value: options.lit === false ? 0 : 1 },
    };
    this.material = new THREE.MeshLambertMaterial({
      map: atlas.map,
      emissiveMap: atlas.emissive,
      emissive: new THREE.Color(1, 1, 1).multiplyScalar(options.glow ?? 2.2),
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    });
    this.material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = (VERTEX_HEAD + shader.vertexShader)
        .replace('#include <uv_vertex>', `${VERTEX_SPRITE}\n#include <uv_vertex>\nvMapUv = spriteUv;\n#ifdef USE_EMISSIVEMAP\nvEmissiveMapUv = spriteUv;\n#endif`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = spriteNormal;')
        .replace('#include <begin_vertex>', 'vec3 transformed = spritePos;');
      shader.fragmentShader = ('uniform float uLift;\nuniform float uLit;\n' + shader.fragmentShader).replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uLift;\ndiffuseColor.rgb *= uLit;',
      );
      calmLamps(shader);
      injectCutaway(shader, 'prop');
    };
    this.material.customProgramCacheKey = () => 'sprite-batch';

    const mesh = new THREE.Mesh(this.geometry, this.material);
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.mesh = mesh;

    if (options.shadow) {
      this.shadowGeometry = new THREE.InstancedBufferGeometry();
      const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
      this.shadowGeometry.index = flat.index;
      this.shadowGeometry.setAttribute('position', flat.getAttribute('position'));
      this.shadowGeometry.setAttribute('uv', flat.getAttribute('uv'));
      this.shadowGeometry.setAttribute('aPos', this.pos);
      this.shadowGeometry.setAttribute('aCell', this.cell);
      this.shadowGeometry.instanceCount = 0;
      const shadow = new THREE.Mesh(this.shadowGeometry, blobShadowMaterial(options.shadow));
      shadow.frustumCulled = false;
      shadow.renderOrder = 1;
      this.group.add(shadow);
    }
  }

  /**
   * @param yaw heading; the model faces -z at yaw 0
   * @param row atlas row (character / colour variant)
   * @param frame walk frame within the direction group
   * @param lift extra height of the sprite above its ground point (jumps)
   */
  set(i: number, x: number, y: number, z: number, yaw: number, row: number, frame: number, scale = 1, lift = 0): void {
    const p = this.pos.array as Float32Array;
    const c = this.cell.array as Float32Array;
    const k = i * 4;
    p[k] = x;
    p[k + 1] = y;
    p[k + 2] = z;
    p[k + 3] = yaw;
    c[k] = row;
    c[k + 1] = frame;
    c[k + 2] = scale;
    c[k + 3] = lift;
  }

  /** Uploads the first `count` instances. */
  commit(count: number): void {
    this.count = count;
    this.geometry.instanceCount = count;
    if (this.shadowGeometry) this.shadowGeometry.instanceCount = count;
    if (count === 0) return;
    this.pos.clearUpdateRanges();
    this.pos.addUpdateRange(0, count * 4);
    this.pos.needsUpdate = true;
    this.cell.clearUpdateRanges();
    this.cell.addUpdateRange(0, count * 4);
    this.cell.needsUpdate = true;
  }
}

/** Soft, stepped (pixel-art style) contact shadow under each sprite. */
function blobShadowMaterial(radius: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: { ...THREE.UniformsLib.fog, uRadius: { value: radius } },
    vertexShader: /* glsl */ `
      attribute vec4 aPos;
      attribute vec4 aCell;
      uniform float uRadius;
      varying vec2 vUv;
      varying float vLift;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv * 2.0 - 1.0;
        vLift = aCell.w;
        float r = uRadius * aCell.z * (1.0 - clamp(aCell.w * 0.25, 0.0, 0.5));
        vec3 transformed = aPos.xyz + vec3(position.x * r, 0.03, position.z * r * 0.75);
        vec4 mvPosition = viewMatrix * vec4(transformed, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying float vLift;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        float d = length(vUv);
        if (d > 1.0) discard;
        // Three hard steps, like a hand-drawn pixel shadow.
        float a = d < 0.55 ? 0.5 : d < 0.8 ? 0.32 : 0.16;
        a *= 1.0 - clamp(vLift * 0.3, 0.0, 0.6);
        gl_FragColor = vec4(0.01, 0.0, 0.03, a);
        #include <fog_fragment>
      }`,
  });
}
