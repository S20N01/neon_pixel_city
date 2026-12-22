/**
 * Render pipeline:
 *   scene (+depth) → bloom → pixel outlines + diorama depth of field → tone mapping + grade
 * The canvas is rendered at 1/pixelScale of the viewport and upscaled with
 * nearest-neighbour sampling, so every rendered pixel is a crisp square.
 * Outlines come from the depth buffer, which is what makes plain 3D read as
 * hand-drawn pixel art.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { RENDER } from '../config';
import { DioramaPass } from './DioramaPass';
import { PixelGradeShader } from './pixelGrade';

/**
 * Share of each blur level in the glow, from a tight halo to half the screen.
 * The wider ones are the mist around a sign in the rain. The widest barely
 * counts: it would lift the whole night to grey whenever a big sign is in view.
 */
const GLOW_FALLOFF = [1, 0.8, 0.55, 0.3, 0.12];

const CHUNKIEST = Math.max(...RENDER.pixelScales);

/** A scene of full-screen triangles, one per material. Only for compiling them. */
function screens(materials: readonly THREE.Material[]): THREE.Scene {
  const triangle = new THREE.BufferGeometry();
  triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3));
  triangle.setAttribute('uv', new THREE.Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2));
  return new THREE.Scene().add(...materials.map(m => new THREE.Mesh(triangle, m)));
}

export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  readonly bloom: UnrealBloomPass;
  readonly lens: DioramaPass;
  private readonly grade: ShaderPass;
  /** Rows that automatic pixels aim for (see RENDER.targetHeight). */
  private targetHeight: number = RENDER.targetHeight;
  /** The player's choice of pixel size; null is automatic. */
  private fixed: number | null = null;
  /** Steps chunkier than what suits the window, for the sake of speed. */
  private coarser = 0;
  private pixelScale = 1;

  constructor(readonly canvas: HTMLCanvasElement, fov: number) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.gl.setPixelRatio(1);
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.05;
    this.gl.outputColorSpace = THREE.SRGBColorSpace;
    // Asking every shader how it feels stalls the first frame; only somebody working on them wants to know.
    this.gl.debug.checkShaderErrors = import.meta.env.DEV;

    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 900);
    this.lens = new DioramaPass(this.camera);
    // Both ping-pong targets carry a depth texture so the lens pass can read scene depth.
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1) });
    this.composer = new EffectComposer(this.gl, target);
    this.renderPass = new RenderPass(new THREE.Scene(), this.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0, 1);
    this.bloom.compositeMaterial.uniforms.bloomFactors!.value = GLOW_FALLOFF;
    this.grade = new ShaderPass(PixelGradeShader);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.lens);
    this.composer.addPass(this.grade);

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** How big a pixel of the game is on the screen right now. */
  get scale(): number {
    return this.pixelScale;
  }

  /** The size that gives about `targetHeight` rows. The shorter side counts, so turning a phone changes nothing. */
  private get suitable(): number {
    return Math.min(CHUNKIEST, Math.max(1, Math.round(Math.min(window.innerWidth, window.innerHeight) / this.targetHeight)));
  }

  setTargetHeight(rows: number): void {
    this.targetHeight = rows;
    this.coarser = 0;
    this.resize();
  }

  /** Fixes the size of the pixels. null picks what suits the window, also when that changes later. */
  setPixels(size: number | null): void {
    this.fixed = size;
    this.coarser = 0;
    this.resize();
  }

  /** Makes automatic pixels one step chunkier (1) or finer (-1), never finer than what suits the window. Returns whether anything changed. */
  adapt(step: -1 | 1): boolean {
    const before = this.pixelScale;
    if (this.fixed !== null || before + step < this.suitable || before + step > CHUNKIEST) return false;
    this.coarser = before + step - this.suitable;
    this.resize();
    return true;
  }

  setOutlines(strength: number): void {
    this.lens.uniforms.uOutline.value = strength;
  }

  /** Depth of field and tilt-shift on or off. */
  setLensBlur(on: boolean): void {
    this.lens.uniforms.uLens.value = on ? 1 : 0;
  }

  /** Film grain and dark corners on or off. */
  setFilm(on: boolean): void {
    this.grade.uniforms.uFilm!.value = on ? 1 : 0;
  }

  /** 0 = visible, 1 = black. Used for door transitions without a DOM overlay. */
  setFade(v: number): void {
    this.grade.uniforms.uFade!.value = v;
  }

  resize(): void {
    this.pixelScale = this.fixed ?? Math.min(CHUNKIEST, this.suitable + this.coarser);
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pw = Math.max(1, Math.ceil(w / this.pixelScale));
    const ph = Math.max(1, Math.ceil(h / this.pixelScale));
    this.gl.setSize(pw, ph, false);
    this.composer.setSize(pw, ph);
    // Blur radius is authored for a 1080p-tall frame; keep it the same on screen at any scale.
    this.lens.uniforms.uMaxBlur.value = (5.5 * Math.min(pw, ph)) / 540;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Render-target height in pixels. */
  get height(): number {
    return Math.ceil(window.innerHeight / this.pixelScale);
  }

  /**
   * @param focus distance from the camera to the focus plane (the player)
   * @param tilt 0..1 strength of the tilt-shift band
   */
  setLens(focus: number, range: number, tilt: number): void {
    const u = this.lens.uniforms;
    u.uFocus.value = focus;
    u.uRange.value = range;
    u.uTilt.value = tilt;
    u.uNear.value = this.camera.near;
    u.uFar.value = this.camera.far;
    u.uFoot.value = (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)) / this.height;
  }

  /**
   * Gets the shaders of a scene ready before anybody sees it. The graphics
   * driver compiles on threads of its own: the page stays awake meanwhile, and
   * the promise settles when the first frame can be drawn without a hitch.
   */
  async prepare(...scenes: (THREE.Scene | null)[]): Promise<void> {
    const { bloom, lens, grade } = this;
    const effects = screens([bloom.materialHighPassFilter, ...bloom.separableBlurMaterials, bloom.compositeMaterial, bloom.blendMaterial, lens.material]);
    const work = [this.gl.compileAsync(screens([grade.material]), this.camera)];
    // three.js bakes tone mapping into whatever draws straight to the screen. All but the last pass draw into a picture.
    this.gl.setRenderTarget(this.composer.readBuffer);
    for (const scene of [...scenes, effects]) if (scene) work.push(this.gl.compileAsync(scene, this.camera));
    this.gl.setRenderTarget(null);
    await Promise.all(work);
  }

  /** @param air things in front of the picture that the lens leaves alone, such as rain */
  render(scene: THREE.Scene, dt: number, air: THREE.Scene | null = null): void {
    this.grade.uniforms.uTime!.value += dt;
    this.renderPass.scene = scene;
    this.lens.air = air;
    this.composer.render(dt);
  }
}
