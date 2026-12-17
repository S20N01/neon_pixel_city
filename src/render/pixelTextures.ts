/**
 * Tiny pixel-art ground textures painted at boot. Nearest-neighbour up close
 * (crisp texels at 16 px/m, matching the facades), mipmapped far away so the
 * ground never shimmers.
 */
import * as THREE from 'three';
import { Rng } from '../core/rng';

function paint(size: number, draw: (set: (x: number, y: number, hex: number) => void, rng: Rng) => void, seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const set = (x: number, y: number, hex: number): void => {
    const i = ((((y % size) + size) % size) * size + (((x % size) + size) % size)) * 4;
    img.data[i] = (hex >> 16) & 255;
    img.data[i + 1] = (hex >> 8) & 255;
    img.data[i + 2] = hex & 255;
    img.data[i + 3] = 255;
  };
  draw(set, new Rng(seed));
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
}

const mix = (a: number, b: number, k: number): number => {
  const ch = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** 32×32: a 4×4 grid of bevelled paving slabs with grout, wear and the odd crack. */
export function pavingTexture(): THREE.CanvasTexture {
  return paint(
    32,
    (set, rng) => {
      const grout = 0x24223a;
      for (let ty = 0; ty < 4; ty++) {
        for (let tx = 0; tx < 4; tx++) {
          const base = mix(0x4a4768, 0x5a5478, rng.next());
          for (let y = 0; y < 8; y++) {
            for (let x = 0; x < 8; x++) {
              const px = tx * 8 + x;
              const py = ty * 8 + y;
              let c = base;
              if (x === 7 || y === 7) c = grout;
              else if (x === 0 || y === 0) c = mix(base, 0x8a84a8, 0.35); // lit edge
              else if (x === 6 || y === 6) c = mix(base, grout, 0.45); // shadow edge
              else if (rng.chance(0.08)) c = mix(base, rng.chance(0.5) ? 0x2e2c48 : 0x6e6890, 0.4);
              set(px, py, c);
            }
          }
          if (rng.chance(0.2)) {
            // A hairline crack.
            let x = tx * 8 + rng.int(1, 5);
            for (let y = ty * 8 + 1; y < ty * 8 + 6; y++) {
              set(x, y, mix(base, grout, 0.7));
              x += rng.int(-1, 1);
            }
          }
        }
      }
    },
    7,
  );
}

/** 64×64: dithered asphalt with grit, a patched seam and oil stains. */
export function asphaltTexture(): THREE.CanvasTexture {
  return paint(
    64,
    (set, rng) => {
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          const r = rng.next();
          set(x, y, r < 0.12 ? 0x1a1b2c : r < 0.84 ? 0x232439 : r < 0.97 ? 0x2b2c44 : 0x3a3b58);
        }
      }
      // Patched repair strip.
      const py = rng.int(10, 50);
      for (let x = 0; x < 64; x++) for (let y = py; y < py + 5; y++) if (rng.chance(0.85)) set(x, y, rng.chance(0.2) ? 0x1d1e30 : 0x202134);
      // Oil stains.
      for (let k = 0; k < 3; k++) {
        const cx = rng.int(0, 63);
        const cy = rng.int(0, 63);
        const r = rng.int(2, 5);
        for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r && rng.chance(0.8)) set(cx + x, cy + y, 0x17172a);
      }
    },
    11,
  );
}
