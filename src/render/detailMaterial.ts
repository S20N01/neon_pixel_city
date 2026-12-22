import * as THREE from 'three';
import { FACADE } from '../world/facade';
import { CITY_LIGHT_GLSL, CITY_LIGHT_UNIFORMS, surfaceUniforms, type CityUniforms } from './cityLight';
import { cutaway, CUTAWAY_UNIFORMS } from './cutaway';
import { BAYER } from './glsl';

/**
 * Material for the modelled facade and rooftop details (sills, AC units,
 * balconies, awnings, fire escapes, ledges, rooftop gear). Lit exactly like
 * the tower walls (same lights, bands and fog) and dissolved by the same
 * cutaway, so the details read as part of the building.
 *
 * Geometry attributes: `color` (albedo), `aTint` (0..1 how much the
 * instance colour tints it), `aGlow` (emissive strength), and `aStretch` /
 * `aAnchor`, which let one mesh fit faces of any width: a stretched vertex
 * scales with the instance's x scale; an anchored one keeps its size and
 * sticks to the left end (−1), centre (0) or right end (+1). `aRim` moves a
 * vertex that many metres in from the instance's outer edges.
 *
 * `onFacade`: the details hang on a tower wall. Walls brighten with the
 * average glow of their windows once those shrink below a pixel (the tower's
 * far LOD); details on them follow, so they never read as dark holes.
 */
export function createDetailMaterial(city: CityUniforms, onFacade: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...surfaceUniforms(city), uSpill: { value: onFacade ? 1 : 0 } },
    fog: true,
    vertexColors: true,
    vertexShader: /* glsl */ `
      attribute float aTint;
      attribute float aGlow;
      attribute float aStretch;
      attribute float aAnchor;
      attribute float aRim;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vAlbedo;
      varying float vGlow;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        vec3 inst = vec3(1.0);
        #ifdef USE_INSTANCING_COLOR
          inst = instanceColor;
        #endif
        vAlbedo = color * mix(vec3(1.0), inst, aTint);
        vGlow = aGlow;
        vec3 p = position;
        vec3 nrm = normal;
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix;
          vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          // Anchored vertices keep their size along x (undo the instance's x scale).
          float ex = s.x;
          if (aStretch < 0.5) {
            p.x = aAnchor * 0.5 + (p.x - aAnchor * 0.5) / s.x;
            ex = 1.0;
          }
          p.xz -= sign(p.xz) * aRim / s.xz;
          // Instances are a Y rotation R times a scale, so the normal matrix is
          // R·diag(1/ex, 1/sy, 1/sz) = mat3(instanceMatrix)·diag(1/(sx·ex), 1/sy², 1/sz²).
          nrm = mat3(instanceMatrix) * (normal / (s * vec3(ex, s.y, s.z)));
        #endif
        vec4 wp = m * vec4(p, 1.0);
        vWorld = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * nrm);
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      ${CUTAWAY_UNIFORMS}
      uniform float uLit;
      uniform float uSpill;
      ${CITY_LIGHT_UNIFORMS}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vAlbedo;
      varying float vGlow;
      #include <common>
      #include <fog_pars_fragment>
      ${BAYER}
      ${CITY_LIGHT_GLSL}
      void main() {
        ${cutaway('fixture')}
        vec3 n = normalize(vNormalW);
        vec3 an = abs(n);
        vec2 cell = floor((an.x > 0.5 ? vWorld.zy : an.z > 0.5 ? vWorld.xy : vWorld.xz) * ${FACADE.texels.toFixed(1)});
        vec3 light = cityLight(n, vWorld, vec3(1.0, 0.6, 0.8), cell, uBands);
        // Contact shade where details meet the ground, like the walls get.
        light *= 0.55 + 0.45 * smoothstep(0.0, 1.0, vWorld.y);
        // The wall's far-LOD window glow (see the tower shader), above the shopfronts.
        vec3 fw = fwidth(vWorld);
        float lod = clamp(max(max(fw.x, fw.y), fw.z) * ${FACADE.texels.toFixed(1)} * 0.9 - 0.35, 0.0, 1.0);
        vec3 spill = vec3(0.55, 0.43, 0.36) * 0.4 * uLit * lod * uSpill * step(${FACADE.groundH.toFixed(2)}, vWorld.y);
        gl_FragColor = vec4(vAlbedo * (light + vGlow) + spill, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
