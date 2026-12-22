/**
 * Many places in the street glow, but only a few real lights exist. They fade
 * over to the sources that reach the courier best. A constant number of
 * lights means no shader ever recompiles, and a fixed cost per pixel on weak
 * GPUs.
 */
import * as THREE from 'three';
import { POOL_LIGHTS, type CityUniforms } from '../render/cityLight';
import type { LightSource } from './stage';

/** Seconds between two looks around for better sources. */
const LOOK_AROUND = 0.2;
/** Seconds a light takes to go out or come up. */
const FADE = 0.45;
/** A source that is already lit has to be beaten by this much, or two equal ones would take turns. */
const LOYALTY = 0.85;

interface Slot {
  readonly light: THREE.PointLight;
  source: LightSource | null;
  /** 0 = out, 1 = full. */
  level: number;
}

export class LightPool {
  private readonly sources: LightSource[] = [];
  private readonly slots: Slot[] = [];
  private readonly wanted: (LightSource | null)[] = [];
  private timer = 0;

  constructor(scene: THREE.Scene, private readonly city: CityUniforms) {
    for (let i = 0; i < POOL_LIGHTS; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 20, 1.7);
      this.slots.push({ light, source: null, level: 0 });
      this.wanted.push(null);
      scene.add(light);
    }
  }

  add(source: LightSource): void {
    this.sources.push(source);
  }

  update(p: THREE.Vector3, dt: number): void {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = LOOK_AROUND;
      this.choose(p);
    }
    const u = this.city;
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i]!;
      const stays = slot.source !== null && this.wanted.includes(slot.source);
      slot.level = Math.min(1, Math.max(0, slot.level + (stays ? dt : -dt) / FADE));
      if (slot.level === 0) this.take(slot, u, i);
      // Eased, so that a light neither starts nor stops with a jerk.
      const k = slot.level * slot.level * (3 - 2 * slot.level);
      const intensity = slot.source ? slot.source.intensity * k : 0;
      slot.light.intensity = intensity;
      if (slot.source) u.uLightColor.value[i]!.set(slot.source.color).multiplyScalar(intensity / 12);
    }
  }

  /** Moves an unlit light to a wanted source that has none yet. The street's shaders evaluate the same lights themselves. */
  private take(slot: Slot, u: CityUniforms, i: number): void {
    const next = this.wanted.find(s => s && !this.slots.some(o => o.source === s)) ?? null;
    if (next === null) return;
    slot.source = next;
    slot.light.position.copy(next.pos);
    slot.light.color.set(next.color);
    slot.light.distance = next.distance;
    u.uLightPos.value[i]!.copy(next.pos);
    u.uLightRange.value[i] = next.distance * 1.3;
  }

  /** Picks the sources that reach `p` best: a shop sign down the street beats a vending machine that is nearer but too weak. */
  private choose(p: THREE.Vector3): void {
    this.wanted.fill(null);
    const lit = (s: LightSource): boolean => this.slots.some(o => o.source === s);
    const far = (s: LightSource): number => (s.pos.distanceTo(p) / s.distance) * (lit(s) ? LOYALTY : 1);
    for (const s of this.sources) {
      let candidate: LightSource | null = s;
      for (let i = 0; i < this.wanted.length && candidate; i++) {
        const holder: LightSource | null = this.wanted[i]!;
        if (holder && far(holder) <= far(candidate)) continue;
        this.wanted[i] = candidate;
        candidate = holder;
      }
    }
  }
}
