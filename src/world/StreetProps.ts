/**
 * Street props from the layout: hydrants, bins, benches, bus shelters,
 * overhead cables with lanterns, and soft volumetric light cones under the
 * street lamps. Each prop kind is one vertex-coloured instanced mesh.
 */
import * as THREE from 'three';
import { NEON } from '../config';
import { coloredBox, instanced, merge } from '../render/geometry';
import { SIDEWALK_HEIGHT, type CityLayout, type Prop } from './cityLayout';

/** Local frame: the prop faces -z (toward the road). */
function propGeometry(kind: Prop['kind']): THREE.BufferGeometry {
  switch (kind) {
    case 'hydrant':
      return merge([
        coloredBox(0.36, 0.08, 0.36, 0, 0.04, 0, 0x5a1a2a),
        coloredBox(0.26, 0.52, 0.26, 0, 0.34, 0, 0xc8303e),
        coloredBox(0.44, 0.1, 0.12, 0, 0.42, 0, 0xa82838),
        coloredBox(0.3, 0.08, 0.3, 0, 0.64, 0, 0xf0c040),
        coloredBox(0.12, 0.08, 0.12, 0, 0.72, 0, 0xf0c040),
      ]);
    case 'bin':
      return merge([
        coloredBox(0.5, 0.78, 0.46, 0, 0.39, 0, 0x2a5a52),
        coloredBox(0.56, 0.08, 0.52, 0, 0.82, 0, 0x1c3a36),
        coloredBox(0.3, 0.05, 0.02, 0, 0.6, -0.24, 0x8ad8c0),
      ]);
    case 'bench':
      return merge([
        coloredBox(1.6, 0.07, 0.44, 0, 0.45, 0, 0x7a5040),
        coloredBox(1.6, 0.36, 0.06, 0, 0.74, 0.2, 0x7a5040),
        coloredBox(0.07, 0.45, 0.4, -0.7, 0.22, 0, 0x2a2d40),
        coloredBox(0.07, 0.45, 0.4, 0.7, 0.22, 0, 0x2a2d40),
      ]);
    case 'shelter':
      return merge([
        coloredBox(3.3, 0.1, 1.6, 0, 2.5, 0.15, 0x2a2d44),
        coloredBox(3.1, 2.15, 0.05, 0, 1.2, 0.85, 0x34466a),
        coloredBox(0.08, 2.5, 0.08, -1.55, 1.25, 0.85, 0x1c1e30),
        coloredBox(0.08, 2.5, 0.08, 1.55, 1.25, 0.85, 0x1c1e30),
        coloredBox(0.08, 2.5, 0.08, -1.55, 1.25, -0.5, 0x1c1e30),
        coloredBox(0.08, 2.5, 0.08, 1.55, 1.25, -0.5, 0x1c1e30),
        coloredBox(2.0, 0.07, 0.38, 0, 0.45, 0.6, 0x7a5040),
      ]);
  }
}

export function buildStreetProps(layout: CityLayout, scene: THREE.Scene): { update(time: number, rain: number): void } {
  const lambert = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (const kind of ['hydrant', 'bin', 'bench', 'shelter'] as const) {
    const items = layout.props.filter(p => p.kind === kind);
    if (!items.length) continue;
    scene.add(
      instanced(propGeometry(kind), lambert, items, (p, o) => {
        o.position.set(p.x, SIDEWALK_HEIGHT, p.z);
        o.rotation.y = p.rotY;
      }),
    );
  }

  // Shelter ad panels and roof edge glow.
  const shelters = layout.props.filter(p => p.kind === 'shelter');
  const adColors = [NEON.cyan, NEON.magenta, NEON.yellow, NEON.purple];
  scene.add(
    instanced(new THREE.BoxGeometry(0.06, 1.6, 1.1).translate(1.55, 1.25, 0.2), new THREE.MeshBasicMaterial(), shelters, (p, o, i) => {
      o.position.set(p.x, SIDEWALK_HEIGHT, p.z);
      o.rotation.y = p.rotY;
      return new THREE.Color(adColors[i % adColors.length]!).multiplyScalar(1.6);
    }),
    instanced(new THREE.BoxGeometry(3.3, 0.05, 0.05).translate(0, 2.44, -0.65), new THREE.MeshBasicMaterial({ color: new THREE.Color(NEON.cyan).multiplyScalar(2.2) }), shelters, (p, o) => {
      o.position.set(p.x, SIDEWALK_HEIGHT, p.z);
      o.rotation.y = p.rotY;
    }),
  );

  buildCables(layout, scene);
  return buildLampCones(layout, scene);
}

/** Sagging cables between facing facades; some carry a string of glowing lanterns. */
function buildCables(layout: CityLayout, scene: THREE.Scene): void {
  const SEG = 14;
  const pts: number[] = [];
  const lanterns: { x: number; y: number; z: number; c: THREE.Color }[] = [];
  for (const c of layout.cables) {
    const at = (t: number): [number, number, number] => [
      c.ax + (c.bx - c.ax) * t,
      c.ay + (c.by - c.ay) * t - c.sag * 4 * t * (1 - t),
      c.az + (c.bz - c.az) * t,
    ];
    for (let k = 0; k < SEG; k++) pts.push(...at(k / SEG), ...at((k + 1) / SEG));
    if (!c.lanterns) continue;
    const len = Math.hypot(c.bx - c.ax, c.bz - c.az);
    const n = Math.max(2, Math.floor(len / 1.7));
    const col = new THREE.Color(NEON[c.tint]).multiplyScalar(2.4);
    for (let k = 1; k < n; k++) {
      const [x, y, z] = at(k / n);
      lanterns.push({ x, y: y - 0.32, z, c: col });
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x0b0a16 }));
  lines.matrixAutoUpdate = false;
  scene.add(lines);
  scene.add(
    instanced(new THREE.BoxGeometry(0.26, 0.36, 0.26), new THREE.MeshBasicMaterial(), lanterns, (l, o) => {
      o.position.set(l.x, l.y, l.z);
      return l.c;
    }),
  );
}

/**
 * Light cones under the lamps: additive, brightest at the lamp and in the
 * middle of the cone, and denser when rain fills the air.
 */
function buildLampCones(layout: CityLayout, scene: THREE.Scene): { update(time: number, rain: number): void } {
  const H = 5.2;
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(1, 0.72, 0.4) }, uStrength: { value: 0.1 } },
    vertexShader: /* glsl */ `
      varying float vH;
      varying float vFacing;
      varying float vFade;
      varying float vDepth;
      flat varying float vNear;
      void main() {
        vH = position.y / ${H.toFixed(1)};
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vec3 nv = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        vFacing = abs(nv.z);
        // Additive light must fade out with distance rather than turn fog-coloured.
        vFade = clamp(1.0 - (-mvPosition.z - 45.0) / 70.0, 0.0, 1.0);
        vDepth = -mvPosition.z;
        vNear = projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0);
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uStrength;
      varying float vH;
      varying float vFacing;
      varying float vFade;
      varying float vDepth;
      flat varying float vNear;
      void main() {
        float a = uStrength * pow(clamp(vH, 0.0, 1.0), 1.4) * pow(vFacing, 2.0) * vFade;
        // The diorama camera clips what is close to it: fade out first, or the beam ends in a hard slice.
        a *= smoothstep(0.5, 4.5, vDepth - vNear);
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
  });
  const geo = new THREE.CylinderGeometry(0.22, 2.7, H, 14, 1, true).translate(0, H / 2, 0);
  const mesh = instanced(geo, material, layout.lamps, (l, o) => {
    o.position.set(l.x, 0.2, l.z);
    o.rotation.y = l.rotY;
    o.translateZ(-1.1);
  });
  mesh.renderOrder = 3;
  scene.add(mesh);
  return {
    update(time: number, rain: number): void {
      material.uniforms.uStrength!.value = (0.07 + rain * 0.09) * (0.94 + 0.06 * Math.sin(time * 1.7));
    },
  };
}
