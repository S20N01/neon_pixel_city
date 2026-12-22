/**
 * The night passing over the city: the sky dome, the fog, and one palette from
 * dusk to dawn that every wall and puddle takes its ambient light from.
 */
import * as THREE from 'three';
import type { CityUniforms } from '../render/cityLight';
import { createSkyMaterial } from '../render/skyMaterial';

/** Palette keyframes over the night (0 = dusk 20:00, 0.5 ≈ 00:30, 1 = 05:00). `lit` is the share of lit windows. */
const KEYS = [
  { t: 0.0, top: 0x0c0a2a, horizon: 0x9a3a70, fog: 0x4c1f58, lit: 0.66 },
  { t: 0.25, top: 0x060722, horizon: 0x5c2170, fog: 0x34185c, lit: 0.6 },
  { t: 0.6, top: 0x04051e, horizon: 0x341866, fog: 0x221450, lit: 0.44 },
  { t: 0.9, top: 0x0a1030, horizon: 0x1d5470, fog: 0x15304e, lit: 0.3 },
  { t: 1.0, top: 0x0c0a2a, horizon: 0x9a3a70, fog: 0x4c1f58, lit: 0.66 },
].map(k => ({ t: k.t, top: new THREE.Color(k.top), horizon: new THREE.Color(k.horizon), fog: new THREE.Color(k.fog), lit: k.lit }));

export class NightSky {
  private readonly material = createSkyMaterial();
  private readonly fog = new THREE.FogExp2(0x1a1030, 0.0085);
  private readonly background = new THREE.Color(0x05061a);

  constructor(scene: THREE.Scene, private readonly city: CityUniforms) {
    scene.fog = this.fog;
    scene.background = this.background;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), this.material);
    dome.renderOrder = -1;
    dome.frustumCulled = false;
    const moon = new THREE.DirectionalLight(0x9db4ff, 0.7);
    moon.position.set(120, 200, 80);
    scene.add(dome, moon, new THREE.HemisphereLight(0x6a4a9a, 0x0a0a18, 0.9));
  }

  /** @param night 0..1, how far the night has come */
  update(time: number, night: number, rain: number): void {
    let i = 0;
    while (i < KEYS.length - 2 && night > KEYS[i + 1]!.t) i++;
    const a = KEYS[i]!;
    const b = KEYS[i + 1]!;
    const k = (night - a.t) / (b.t - a.t);

    const u = this.material.uniforms;
    const horizon = u.uHorizon!.value as THREE.Color;
    (u.uTop!.value as THREE.Color).lerpColors(a.top, b.top, k);
    this.fog.color.lerpColors(a.fog, b.fog, k);
    // Rain greys the sky, thickens the fog and wets the streets.
    horizon.lerpColors(a.horizon, b.horizon, k).lerp(this.fog.color, rain * 0.5);
    u.uStars!.value = 1 - rain;
    u.uCloud!.value = 0.3 + rain * 0.6;
    u.uTime!.value = time;
    this.fog.density = 0.0075 + rain * 0.0035;
    this.background.copy(this.fog.color);

    this.city.uLit.value = a.lit + (b.lit - a.lit) * k;
    this.city.uSky.value.copy(horizon);
    this.city.uWet.value = rain;
  }
}
