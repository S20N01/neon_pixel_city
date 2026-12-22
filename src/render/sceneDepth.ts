/** The depth of the finished scene, for things that are drawn on top of the picture afterwards. */
import type * as THREE from 'three';

export const SCENE_DEPTH = { tSceneDepth: { value: null as THREE.DepthTexture | null } };

/** `hidden()`: does something in the scene stand in front of this fragment? */
export const SCENE_DEPTH_GLSL = /* glsl */ `
  uniform highp sampler2D tSceneDepth;
  bool hidden() { return gl_FragCoord.z > texelFetch(tSceneDepth, ivec2(gl_FragCoord.xy), 0).x; }`;
