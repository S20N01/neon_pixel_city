/**
 * A turntable in the rain-free part of town. It draws one model at a time with
 * the game's own renderer (big pixels, outlines, bloom, dither), so a .glb
 * file looks here the way it looks in the city.
 *
 * Drag to turn the table, and give it a push to let it spin.
 */
import * as THREE from 'three';
import { NEON, NEON_KEYS } from '../config';
import { FrameLimiter } from '../core/FrameLimiter';
import { Rng } from '../core/rng';
import { paint } from '../render/brushes';
import { pictureTexture } from '../render/materials';
import { darker, lighter, mixHex } from '../render/picture';
import { Renderer } from '../render/Renderer';

const FOV = 30;
const CALM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Radians per second when nobody touches the table. */
const IDLE = CALM ? 0 : 0.4;
/** The way a model greets you: from its front left. */
const HELLO = -0.6;

/** 2 × 2 m of wet paving, in slabs of one metre to give a sense of size. */
function paving(): THREE.Texture {
  const rng = new Rng(8);
  const t = pictureTexture(paint(2, 2, p => {
    for (const x of [0, 16]) for (const y of [0, 16]) {
      const c = mixHex(0x363b66, 0x474d80, (x === y ? 0.2 : 0.8) + rng.range(-0.15, 0.15));
      p.rect(x, y, 16, 16, darker(c, 0.5));
      p.rect(x + 1, y + 1, 15, 15, c);
      p.rect(x + 1, y + 15, 15, 1, lighter(c, 0.14));
      for (let n = 0; n < 14; n++) p.px(x + rng.int(1, 15), y + rng.int(1, 15), darker(c, rng.range(0.08, 0.2)));
    }
  }));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Dusk, and the lights of a city far behind the lens's focus. Sized 1, scaled to the shot. */
function backdrop(): THREE.Group {
  const group = new THREE.Group();
  const dome = new THREE.SphereGeometry(1.2, 24, 24);
  const stops = [[-0.2, 0x0a0b22], [0, 0x6a2a6c], [0.16, 0x3a1c5e], [0.6, 0x0c0d30]] as const;
  const color = new THREE.Color();
  const ring = dome.getAttribute('position');
  dome.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: ring.count }, (_, i) => {
    const y = ring.getY(i);
    const k = stops.findIndex(([at]) => y < at);
    if (k < 1) return color.set(stops[k ? 3 : 0][1]).toArray();
    const [[from, a], [to, b]] = [stops[k - 1]!, stops[k]!];
    return color.set(a).lerp(new THREE.Color(b), (y - from) / (to - from)).toArray();
  }).flat(), 3));
  group.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false })));

  const rng = new Rng(21);
  const at = new THREE.Object3D();
  const ringOf = (n: number, geometry: THREE.BufferGeometry, place: (i: number) => THREE.Color): void => {
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial(), n);
    for (let i = 0; i < n; i++) {
      const c = place(i);
      at.updateMatrix();
      mesh.setMatrixAt(i, at.matrix);
      mesh.setColorAt(i, c);
    }
    group.add(mesh);
  };
  const stand = (a: number, r: number, y: number): void => {
    at.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
    at.rotation.y = a + Math.PI;
  };
  ringOf(46, new THREE.BoxGeometry(1, 1, 0.1).translate(0, 0.5, 0), i => {
    stand((i / 46) * Math.PI * 2, 1.05, -0.2);
    at.scale.set(rng.range(0.1, 0.17), rng.range(0.2, 0.46), 1);
    return color.set(0x090a20).lerp(new THREE.Color(0x15123a), rng.next());
  });
  ringOf(420, new THREE.PlaneGeometry(1, 1), () => {
    stand(rng.range(0, Math.PI * 2), 0.98, rng.range(-0.12, 0.2));
    const size = rng.range(0.004, 0.009);
    at.scale.set(size, size * rng.range(0.8, 2), 1);
    return color.set(rng.chance(0.45) ? 0xffd9a0 : NEON[NEON_KEYS[rng.int(0, NEON_KEYS.length)]!]).multiplyScalar(rng.range(0.6, 3.2));
  });
  return group;
}

export class Stage {
  private readonly renderer: Renderer;
  private readonly scene = new THREE.Scene();
  private readonly table = new THREE.Group();
  private readonly slab = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map: paving(), roughness: 0.5 }));
  private readonly tube = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(NEON.cyan).multiplyScalar(1.7) }));
  private readonly far = backdrop();
  private readonly key = new THREE.DirectionalLight(0xe0e5ff, 3);
  private readonly wire = new THREE.MeshBasicMaterial({ color: NEON.cyan, wireframe: true });

  private model: THREE.Object3D | null = null;
  private wires: THREE.Object3D[] = [];
  private mixer: THREE.AnimationMixer | null = null;
  private clips: THREE.AnimationClip[] = [];
  private readonly box = new THREE.Box3();
  private readonly size = new THREE.Vector3(1, 1, 1);
  /** Shop fronts have only one good side: the table swings instead of turning. */
  private swings = false;
  private yaw = HELLO;
  private spin = IDLE;
  private idle = IDLE;
  private pitch = 0.22;
  private zoom = 1;

  /** @param free the part of the page that nothing covers; the model stands in its middle. */
  constructor(private readonly canvas: HTMLCanvasElement, private readonly free: HTMLElement) {
    this.renderer = new Renderer(canvas, FOV);
    this.renderer.gl.shadowMap.enabled = true;
    this.renderer.gl.shadowMap.type = THREE.BasicShadowMap;
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.slab.receiveShadow = true;
    const rim = new THREE.DirectionalLight(NEON.magenta, 2.4);
    rim.position.set(0.9, 0.5, -1);
    const fill = new THREE.DirectionalLight(NEON.cyan, 0.7);
    fill.position.set(-1, 0.25, 0.1);
    this.table.add(this.slab, this.tube);
    this.scene.add(this.far, this.table, this.key, this.key.target, rim, fill, new THREE.HemisphereLight(0xa4afff, 0x4a2d66, 2.1));
    this.listen();
    const limiter = new FrameLimiter(60);
    let last = performance.now();
    this.renderer.gl.setAnimationLoop(now => {
      if (!limiter.shouldRender(now)) return;
      this.update(Math.min((now - last) / 1000, 0.1));
      last = now;
    });
  }

  show(model: THREE.Object3D, clips: THREE.AnimationClip[], { swings = false } = {}): void {
    if (this.model) this.table.remove(this.model);
    this.mixer?.stopAllAction();
    this.model = model;
    this.clips = clips;
    this.mixer = clips.length ? new THREE.AnimationMixer(model) : null;
    this.swings = swings;
    this.yaw = swings ? -0.45 : HELLO;
    this.idle = IDLE;
    this.spin = this.idle;
    this.zoom = 1;
    this.table.add(model);
    model.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = !(o.material as THREE.Material).transparent;
      o.receiveShadow = true;
      // A moving character leaves the box its resting pose fits in.
      o.frustumCulled = false;
    });
    this.box.setFromObject(model).getSize(this.size);
    this.buildTable();
    this.setWireframe(this.wires.length > 0);
  }

  play(name: string): void {
    const clip = this.clips.find(c => c.name === name);
    if (!clip || !this.mixer) return;
    for (const c of this.clips) if (c !== clip) this.mixer.clipAction(c).fadeOut(0.2);
    this.mixer.clipAction(clip).reset().fadeIn(0.2).play();
  }

  /** Shows the triangles on top of the darkened model. */
  setWireframe(on: boolean): void {
    for (const w of this.wires) w.removeFromParent();
    this.wires = [];
    const meshes: THREE.Mesh[] = [];
    this.model?.traverse(o => void (o instanceof THREE.Mesh && meshes.push(o)));
    for (const mesh of meshes) {
      const m = mesh.material as THREE.MeshStandardMaterial;
      m.userData.strength ??= m.emissiveIntensity;
      m.color.setScalar(on ? 0.25 : 1);
      m.emissiveIntensity = (m.userData.strength as number) * (on ? 0.12 : 1);
      m.polygonOffset = on;
      m.polygonOffsetFactor = m.polygonOffsetUnits = 1;
      m.needsUpdate = true;
      if (!on) continue;
      const w = mesh instanceof THREE.SkinnedMesh ? new THREE.SkinnedMesh(mesh.geometry, this.wire) : new THREE.Mesh(mesh.geometry, this.wire);
      if (w instanceof THREE.SkinnedMesh) w.bind((mesh as THREE.SkinnedMesh).skeleton, (mesh as THREE.SkinnedMesh).bindMatrix);
      w.frustumCulled = false;
      mesh.add(w);
      this.wires.push(w);
    }
  }

  /** A round piece of plaza, a little wider than what stands on it. */
  private buildTable(): void {
    const r = Math.max(0.8, Math.hypot(this.size.x, this.size.z) / 2 + 0.3);
    const disc = new THREE.CircleGeometry(r, 64).rotateX(-Math.PI / 2);
    const at = disc.getAttribute('position');
    const uv = disc.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, at.getX(i) / 2, -at.getZ(i) / 2);
    this.slab.geometry.dispose();
    this.slab.geometry = disc;
    const thick = r * 0.007 + 0.008;
    this.tube.geometry.dispose();
    this.tube.geometry = new THREE.TorusGeometry(r, thick, 4, 64).rotateX(Math.PI / 2).translate(0, -thick, 0);

    const reach = Math.max(r, this.size.y);
    this.key.position.set(-0.75 * reach, 1.5 * reach, 1.1 * reach);
    this.key.target.position.set(0, this.size.y * 0.3, 0);
    const cam = this.key.shadow.camera;
    cam.left = cam.bottom = -reach * 1.2;
    cam.right = cam.top = reach * 1.2;
    cam.near = 0.01;
    cam.far = reach * 5;
    cam.updateProjectionMatrix();
    this.key.shadow.normalBias = reach * 0.004;
  }

  private update(dt: number): void {
    const turned = THREE.MathUtils.euclideanModulo(this.yaw + Math.PI, Math.PI * 2) - Math.PI;
    if (this.swings && Math.abs(turned) > 0.6) this.idle = -Math.sign(turned) * IDLE * 0.5;
    if (this.grip.size) this.spin *= Math.exp(-dt * 12);
    else {
      this.spin += (this.idle - this.spin) * (1 - Math.exp(-dt * 1.6));
      this.yaw += this.spin * dt;
    }
    this.table.rotation.y = this.yaw;
    this.mixer?.update(dt);
    this.aim();
    this.renderer.render(this.scene, dt);
  }

  /** Stands the camera so the model fills the free part of the page. */
  private aim(): void {
    const { camera } = this.renderer;
    const [w, h] = [window.innerWidth, window.innerHeight];
    const room = this.free.getBoundingClientRect();
    const wide = Math.hypot(this.size.x, this.size.z) / 2;
    const [sin, cos] = [Math.sin(this.pitch), Math.cos(this.pitch)];
    const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const fits = Math.max(wide / Math.max(room.width, 80), ((this.size.y / 2) * cos + wide * sin) / Math.max(room.height, 80));
    const distance = ((fits * h) / (half * 0.8) + wide * 0.7) / this.zoom;
    const middle = this.size.y * 0.47;
    camera.position.set(0, middle + sin * distance, cos * distance);
    camera.near = distance * 0.02;
    camera.lookAt(0, middle, 0);
    camera.setViewOffset(w, h, w / 2 - (room.left + room.width / 2), h / 2 - (room.top + room.height / 2), w, h);
    this.far.position.set(0, -distance * 0.35, 0);
    this.far.scale.setScalar(distance * 5);
    this.renderer.setLens(distance, Math.max(wide, this.size.y) * 1.6 + 0.4, 0);
  }

  // ── Hands ───────────────────────────────────────

  private readonly grip = new Map<number, { x: number; y: number }>();

  private listen(): void {
    const { canvas, grip } = this;
    const spread = (): number => {
      const [a, b] = [...grip.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const zoomBy = (k: number): void => void (this.zoom = THREE.MathUtils.clamp(this.zoom * k, 0.6, 4));
    const tiltBy = (a: number): void => void (this.pitch = THREE.MathUtils.clamp(this.pitch + a, -0.05, 1.35));
    let touched = 0;
    canvas.addEventListener('pointerdown', e => {
      canvas.setPointerCapture(e.pointerId);
      grip.set(e.pointerId, { x: e.clientX, y: e.clientY });
      touched = e.timeStamp;
      this.spin = 0;
    });
    canvas.addEventListener('pointermove', e => {
      const was = grip.get(e.pointerId);
      if (!was) return;
      const before = spread();
      const [dx, dy] = [e.clientX - was.x, e.clientY - was.y];
      grip.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (grip.size > 1) {
        if (before) zoomBy(spread() / before);
        return;
      }
      this.yaw += dx * 0.01;
      tiltBy(dy * 0.006);
      // How fast the hand moves is how fast the table goes when it lets go.
      const seconds = Math.max(e.timeStamp - touched, 4) / 1000;
      touched = e.timeStamp;
      this.spin = THREE.MathUtils.clamp(THREE.MathUtils.lerp(this.spin, (dx * 0.01) / seconds, 0.5), -9, 9);
    });
    for (const end of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(end, e => void grip.delete(e.pointerId));
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      zoomBy(Math.exp(-e.deltaY * 0.0012));
    }, { passive: false });
    canvas.addEventListener('keydown', e => {
      const act = { ArrowLeft: () => (this.yaw -= 0.15), ArrowRight: () => (this.yaw += 0.15), ArrowUp: () => tiltBy(0.08), ArrowDown: () => tiltBy(-0.08), '+': () => zoomBy(1.15), '=': () => zoomBy(1.15), '-': () => zoomBy(1 / 1.15) }[e.key];
      if (!act) return;
      e.preventDefault();
      this.spin = 0;
      act();
    });
  }
}
