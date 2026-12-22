/**
 * What the courier wears is lit by three.js's own lights, in the street and in
 * every room, in three flat bands like pixel art. Its picture says which
 * texels glow (see picture.ts).
 */
import * as THREE from 'three';
import { calmLamps } from '../render/cityLight';
import { HASH, TEXEL_GLSL } from '../render/glsl';

/** Brightest the lit body may get, as a multiple of its own colour (by luma). */
const MAX_LIGHT = 1.35;
/** The hero of the picture is never quite in the dark. */
const OWN_LIGHT = 0.42;

const exposure: THREE.IUniform<number> = { value: 1 };

/**
 * Scales the light on the courier's body (1 = as lit). The player sets it
 * from the lights around it, like a camera's auto exposure, so the bands
 * survive a bright interior instead of all clipping to the cap.
 */
export function setCourierExposure(value: number): void {
  exposure.value = value;
}

/** Shadow, middle, light: sampled with nearest filtering. */
function bands(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([92, 168, 255]), 3, 1, THREE.RedFormat);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

export function createCourierMaterial(picture: THREE.Texture): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ map: picture, gradientMap: bands() });
  m.onBeforeCompile = shader => {
    shader.uniforms.uExposure = exposure;
    calmLamps(shader);
    shader.fragmentShader = `uniform float uExposure;\n${HASH}\n${TEXEL_GLSL}\n${shader.fragmentShader}`
      .replace(
        '#include <map_fragment>',
        /* glsl */ `vec4 wears = texture2D(map, vMapUv);
	diffuseColor.rgb = wears.rgb;
	float glow = glowOf(wears.a);`,
      )
      .replace(
        'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
        /* glsl */ `vec3 lit = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * uExposure;
	const vec3 LUMA = vec3(0.299, 0.587, 0.114);
	float gain = dot(lit, LUMA) / max(dot(diffuseColor.rgb, LUMA), 0.04);
	lit *= min(1.0, ${MAX_LIGHT.toFixed(2)} / max(gain, 1e-4));
	lit += diffuseColor.rgb * ${OWN_LIGHT.toFixed(2)};
	// The more a texel glows, the less light it reflects.
	vec3 outgoingLight = lit * max(1.0 - glow * 2.0, 0.0) + diffuseColor.rgb * glow;`,
      );
  };
  m.customProgramCacheKey = () => 'courier';
  return m;
}
