/**
 * Pixel-art render pipeline:
 *   scene → (low-res target) → bloom → tone map/sRGB → dither + posterize + vignette
 * The canvas backing store is rendered at 1/pixelScale of the viewport and
 * upscaled by CSS with nearest-neighbour sampling, which is both the look and
 * the main performance win (a 3× scale shades ~11% of the pixels).
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { RENDER } from '../config';

const PixelGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uLevels: { value: RENDER.colorLevels as number },
    uFade: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uLevels;
    uniform float uFade;
    varying vec2 vUv;
    float bayer4(vec2 p) {
      ivec2 i = ivec2(mod(p, 4.0));
      int k = i.x + i.y * 4;
      float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
      return m[k] / 16.0;
    }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec2 q = vUv - 0.5;
      c *= 1.0 - dot(q, q) * 0.85;
      c = floor(c * uLevels + bayer4(gl_FragCoord.xy) ) / uLevels;
      c *= 1.0 - uFade;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  readonly bloom: UnrealBloomPass;
  private readonly grade: ShaderPass;
  private pixelScale: number = RENDER.defaultPixelScale;

  constructor(readonly canvas: HTMLCanvasElement, fov: number) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.gl.setPixelRatio(1);
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.05;
    this.gl.outputColorSpace = THREE.SRGBColorSpace;

    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 900);
    this.composer = new EffectComposer(this.gl);
    this.renderPass = new RenderPass(new THREE.Scene(), this.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.55, 0.72);
    this.grade = new ShaderPass(PixelGradeShader);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.grade);

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  get scale(): number {
    return this.pixelScale;
  }

  setPixelScale(scale: number): void {
    this.pixelScale = scale;
    this.resize();
  }

  /** 0 = visible, 1 = black. Used for door transitions without a DOM overlay. */
  setFade(v: number): void {
    this.grade.uniforms.uFade!.value = v;
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pw = Math.max(1, Math.ceil(w / this.pixelScale));
    const ph = Math.max(1, Math.ceil(h / this.pixelScale));
    this.gl.setSize(pw, ph, false);
    this.composer.setSize(pw, ph);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render(scene: THREE.Scene, dt: number): void {
    this.renderPass.scene = scene;
    this.composer.render(dt);
  }
}
