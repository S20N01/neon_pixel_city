import * as THREE from 'three';
import { NEON, type NeonKey } from '../config';

/** One of the city's neon colours. Anything brighter than 1 blooms. */
export const neonColor = (key: NeonKey, intensity = 1): THREE.Color => new THREE.Color(NEON[key]).multiplyScalar(intensity);
