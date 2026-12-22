/**
 * The page at /models/: every .glb file of the game on a shelf, one of them on
 * the turntable. The files and the numbers come from `npm run models`.
 */
import '@fontsource/press-start-2p/latin-400.css';
import './style.css';
import * as THREE from 'three';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import cards from '../../models/models.json';
import { Stage } from './Stage';

type Card = (typeof cards)[number];

const CODE = 'https://github.com/S20N01/neon_pixel_city/blob/main/';
const URLS = import.meta.glob<string>('../../models/*.glb', { query: '?url', import: 'default', eager: true });
const urlOf = (card: Card): string => URLS[`../../models/${card.file}.glb`]!;

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const loader = new GLTFLoader();
const loaded = new Map<string, Promise<GLTF>>();
const load = (card: Card): Promise<GLTF> => {
  if (!loaded.has(card.file)) loaded.set(card.file, loader.loadAsync(urlOf(card)));
  return loaded.get(card.file)!;
};

/** Texels per side of the little pictures on the shelf, and how much finer they are drawn first. */
const SPRITE = 36;
const FINE = 4;

/** Draws a model as a small sprite, seen from the front left and above. */
class SpriteMaker {
  private readonly gl = new THREE.WebGLRenderer({ alpha: true, antialias: false });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera();

  constructor() {
    this.gl.setSize(SPRITE * FINE, SPRITE * FINE, false);
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    const key = new THREE.DirectionalLight(0xffffff, 3);
    key.position.set(-0.4, 1, 1);
    this.scene.add(key, new THREE.HemisphereLight(0xc0c8ff, 0x5a4a80, 2.6));
  }

  draw(model: THREE.Object3D, to: HTMLCanvasElement): void {
    const { camera } = this;
    const home = model.parent;
    this.scene.add(model);
    const box = new THREE.Box3().setFromObject(model);
    const middle = box.getCenter(new THREE.Vector3());
    camera.position.copy(middle).add(new THREE.Vector3(-0.55, 0.42, 1).normalize().multiplyScalar(60));
    camera.near = 1;
    camera.far = 120;
    camera.lookAt(middle);
    camera.updateMatrixWorld();
    // The box's corners, seen by the camera, say how much has to fit.
    const seen = new THREE.Box3();
    for (let i = 0; i < 8; i++) {
      const corner = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
      seen.expandByPoint(corner.applyMatrix4(camera.matrixWorldInverse));
    }
    const half = Math.max(seen.max.x - seen.min.x, seen.max.y - seen.min.y) * 0.54;
    const [x, y] = [(seen.min.x + seen.max.x) / 2, seen.min.y - half * 0.07];
    Object.assign(camera, { left: x - half, right: x + half, bottom: y, top: y + half * 2 });
    camera.updateProjectionMatrix();
    this.gl.render(this.scene, camera);
    this.scene.remove(model);
    home?.add(model);

    // Shrunk by hand: a block that holds a bit of the model becomes a solid texel, so thin poles survive.
    const side = SPRITE * FINE;
    const big = Object.assign(document.createElement('canvas'), { width: side, height: side }).getContext('2d')!;
    big.drawImage(this.gl.domElement, 0, 0);
    const fine = big.getImageData(0, 0, side, side).data;
    const small = to.getContext('2d')!;
    const sprite = small.createImageData(SPRITE, SPRITE);
    for (let t = 0; t < SPRITE * SPRITE; t++) {
      const sum = [0, 0, 0, 0];
      for (let k = 0; k < FINE * FINE; k++) {
        const i = ((Math.floor(t / SPRITE) * FINE + Math.floor(k / FINE)) * side + (t % SPRITE) * FINE + (k % FINE)) * 4;
        if (fine[i + 3]! > 127) for (let c = 0; c < 4; c++) sum[c]! += c < 3 ? fine[i + c]! : 1;
      }
      const n = sum[3]!;
      if (n >= 3) sprite.data.set([sum[0]! / n, sum[1]! / n, sum[2]! / n, 255], t * 4);
    }
    small.putImageData(sprite, 0, 0);
  }

  dispose(): void {
    this.gl.dispose();
    this.gl.forceContextLoss();
  }
}

/** Copies a texture of the model onto the page, in whole steps of its size so its pixels stay square. */
function unfold(texture: THREE.Texture | null, canvas: HTMLCanvasElement): void {
  canvas.hidden = !texture;
  if (!texture) return;
  const image = texture.image as ImageBitmap;
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext('2d')!.drawImage(image, 0, 0);
  const times = Math.min(160 / image.width, 120 / image.height);
  canvas.style.width = `${Math.round(image.width * (times < 1 ? times : Math.min(Math.floor(times), 4)))}px`;
}

const button = (text: string, onClick: () => void): HTMLButtonElement => {
  const b = document.createElement('button');
  b.textContent = text;
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', onClick);
  return b;
};

function boot(): void {
  let stage: Stage;
  try {
    stage = new Stage($('stage'), $('free'));
  } catch {
    $('name').textContent = 'This page needs WebGL 2. Try a newer browser.';
    return;
  }

  if (import.meta.env.DEV) Object.assign(window, { __stage: stage });

  let current: Card | null = null;
  const play = (clip: string): void => {
    stage.play(clip);
    $('clips').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.textContent === clip)));
  };

  const show = async (card: Card): Promise<void> => {
    current = card;
    let gltf: GLTF;
    try {
      gltf = await load(card);
    } catch {
      loaded.delete(card.file);
      if (current === card) $('name').textContent = `${card.file}.glb did not load. Pick it again to retry.`;
      return;
    }
    // Somebody may have picked another one in the meantime.
    if (current !== card) return;
    stage.show(gltf.scene, gltf.animations, { swings: card.group === 'Shopfronts' });

    $('name').textContent = card.title;
    const [w, h, d] = card.size;
    const facts = [`${card.triangles.toLocaleString('en')} triangles`, `${w} × ${h} × ${d} m`, `${Math.ceil(card.bytes / 1024)} KB`];
    $('facts').replaceChildren(...facts.map(f => Object.assign(document.createElement('li'), { textContent: f })));
    $('clips').replaceChildren(...card.clips.map(c => button(c, () => play(c))));
    if (card.clips[0]) play(card.clips[0]);

    Object.assign($<HTMLAnchorElement>('download'), { href: urlOf(card), download: `${card.file}.glb` });
    $<HTMLAnchorElement>('source').href = CODE + card.source;
    const skins: THREE.MeshStandardMaterial[] = [];
    gltf.scene.traverse(o => void (o instanceof THREE.Mesh && skins.push(o.material as THREE.MeshStandardMaterial)));
    unfold(skins[0]!.map, $('colours'));
    unfold(skins[0]!.emissiveMap, $('glow'));
    $('actions').hidden = $('wears').hidden = false;
    $('stage').setAttribute('aria-label', `${card.title} in 3D. Drag or use the arrow keys to turn it, scroll to zoom.`);
    document.title = `${card.title} · 3D models · Neon Pixel City`;
  };

  // The shelves: native radio buttons, so Tab and the arrow keys work by themselves.
  const sprites = new Map<Card, HTMLCanvasElement>();
  let group = '';
  for (const card of cards) {
    if (card.group !== group) $('shelves').append(Object.assign(document.createElement('h2'), { textContent: (group = card.group) }));
    const label = document.createElement('label');
    label.title = card.title;
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'model', value: card.file });
    input.setAttribute('aria-label', card.title);
    const sprite = Object.assign(document.createElement('canvas'), { width: SPRITE, height: SPRITE });
    const tag = Object.assign(document.createElement('span'), { className: 'tag', textContent: String(card.triangles) });
    input.addEventListener('change', () => history.replaceState(null, '', `#${card.file}`));
    input.addEventListener('change', () => void show(card));
    label.append(input, sprite, tag);
    $('shelves').append(label);
    sprites.set(card, sprite);
  }

  const fromAddress = (): void => {
    const card = cards.find(c => c.file === location.hash.slice(1)) ?? cards[0]!;
    if (card === current) return;
    document.querySelector<HTMLInputElement>(`input[value='${card.file}']`)!.checked = true;
    void show(card);
  };
  window.addEventListener('hashchange', fromAddress);
  fromAddress();

  $('wires').addEventListener('click', () => {
    const on = $('wires').getAttribute('aria-pressed') !== 'true';
    $('wires').setAttribute('aria-pressed', String(on));
    stage.setWireframe(on);
  });

  void (async () => {
    const maker = new SpriteMaker();
    // One that does not load leaves its place on the shelf empty.
    await Promise.allSettled([...sprites].map(async ([card, canvas]) => maker.draw((await load(card)).scene, canvas)));
    maker.dispose();
  })();
}

boot();
