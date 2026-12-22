import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { SCENE_DEPTH } from './sceneDepth';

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
export class DioramaPass extends Pass {
  /** What hangs in the air in front of the picture, such as rain. Drawn after the blur, so it stays crisp. */
  air: THREE.Scene | null = null;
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

  constructor(private readonly camera: THREE.PerspectiveCamera) {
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
            // A pixel all by itself belongs to something dissolving: ink would turn that into black noise.
            sil *= 1.0 - step(silT, min(min(dl, dr), min(dd, du)) - d);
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

  get material(): THREE.Material {
    return this.quad.material as THREE.Material;
  }

  override setSize(w: number, h: number): void {
    this.uniforms.uTexel.value.set(1 / w, 1 / h);
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    this.uniforms.tColor.value = readBuffer.texture;
    this.uniforms.tDepth.value = readBuffer.depthTexture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
    if (!this.air) return;
    SCENE_DEPTH.tSceneDepth.value = readBuffer.depthTexture;
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.render(this.air, this.camera);
    renderer.autoClear = autoClear;
  }
}
