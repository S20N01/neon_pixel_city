/** Procedural canvas textures: no image assets to load, everything is generated at boot. */
import * as THREE from 'three';
import { NEON, NEON_KEYS, type NeonKey } from '../config';
import { Rng } from '../core/rng';

export const PIXEL_FONT = '"Press Start 2P", monospace';

const css = (hex: number, a = 1): string => {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
};

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finish(c: HTMLCanvasElement, pixelated = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (pixelated) {
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestMipmapLinearFilter;
  }
  return t;
}

/** Fits text into a width by shrinking the font. */
function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number): number {
  let s = size;
  do {
    ctx.font = `${s}px ${PIXEL_FONT}`;
    if (ctx.measureText(text).width <= maxW) break;
    s -= 2;
  } while (s > 8);
  return s;
}

/**
 * Neon sign: glowing letters with a tube-like core, transparent background.
 * 512 px wide is plenty: a sign never covers more than ~500 render pixels
 * (a quarter of the GPU memory of the old 1024 px signs).
 */
export function neonSignTexture(text: string, color: number, sub?: string): THREE.CanvasTexture {
  const [c, ctx] = canvas(512, sub ? 128 : 96);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const y = sub ? 50 : c.height / 2;
  const size = fitText(ctx, text, c.width - 40, 36);
  ctx.font = `${size}px ${PIXEL_FONT}`;
  ctx.shadowColor = css(color);
  for (const blur of [20, 10, 4]) {
    ctx.shadowBlur = blur;
    ctx.fillStyle = css(color, 0.9);
    ctx.fillText(text, c.width / 2, y);
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `${size}px ${PIXEL_FONT}`;
  ctx.fillText(text, c.width / 2, y);
  if (sub) {
    ctx.font = `${fitText(ctx, sub, c.width - 80, 13)}px ${PIXEL_FONT}`;
    ctx.shadowColor = css(color);
    ctx.shadowBlur = 6;
    ctx.fillStyle = css(0xe4e6f5, 0.9);
    ctx.fillText(sub, c.width / 2, 100);
  }
  return finish(c);
}

const SLOGANS: [string, string][] = [
  ['SYNTH COLA', 'TASTE THE STATIC'],
  ['DREAM OS', 'UPDATE YOUR SLEEP'],
  ['KOI BANK', 'YOUR DATA, OUR POND'],
  ['BYTE BURGER', '8 BITS · 1 BUN'],
  ['GHOST NET', 'ALWAYS CONNECTED'],
  ['LUNA AIR', 'FLY THE NIGHT'],
  ['RAINCODE', 'COMPILE THE STORM'],
  ['MOTH CAFE', 'FOLLOW THE LIGHT'],
];

/** Billboard ad panels; each variant has its own palette and layout. */
export function billboardTextures(): THREE.CanvasTexture[] {
  const rng = new Rng(77);
  return SLOGANS.map(([title, line], i) => {
    const [c, ctx] = canvas(256, 128);
    const a = NEON[NEON_KEYS[i % NEON_KEYS.length]!];
    const b = NEON[NEON_KEYS[(i + 3) % NEON_KEYS.length]!];
    const g = ctx.createLinearGradient(0, 0, 256, 128);
    g.addColorStop(0, css(a, 0.55));
    g.addColorStop(1, css(b, 0.25));
    ctx.fillStyle = '#0b0d22';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);
    // Pixel noise / scanlines for texture.
    for (let y = 0; y < 128; y += 3) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(0, y, 256, 1);
    }
    for (let k = 0; k < 40; k++) {
      ctx.fillStyle = css(rng.chance(0.5) ? a : b, rng.range(0.2, 0.6));
      ctx.fillRect(rng.int(0, 250), rng.int(0, 122), 4, 4);
    }
    ctx.strokeStyle = css(a);
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 120);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = css(a);
    ctx.shadowBlur = 10;
    ctx.font = `${fitText(ctx, title, 220, 22)}px ${PIXEL_FONT}`;
    ctx.fillText(title, 128, 54);
    ctx.shadowBlur = 0;
    ctx.fillStyle = css(b);
    ctx.font = `${fitText(ctx, line, 220, 10)}px ${PIXEL_FONT}`;
    ctx.fillText(line, 128, 90);
    return finish(c, true);
  });
}

let glow: THREE.CanvasTexture | null = null;
/** Soft radial blob used for light pools and fake wet-road reflections (one shared instance). */
export function glowTexture(): THREE.CanvasTexture {
  if (glow) return glow;
  const [c, ctx] = canvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return (glow = finish(c));
}

let streak: THREE.CanvasTexture | null = null;
/** Vertical streak, like a sign's reflection smeared across wet asphalt (one shared instance). */
export function streakTexture(): THREE.CanvasTexture {
  if (streak) return streak;
  const W = 32;
  const H = 128;
  const [c, ctx] = canvas(W, H);
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const fade = Math.pow(1 - y / H, 1.6);
    for (let x = 0; x < W; x++) {
      // Soft horizontal falloff with a gentle ripple, like light on wet asphalt.
      const across = Math.pow(Math.sin((x / (W - 1)) * Math.PI), 6);
      // Barely-there ripple: strong banding reads as wood grain, not water.
      const ripple = 0.93 + 0.07 * Math.sin(y * 0.45 + Math.sin(x * 0.8) * 2);
      const a = across * fade * ripple;
      const i = (y * W + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return (streak = finish(c));
}

export function checkerTexture(a: number, b: number, cells = 8): THREE.CanvasTexture {
  const [c, ctx] = canvas(cells * 8, cells * 8);
  for (let y = 0; y < cells; y++)
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = css((x + y) % 2 ? a : b);
      ctx.fillRect(x * 8, y * 8, 8, 8);
    }
  const t = finish(c, true);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Night skyline as seen through the apartment window. */
export function skylineTexture(): THREE.CanvasTexture {
  const rng = new Rng(8);
  const [c, ctx] = canvas(512, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#0b0c24');
  g.addColorStop(1, '#3a1d4f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  for (let layer = 0; layer < 3; layer++) {
    let x = 0;
    while (x < 512) {
      const w = rng.int(18, 50);
      const h = rng.int(60, 200) - layer * 30;
      const shade = 14 + layer * 10;
      ctx.fillStyle = `rgb(${shade},${shade},${shade + 22})`;
      ctx.fillRect(x, 256 - h, w, h);
      for (let wy = 256 - h + 6; wy < 250; wy += 8)
        for (let wx = x + 3; wx < x + w - 3; wx += 6)
          if (rng.chance(0.3)) {
            ctx.fillStyle = css(rng.chance(0.7) ? 0xffc86b : NEON[rng.pick(NEON_KEYS)], 0.9);
            ctx.fillRect(wx, wy, 3, 4);
          }
      x += w + rng.int(0, 6);
    }
  }
  return finish(c, true);
}

export const neonColor = (key: NeonKey, intensity = 1): THREE.Color => new THREE.Color(NEON[key]).multiplyScalar(intensity);

const BANNER_WORDS = ['HOTEL', 'BAR', 'RAMEN', 'OPEN', 'CLINIC', 'KARAOKE', 'SUSHI', 'TATTOO'];

/** Vertical blade signs: stacked letters in a neon frame, readable from both sides. */
export function bannerTextures(): THREE.CanvasTexture[] {
  return BANNER_WORDS.map((word, i) => {
    const [c, ctx] = canvas(64, 320);
    const a = NEON[NEON_KEYS[(i * 3) % NEON_KEYS.length]!];
    ctx.fillStyle = '#07081a';
    ctx.fillRect(0, 0, 64, 320);
    ctx.strokeStyle = css(a);
    ctx.lineWidth = 4;
    ctx.shadowColor = css(a);
    ctx.shadowBlur = 8;
    ctx.strokeRect(5, 5, 54, 310);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `26px ${PIXEL_FONT}`;
    const step = Math.min(44, 290 / word.length);
    const top = 160 - (step * (word.length - 1)) / 2;
    [...word].forEach((ch, k) => {
      ctx.shadowBlur = 14;
      ctx.fillStyle = css(a);
      ctx.fillText(ch, 32, top + k * step);
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillText(ch, 32, top + k * step);
    });
    return finish(c, true);
  });
}

/**
 * Tiny "neon city" light-probe scene, prefiltered with PMREM into an
 * environment map. Gives wet asphalt and car paint coloured reflections for
 * the price of one texture lookup per pixel.
 */
export function neonEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0820);
  const panel = (color: number, intensity: number, x: number, y: number, z: number, w: number, h: number): void => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, y, 0);
    scene.add(m);
  };
  // Sky glow overhead + a ring of neon signs and lit windows at street level.
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3a1d5a).multiplyScalar(1.4) }));
  sky.position.y = 12;
  scene.add(sky);
  const ring = [NEON.magenta, NEON.cyan, NEON.orange, NEON.purple, NEON.yellow, NEON.cyan, NEON.magenta, NEON.blue];
  ring.forEach((c, i) => {
    const a = (i / ring.length) * Math.PI * 2;
    panel(c, 3, Math.cos(a) * 9, 2 + (i % 3), Math.sin(a) * 9, 2.5, 1.2 + (i % 2));
    panel(0xffc070, 1.2, Math.cos(a + 0.4) * 10, 5, Math.sin(a + 0.4) * 10, 3.5, 4);
  });
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(scene, 0.03).texture;
  pmrem.dispose();
  return tex;
}

/** Tileable roughness map: dark blotches = puddles (mirror-smooth), light = dry asphalt. */
export function puddleTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = canvas(size, size);
  const rng = new Rng(1234);
  ctx.fillStyle = 'rgb(210,210,210)';
  ctx.fillRect(0, 0, size, size);
  // Wrap each blob across edges so the texture tiles seamlessly.
  for (let i = 0; i < 9; i++) {
    const x = rng.next() * size;
    const y = rng.next() * size;
    const r = rng.range(10, 26);
    for (const ox of [-size, 0, size])
      for (const oy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, 'rgba(10,10,10,1)');
        g.addColorStop(0.7, 'rgba(10,10,10,0.9)');
        g.addColorStop(1, 'rgba(10,10,10,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x + ox, y + oy, r * 1.4, r, rng.next(), 0, Math.PI * 2);
        ctx.fill();
      }
  }
  for (let i = 0; i < 1400; i++) {
    const v = rng.int(120, 255);
    ctx.fillStyle = `rgba(${v},${v},${v},0.25)`;
    ctx.fillRect(rng.int(0, size), rng.int(0, size), 1, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
