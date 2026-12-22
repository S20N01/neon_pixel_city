import type * as THREE from 'three';
import type { Interactable } from '../game/Level';
import type { CityUniforms } from '../render/cityLight';
import type { CityLayout } from './cityLayout';

/** A place that glows. Only a few get a real light at a time (see LightPool). */
export interface LightSource {
  pos: THREE.Vector3;
  color: number;
  intensity: number;
  distance: number;
}

/**
 * What every part of the street is built with. Each part has its own file with
 * one builder that takes a stage, and CityLevel calls them one after another:
 * something new in the street means one new file and one more line there.
 */
export interface Stage {
  /** Where everything is. */
  readonly layout: CityLayout;
  readonly scene: THREE.Scene;
  /** Time, weather and light, shared by every material. */
  readonly uniforms: CityUniforms;
  /** Runs `fn` every frame. `time` is the game's clock in seconds, `rain` runs from 0 to 1. */
  animate(fn: (time: number, rain: number) => void): void;
  /** Adds a place that lights people, walls and the wet ground around it. */
  shine(source: LightSource): void;
  /** Adds something the courier can use. */
  offer(item: Interactable): void;
}
