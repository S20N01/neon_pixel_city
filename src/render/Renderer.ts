/**
 * Render pipeline:
 *   scene (+depth) → bloom → pixel outlines + diorama depth of field → tone map/sRGB → grade
 * The canvas is rendered at 1/pixelScale of the viewport and upscaled with
 * nearest-neighbour sampling, so every rendered pixel is a crisp square.
 * Outlines come from the depth buffer, which is what makes plain 3D read as
 * hand-drawn pixel art.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { RENDER } from '../config';

/**
 * Diorama lens: blur grows with distance from the focus plane (on the player),
 * plus a tilt-shift band toward the top and bottom of the frame. Samples are
 * weighted by their own blur so sharp foreground never smears into the bokeh.
 *
 * It also draws the pixel outlines, from the same depth buffer: a dark
 * one-pixel rim on silhouettes, a light pixel on convex edges and a dark one
 * in inner corners. Doing it here (on the in-focus centre sample) needs no
 * extra pass, and outlines fade naturally where the lens blurs.
 */
class DioramaPass extends Pass {
  readonly uniforms = {
    tColor: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    uTexel: { value: new THREE.Vector2() },
    uNear: { value: 0.1 },
    uFar: { value: 900 },
    uFocus: { value: 16 },
    uRange: { value: 5 },
    uMaxBlur: { value: 5 },
    uTilt: { value: 0.6 },
    /** 0 turns the depth of field and tilt-shift off (Options → lens blur). */
    uLens: { value: 1 },
    /** 0..1 strength of the pixel outlines. */
    uOutline: { value: 1 },
    /** Metres covered by one pixel per metre of distance (2·tan(fov/2) / rows). */
    uFoot: { value: 0.0015 },
  };
  private readonly quad: FullScreenQuad;

  constructor() {
    super();
    this.quad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        depthTest: false,
        depthWrite: false,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          #include <packing>
          uniform sampler2D tColor;
          uniform sampler2D tDepth;
          uniform vec2 uTexel;
          uniform float uNear;
          uniform float uFar;
          uniform float uFocus;
          uniform float uRange;
          uniform float uMaxBlur;
          uniform float uTilt;
          uniform float uLens;
          uniform float uOutline;
          uniform float uFoot;
          varying vec2 vUv;
          float depthAt(vec2 uv) {
            return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar);
          }
          float blurFor(float z, float y) {
            float dz = z - uFocus;
            float far = smoothstep(uRange * 1.5, uRange * 8.0, dz);
            float near = smoothstep(uRange * 0.6, uRange * 2.0, -dz);
            float band = smoothstep(0.22, 0.5, abs(y - 0.46)) * uTilt;
            return clamp(max(max(far, near), band), 0.0, 1.0);
          }
          float blurAt(vec2 uv) { return blurFor(depthAt(uv), uv.y); }
          vec3 outline(vec3 col, float d) {
            float dl = depthAt(vUv - vec2(uTexel.x, 0.0));
            float dr = depthAt(vUv + vec2(uTexel.x, 0.0));
            float dd = depthAt(vUv - vec2(0.0, uTexel.y));
            float du = depthAt(vUv + vec2(0.0, uTexel.y));
            // Half the depth Laplacian per axis: ~0 on any flat surface, > 0 where
            // this pixel is nearer than both sides (silhouette or convex edge),
            // < 0 in inner corners. Thresholds scale with the pixel's footprint.
            float lx = (dl + dr) * 0.5 - d;
            float ly = (du + dd) * 0.5 - d;
            float hi = max(lx, ly);
            float lo = min(lx, ly);
            float px = d * uFoot;
            float silT = max(0.07, px * 4.0);
            float sil = step(silT, hi);
            float convex = step(px * 0.4, hi) * (1.0 - sil);
            float concave = step(px * 0.4, -lo) * step(-lo, silT) * (1.0 - sil);
            float k = uOutline * (1.0 - smoothstep(45.0, 140.0, d)) * step(d, uFar * 0.95);
            // Neon tubes keep their glow instead of being inked over.
            float neon = smoothstep(0.9, 1.8, dot(col, vec3(0.299, 0.587, 0.114)));
            vec3 ink = col * 0.22 + vec3(0.012, 0.004, 0.03);
            col = mix(col, ink, sil * k * (1.0 - neon));
            col *= 1.0 + 0.3 * convex * k * (1.0 - neon);
            col *= 1.0 - 0.3 * concave * k;
            return col;
          }
          void main() {
            float d = depthAt(vUv);
            float c = blurFor(d, vUv.y) * uLens;
            vec3 acc = texture2D(tColor, vUv).rgb;
            if (uOutline > 0.0) acc = outline(acc, d);
            float wsum = 1.0;
            if (c > 0.02) {
              for (int i = 0; i < 14; i++) {
                float fi = float(i) + 0.5;
                float r = sqrt(fi / 14.0);
                float a = fi * 2.39996;
                vec2 suv = vUv + vec2(cos(a), sin(a)) * r * c * uMaxBlur * uTexel;
                float w = clamp(blurAt(suv) / c, 0.0, 1.0);
                acc += texture2D(tColor, suv).rgb * w;
                wsum += w;
              }
            }
            gl_FragColor = vec4(acc / wsum, 1.0);
          }`,
      }),
    );
  }

  override setSize(w: number, h: number): void {
    this.uniforms.uTexel.value.set(1 / w, 1 / h);
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    this.uniforms.tColor.value = readBuffer.texture;
    this.uniforms.tDepth.value = readBuffer.depthTexture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}

const PixelGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uLevels: { value: RENDER.colorLevels as number },
    uFade: { value: 0 },
    uTime: { value: 0 },
    /** Just over one render pixel of colour fringe in the corners: more would smear the pixel art. */
    uAberration: { value: 0.0002 },
    /** 0..1: film grain, colour fringing and vignette (Options → film grain). */
    uFilm: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uLevels;
    uniform float uFade;
    uniform float uTime;
    uniform float uAberration;
    uniform float uFilm;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float bayer4(vec2 p) {
      ivec2 i = ivec2(mod(p, 4.0));
      int k = i.x + i.y * 4;
      float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
      return m[k] / 16.0;
    }
    void main() {
      vec2 q = vUv - 0.5;
      // Lens fringing that grows toward the edges; the centre stays crisp.
      vec2 off = q * dot(q, q) * uAberration * 40.0 * uFilm;
      vec3 c = vec3(
        texture2D(tDiffuse, vUv + off).r,
        texture2D(tDiffuse, vUv).g,
        texture2D(tDiffuse, vUv - off).b
      );
      c *= 1.0 - dot(q, q) * 0.85 * uFilm;
      // Fine grain, changing at ~24 Hz like film rather than every frame.
      float grain = hash(gl_FragCoord.xy + floor(mod(uTime * 24.0, 997.0))) - 0.5;
      c += grain * 0.012 * uFilm;
      c = floor(c * uLevels + bayer4(gl_FragCoord.xy)) / uLevels;
      c *= 1.0 - uFade;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/**
 * Share of each blur level in the glow, from a tight halo to half the screen.
 * The widest ones barely count: they would lift the whole night to grey
 * whenever a big sign is in view.
 */
const GLOW_FALLOFF = [1, 0.8, 0.4, 0.1, 0.02];

export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  readonly bloom: UnrealBloomPass;
  readonly lens = new DioramaPass();
  private readonly grade: ShaderPass;
  /** Rows the default pixel scale aims for (see RENDER.targetHeight). */
  private targetHeight: number = RENDER.targetHeight;
  private pixelScale = this.baseScale;

  constructor(readonly canvas: HTMLCanvasElement, fov: number) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.gl.setPixelRatio(1);
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.05;
    this.gl.outputColorSpace = THREE.SRGBColorSpace;

    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 900);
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
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.grade);

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  get scale(): number {
    return this.pixelScale;
  }

  /** Pixel scale that gives about `targetHeight` rows on this display. */
  get baseScale(): number {
    return Math.min(4, Math.max(1, Math.round(window.innerHeight / this.targetHeight)));
  }

  /** Changes the row target and resets to its default pixel scale. */
  setTargetHeight(rows: number): void {
    this.targetHeight = rows;
    this.setPixelScale(this.baseScale);
  }

  setOutlines(strength: number): void {
    this.lens.uniforms.uOutline.value = strength;
  }

  /** Depth of field and tilt-shift on or off. */
  setLensBlur(on: boolean): void {
    this.lens.uniforms.uLens.value = on ? 1 : 0;
  }

  /** Film grain, colour fringing and vignette on or off. */
  setFilm(on: boolean): void {
    this.grade.uniforms.uFilm!.value = on ? 1 : 0;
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
    // Blur radius is authored for a 1080p-tall frame; keep it the same on screen at any scale.
    this.lens.uniforms.uMaxBlur.value = (5.5 * ph) / 540;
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

  render(scene: THREE.Scene, dt: number): void {
    this.grade.uniforms.uTime!.value += dt;
    this.renderPass.scene = scene;
    this.composer.render(dt);
  }
}
