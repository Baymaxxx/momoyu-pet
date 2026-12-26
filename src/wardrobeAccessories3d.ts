import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { KuroCatEngine3D } from './catEngine3d';
import type { Character3DAccessoryFit, Character3DAdapter } from './customCharacterTypes';
import {
  cloneWardrobeData,
  type AccessoryAnimKind,
  type AccessoryLoadout,
  type AccessoryPackageSpec,
  type AccessorySlot,
  type AccessoryTabSlot,
  type AccessoryTransform,
  type CustomSlotAccessory,
  type CustomStickerConfig,
  type ProceduralShape,
} from './wardrobeTypes';
import { clampNum, getAccessoryMeta, getSlotTransform, isDefaultTransform } from './wardrobeAccessories';

/** Exact same studio-lit shader used by KuroCat's official 3D headphones so hats look 100% native! */
function createStudioMat(
  hexColor: string,
  specStrength = 0.22,
  rimStrength = 0.22,
  rimHex = '#d5e4ff',
  emissiveBoost = 0,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBase: { value: new THREE.Color(hexColor) },
      uRim: { value: new THREE.Color(rimHex) },
      uSpec: { value: specStrength },
      uRimAmt: { value: rimStrength },
      uEmit: { value: emissiveBoost },
    },
    vertexShader: `
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uBase;
      uniform vec3 uRim;
      uniform float uSpec;
      uniform float uRimAmt;
      uniform float uEmit;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewPos);
        vec3 L = normalize(vec3(-0.35, 0.72, 0.60));
        float ndl = dot(N, L);
        float wrap = clamp(ndl * 0.52 + 0.58, 0.26, 1.15);
        vec3 col = uBase * mix(0.64, 1.18, wrap);
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 26.0) * uSpec;
        float fres = pow(1.0 - max(dot(N, V), 0.0), 2.4) * uRimAmt;
        col += vec3(spec) + uRim * fres + uBase * uEmit;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).geometry) {
      (obj as THREE.Mesh).geometry.dispose();
    }
    const mat = (obj as THREE.Mesh).material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => {
        if ((m as THREE.MeshBasicMaterial).map) (m as THREE.MeshBasicMaterial).map?.dispose();
        m.dispose();
      });
    } else if (mat) {
      if ((mat as THREE.MeshBasicMaterial).map) (mat as THREE.MeshBasicMaterial).map?.dispose();
      mat.dispose();
    }
  });
}

function disposeGroup(group: THREE.Group): void {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    disposeObject3D(child);
  }
}

function smoothstepNum(edge0: number, edge1: number, x: number): number {
  const t = clampNum((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mixNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

const HEAD_CY_3D = 1.56;
const BODY_H_3D = 1.98;
const Z_SCALE_3D = 0.82;
const W_HEAD_3D = Math.pow(smoothstepNum(0.14, 1.75, HEAD_CY_3D), 1.45);
const S_HEAD_3D = smoothstepNum(0.18, BODY_H_3D, HEAD_CY_3D);

function buildHeadTopMeshGroup(
  id: string,
  color: string,
  accent: string,
): { group: THREE.Group; animKind?: 'halo' | 'sprout'; baseY?: number } {
  const g = new THREE.Group();
  const mainMat = createStudioMat(color, 0.18, 0.24);
  const accMat = createStudioMat(accent, 0.42, 0.28, '#fff4cc');
  let animKind: 'halo' | 'sprout' | undefined;
  let baseY: number | undefined;

  if (id === 'xmas-antlers') {
    g.position.set(0, 0.43, 0.12);
    const berry = createStudioMat('#bc3429', 0.35);
    const stem = (points: [number, number, number][], thickness: number, roundStart = false) => {
      const path = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(path, 12, thickness, 8), mainMat));
      for (const t of roundStart ? [0, 1] : [1]) {
        const tip = new THREE.Mesh(new THREE.SphereGeometry(thickness, 10, 8), mainMat);
        tip.position.copy(path.getPoint(t));
        g.add(tip);
      }
    };
    stem([[-0.28, -0.05, 0], [0, 0.018, 0.022], [0.28, -0.05, 0]], 0.025, true);
    for (const side of [-1, 1]) {
      stem([[0.15 * side, -0.02, 0], [0.19 * side, 0.13, 0], [0.17 * side, 0.28, -0.025]], 0.033);
      stem([[0.19 * side, 0.105, 0], [0.27 * side, 0.15, 0], [0.29 * side, 0.215, 0.005]], 0.026);
      stem([[0.18 * side, 0.18, 0], [0.11 * side, 0.23, -0.014]], 0.024);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), accMat);
      leaf.scale.set(1.7, 0.8, 0.52);
      leaf.rotation.z = side * 0.44;
      leaf.position.set(side * 0.076, 0.058, 0.05);
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 8), berry);
      fruit.position.set(side * 0.031, 0.034, 0.077);
      g.add(leaf, fruit);
    }
  } else if (id === 'witch-hat') {
    g.position.set(0, 0.41, -0.01);
    g.rotation.set(-0.08, 0, -0.09);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.54, 0.036, 30), mainMat);
    brim.scale.set(1.0, 1, 0.88);
    g.add(brim);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.275, 0.075, 24), accMat);
    band.position.y = 0.05;
    g.add(band);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.035), createStudioMat('#ffe066', 0.6, 0.3));
    buckle.position.set(0, 0.055, 0.255);
    g.add(buckle);

    const cone1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.26, 0.34, 24), mainMat);
    cone1.position.y = 0.23;
    g.add(cone1);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.28, 20), mainMat);
    tip.position.set(0.08, 0.48, -0.03);
    tip.rotation.z = -0.52;
    tip.rotation.x = -0.14;
    g.add(tip);

    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), accMat);
    star.position.set(0.16, 0.58, -0.05);
    g.add(star);
  } else if (id === 'beret') {
    g.position.set(0.05, 0.43, -0.01);
    g.rotation.set(-0.05, 0, -0.22);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.37, 26, 18), mainMat);
    dome.scale.set(1.12, 0.46, 0.96);
    dome.position.y = 0.06;
    g.add(dome);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.036, 10, 24), mainMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.02;
    g.add(rim);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.09, 10), mainMat);
    stem.position.set(0.02, 0.24, 0);
    stem.rotation.z = -0.25;
    g.add(stem);

    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), accMat);
    pin.position.set(-0.22, 0.06, 0.27);
    g.add(pin);
  } else if (id === 'sprout') {
    g.position.set(0, 0.405, 0.02);

    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.015, 0.11, 0.01),
      new THREE.Vector3(0, 0.21, 0),
    ]);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 12, 0.022, 8, false), mainMat);
    g.add(stem);

    for (const s of [-1, 1] as const) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), s > 0 ? accMat : mainMat);
      leaf.scale.set(1.25, 0.42, 0.72);
      leaf.position.set(s * 0.115, 0.235, 0.01);
      leaf.rotation.z = s * 0.42;
      leaf.rotation.y = -s * 0.2;
      g.add(leaf);
    }

    animKind = 'sprout';
    baseY = 0.405;
  } else if (id === 'halo') {
    g.position.set(0, 0.58, -0.01);
    const glowMat = createStudioMat(color, 0.55, 0.55, accent, 0.42);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.032, 14, 36), glowMat);
    ring.rotation.x = Math.PI / 2 - 0.12;
    g.add(ring);
    animKind = 'halo';
    baseY = 0.58;
  } else if (id === 'straw-hat') {
    g.position.set(0, 0.41, 0);
    g.rotation.set(-0.06, 0, -0.05);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.58, 0.032, 32), mainMat);
    brim.scale.set(1.02, 1, 0.90);
    g.add(brim);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.30, 0.19, 26), mainMat);
    crown.position.y = 0.105;
    g.add(crown);

    const domeTop = new THREE.Mesh(new THREE.SphereGeometry(0.25, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), mainMat);
    domeTop.scale.y = 0.35;
    domeTop.position.y = 0.195;
    g.add(domeTop);

    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.308, 0.06, 26), accMat);
    ribbon.position.y = 0.048;
    g.add(ribbon);

    for (const s of [-1, 1] as const) {
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), accMat);
      wing.scale.set(1.2, 0.65, 0.5);
      wing.position.set(0.27 + s * 0.05, 0.05, 0.18 - s * 0.03);
      wing.rotation.y = 0.9;
      g.add(wing);
    }
  } else if (id === 'fish-clip') {
    g.position.set(0.24, 0.37, 0.25);
    g.rotation.set(0.18, 0.38, -0.35);

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), mainMat);
    body.scale.set(1.45, 0.82, 0.42);
    g.add(body);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.11, 4), accMat);
    tail.rotation.z = -Math.PI / 2;
    tail.scale.set(1, 1, 0.45);
    tail.position.set(0.16, 0, 0);
    g.add(tail);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), createStudioMat('#151720', 0.4, 0.2));
    eye.position.set(-0.075, 0.015, 0.042);
    g.add(eye);

    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), accMat);
    fin.scale.set(1.1, 0.55, 0.35);
    fin.position.set(0.01, 0.08, 0);
    g.add(fin);
  } else if (id === 'chef-hat') {
    g.position.set(0, 0.415, 0);
    g.rotation.set(-0.05, 0, 0.04);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.23, 0.15, 24), mainMat);
    band.position.y = 0.07;
    g.add(band);

    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.236, 0.018, 8, 24), accMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.015;
    g.add(trim);

    const puffPositions: Array<[number, number, number, number]> = [
      [0, 0.26, 0, 0.21],
      [-0.14, 0.22, 0.06, 0.15],
      [0.14, 0.22, 0.06, 0.15],
      [-0.11, 0.23, -0.10, 0.14],
      [0.11, 0.23, -0.10, 0.14],
    ];
    for (const [px, py, pz, pr] of puffPositions) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(pr, 16, 12), mainMat);
      puff.position.set(px, py, pz);
      g.add(puff);
    }
  } else if (id === 'bucket-hat') {
    g.position.set(0, 0.39, 0.01);
    g.rotation.set(-0.04, 0, -0.06);

    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.34, 0.20, 26), mainMat);
    top.position.y = 0.11;
    g.add(top);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.49, 0.12, 28, 1, true), mainMat);
    brim.material.side = THREE.DoubleSide;
    brim.position.y = -0.02;
    g.add(brim);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.345, 0.045, 26), accMat);
    band.position.y = 0.03;
    g.add(band);
  }

  return { group: g, animKind, baseY };
}

function buildFaceMeshGroup(id: string, getSurfaceZ: (x: number, y: number) => number): THREE.Group {
  const g = new THREE.Group();
  const eyeY = 0.105;
  const zFront = getSurfaceZ(0, eyeY) + 0.055;

  if (id === 'friday-shades') {
    const rim = createStudioMat('#3b261b', 0.24);
    const amber = createStudioMat('#78412a', 0.38, 0.28, '#ffcc87');
    const gold = createStudioMat('#e4b857', 0.52);
    const reflection = createStudioMat('#fff3d8', 0.36);
    const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 16, Math.PI), gold);
    bridge.position.set(0, eyeY, zFront);
    g.add(bridge);
    for (const side of [-1, 1]) {
      const cx = side * 0.228;
      const frame = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.263, 0.168, 3, 0.082), rim);
      frame.scale.z = 0.24;
      frame.position.set(cx, eyeY, zFront);
      const lens = new THREE.Mesh(new RoundedBoxGeometry(0.296, 0.22, 0.138, 3, 0.067), amber);
      lens.scale.z = 0.2;
      lens.position.set(cx, eyeY, zFront + 0.013);
      const glint = new THREE.Mesh(new RoundedBoxGeometry(0.018, 0.086, 0.01, 2, 0.005), reflection);
      glint.rotation.z = -0.64;
      glint.position.set(cx - 0.078, eyeY + 0.046, zFront + 0.028);
      const arm = new THREE.Mesh(new RoundedBoxGeometry(0.027, 0.038, 0.49, 2, 0.013), rim);
      arm.position.set(side * 0.397, eyeY + 0.048, zFront - 0.23);
      arm.rotation.y = side * -0.08;
      g.add(frame, lens, glint, arm);
    }
  } else if (id === 'pixel-shades') {
    const darkMat = createStudioMat('#141824', 0.48, 0.36, '#9eb5db');
    const glintMat = createStudioMat('#ffffff', 0.5, 0.2, '#ffffff', 0.25);

    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.056, 0.040), darkMat);
    bar.position.set(0, eyeY + 0.148, zFront + 0.012);
    g.add(bar);

    for (const s of [-1, 1] as const) {
      const cx = s * 0.228;
      const layers: Array<[number, number, number]> = [
        [0.36, 0.072, 0.092],
        [0.34, 0.072, 0.022],
        [0.29, 0.068, -0.044],
      ];
      for (const [w, h, dy] of layers) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.040), darkMat);
        m.position.set(cx, eyeY + dy, zFront + 0.012);
        g.add(m);
      }
      const gl1 = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.042, 0.044), glintMat);
      gl1.position.set(cx - 0.065, eyeY + 0.092, zFront + 0.016);
      const gl2 = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.042, 0.044), glintMat);
      gl2.position.set(cx - 0.015, eyeY + 0.038, zFront + 0.016);
      g.add(gl1, gl2);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.046, 0.46), darkMat);
      arm.position.set(s * 0.415, eyeY + 0.144, zFront - 0.21);
      g.add(arm);
    }
  } else if (id === 'round-glasses') {
    const goldMat = createStudioMat('#e8c15d', 0.72, 0.35, '#fff6cc');
    const lensMat = new THREE.MeshBasicMaterial({
      color: '#a8e4ff',
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    for (const s of [-1, 1] as const) {
      const cx = s * 0.228;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.014, 10, 28), goldMat);
      rim.position.set(cx, eyeY, zFront);
      g.add(rim);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.148, 24), lensMat);
      lens.position.set(cx, eyeY, zFront - 0.003);
      g.add(lens);

      const temple = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.42, 8), goldMat);
      temple.rotation.x = Math.PI / 2;
      temple.position.set(s * 0.388, eyeY + 0.01, zFront - 0.21);
      g.add(temple);
    }

    const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.011, 8, 16, Math.PI), goldMat);
    bridge.position.set(0, eyeY + 0.005, zFront);
    g.add(bridge);
  } else if (id === 'heart-blush') {
    const pinkMat = createStudioMat('#ff7aa8', 0.35, 0.3, '#ffd6e6', 0.14);
    const starMat = createStudioMat('#ffe066', 0.5, 0.3, '#fff6cc', 0.2);
    const cheekY = -0.055;
    for (const s of [-1, 1] as const) {
      const cx = s * 0.31;
      const cz = getSurfaceZ(cx, cheekY) + 0.036;
      const pill = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), pinkMat);
      pill.scale.set(1.25, 0.72, 0.35);
      pill.position.set(cx, cheekY, cz);
      pill.rotation.y = s * 0.45;
      g.add(pill);

      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), starMat);
      star.position.set(cx + s * 0.055, cheekY + 0.055, cz - 0.01);
      g.add(star);
    }
  }

  return g;
}

function buildNeckMeshGroup(id: string, color: string, accent: string, cr: number): THREE.Group {
  const g = new THREE.Group();
  const zScale = Z_SCALE_3D;

  const mainMat = createStudioMat(color, 0.24, 0.22);
  const accMat = createStudioMat(accent, 0.55, 0.3, '#fff4cc');

  if (id === 'winter-scarf') {
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(cr + 0.02, 0.071, 14, 44), mainMat);
    wrap.rotation.x = Math.PI / 2;
    wrap.scale.set(1, zScale, 1.18);
    g.add(wrap);
    for (const side of [-1, 1]) {
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(cr + 0.087, 0.008, 6, 44), accMat);
      stripe.rotation.x = Math.PI / 2;
      stripe.scale.y = zScale;
      stripe.position.y = side * 0.026;
      g.add(stripe);
    }
    const tail = new THREE.Group();
    tail.position.set(-cr * 0.36, -0.15, (cr + 0.068) * zScale);
    tail.rotation.set(-0.22, -0.22, -0.16);
    tail.add(new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.3, 0.064, 3, 0.032), mainMat));
    for (const y of [-0.104, -0.073]) {
      const band = new THREE.Mesh(new RoundedBoxGeometry(0.158, 0.015, 0.068, 2, 0.007), accMat);
      band.position.y = y;
      tail.add(band);
    }
    for (let n = -2; n <= 2; n++) {
      const fringe = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.042, 8), accMat);
      fringe.position.set(0.029 * n, -0.166, 0);
      tail.add(fringe);
    }
    g.add(tail);
  } else if (id === 'red-bowtie') {
    const strapR = cr + 0.014;
    const strapPts: THREE.Vector3[] = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      strapPts.push(
        new THREE.Vector3(
          Math.sin(a) * strapR,
          0.010 * (1 - Math.cos(a)),
          Math.cos(a) * strapR * zScale,
        ),
      );
    }
    const strap = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strapPts, true), 40, 0.022, 8, true),
      mainMat,
    );
    g.add(strap);

    const bow = new THREE.Group();
    bow.position.set(0, -0.010, (cr + 0.036) * zScale);
    for (const s of [-1, 1] as const) {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.090, 0.17, 14), mainMat);
      wing.rotation.z = (s * Math.PI) / 2;
      wing.scale.set(1.0, 1.0, 0.50);
      wing.position.set(s * 0.092, 0, 0);
      bow.add(wing);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), accMat);
    knot.scale.set(0.95, 1.05, 0.82);
    knot.position.z = 0.012;
    bow.add(knot);
    g.add(bow);
  }

  return g;
}

/** Matches KuroCatEngine3D's native sculpted neon gaming headset for standalone 3D thumbnails. */
function buildHeadsetMeshGroup(): THREE.Group {
  const g = new THREE.Group();
  const shellMat = createStudioMat('#2b3242', 0.34, 0.36, '#a0b8df');
  const padMat = createStudioMat('#414a5e', 0.14, 0.22, '#8da0bf');
  const metalMat = createStudioMat('#adb9ce', 0.62, 0.38, '#edf4ff');
  const boomMat = createStudioMat('#242a38', 0.24, 0.26, '#879ab8');
  const ledMat = new THREE.MeshBasicMaterial({ color: '#d4f53d' });
  const micLedMat = new THREE.MeshBasicMaterial({ color: '#52f7d4' });

  const archCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-0.675, 0.09, -0.015),
      new THREE.Vector3(-0.635, 0.33, -0.068),
      new THREE.Vector3(-0.36, 0.495, -0.106),
      new THREE.Vector3(0.0, 0.535, -0.114),
      new THREE.Vector3(0.36, 0.495, -0.106),
      new THREE.Vector3(0.635, 0.33, -0.068),
      new THREE.Vector3(0.675, 0.09, -0.015),
    ],
    false,
    'centripetal',
  );
  g.add(new THREE.Mesh(new THREE.TubeGeometry(archCurve, 28, 0.046, 10, false), shellMat));

  const padPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 12; i++) {
    const u = mixNum(0.24, 0.76, i / 12);
    const p = archCurve.getPoint(u);
    padPts.push(new THREE.Vector3(p.x * 0.96, p.y - 0.036, p.z + 0.012));
  }
  g.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(padPts, false, 'centripetal'), 16, 0.032, 8, false),
      padMat,
    ),
  );

  for (const s of [-1, 1] as const) {
    const sliderPts = [
      archCurve.getPoint(s < 0 ? 0.02 : 0.98),
      archCurve.getPoint(s < 0 ? 0.09 : 0.91),
      archCurve.getPoint(s < 0 ? 0.16 : 0.84),
    ];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sliderPts), 8, 0.052, 8, false), metalMat));

    const cup = new THREE.Group();
    cup.position.set(s * 0.652, 0.045, 0.012);
    cup.rotation.set(0, s * 0.08, -s * 0.10);

    const cushionGeo = new THREE.TorusGeometry(0.145, 0.058, 12, 20);
    cushionGeo.rotateY(Math.PI / 2);
    const cushion = new THREE.Mesh(cushionGeo, padMat);
    cushion.scale.set(0.95, 1.18, 0.94);
    cup.add(cushion);

    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.185, 16, 12), shellMat);
    shell.position.set(s * 0.048, 0, 0);
    shell.scale.set(0.56, 1.12, 0.90);
    cup.add(shell);

    const rimGeo = new THREE.TorusGeometry(0.155, 0.022, 10, 20);
    rimGeo.rotateY(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, metalMat);
    rim.position.set(s * 0.068, 0, 0);
    rim.scale.set(0.85, 1.12, 0.91);
    cup.add(rim);

    const capGeo = new THREE.CylinderGeometry(0.068, 0.078, 0.032, 14);
    capGeo.rotateZ(Math.PI / 2);
    const cap = new THREE.Mesh(capGeo, metalMat);
    cap.position.set(s * 0.132, 0, 0);
    cap.scale.set(1.0, 1.08, 0.92);
    cup.add(cap);

    const ledRingGeo = new THREE.TorusGeometry(0.112, 0.016, 8, 22);
    ledRingGeo.rotateY(Math.PI / 2);
    const ledRing = new THREE.Mesh(ledRingGeo, ledMat);
    ledRing.position.set(s * 0.138, 0, 0);
    ledRing.scale.set(1.0, 1.10, 0.92);
    cup.add(ledRing);

    const ledDot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), ledMat);
    ledDot.position.set(s * 0.150, 0, 0);
    ledDot.scale.set(0.45, 1.0, 1.0);
    cup.add(ledDot);

    const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.09, 10), metalMat);
    yoke.position.set(s * 0.032, 0.195, -0.025);
    yoke.rotation.z = s * 0.16;
    cup.add(yoke);

    g.add(cup);
  }

  const micCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.64, -0.065, 0.075),
    new THREE.Vector3(-0.585, -0.148, 0.31),
    new THREE.Vector3(-0.415, -0.168, 0.495),
    new THREE.Vector3(-0.235, -0.132, 0.562),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(micCurve, 16, 0.017, 8, false), boomMat));

  const micJoint = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), metalMat);
  micJoint.position.set(-0.645, -0.062, 0.072);
  g.add(micJoint);

  const micTip = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), padMat);
  micTip.position.set(-0.222, -0.128, 0.568);
  micTip.rotation.set(0, -0.35, 0.22);
  micTip.scale.set(1.32, 0.88, 0.88);
  g.add(micTip);

  const micLed = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), micLedMat);
  micLed.position.set(-0.172, -0.118, 0.588);
  g.add(micLed);

  return g;
}

function createAccPrimitiveGeometry(shape: ProceduralShape): THREE.BufferGeometry {
  switch (shape) {
    case 'sphere':
    case 'ellipsoid':
      return new THREE.SphereGeometry(1, 22, 16);
    case 'box':
      return new THREE.BoxGeometry(1, 1, 1);
    case 'roundedBox':
      return new RoundedBoxGeometry(1, 1, 1, 3, 0.16);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 22);
    case 'cone':
      return new THREE.ConeGeometry(0.5, 1, 22);
    case 'torus':
      return new THREE.TorusGeometry(0.5, 0.16, 14, 28);
    case 'capsule':
      return new THREE.CapsuleGeometry(0.35, 0.45, 8, 16);
    default:
      return new THREE.SphereGeometry(1, 20, 14);
  }
}

export function buildProceduralAccessoryMeshGroup(spec: AccessoryPackageSpec): THREE.Group {
  const g = new THREE.Group();
  const prims = spec.procedural3d?.primitives || [];
  const geoCache = new Map<ProceduralShape, THREE.BufferGeometry>();
  for (const p of prims) {
    let geo = geoCache.get(p.shape);
    if (!geo) {
      geo = createAccPrimitiveGeometry(p.shape);
      geoCache.set(p.shape, geo);
    }
    const rough = typeof p.roughness === 'number' ? p.roughness : 0.55;
    const specAmt = Math.max(0.08, Math.min(0.65, (1 - rough) * 0.72));
    const emitBoost = p.emissive ? 0.52 : 0.0;
    const mat = createStudioMat(p.color || '#f5c842', specAmt, 0.24, p.emissive || '#fff4d6', emitBoost);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
    if (p.rot) mesh.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
    mesh.scale.set(p.scale[0], p.scale[1], p.scale[2]);
    g.add(mesh);
  }
  return g;
}

export function createCommunityAccessory3DPreviewMesh(spec: AccessoryPackageSpec): THREE.Group {
  if (spec.mode === 'procedural_3d') {
    return buildProceduralAccessoryMeshGroup(spec);
  }
  return new THREE.Group();
}

function compactLoadoutSignature(lo: AccessoryLoadout): string {
  const customSig = lo.customSlotAccessories
    ? Object.entries(lo.customSlotAccessories)
        .map(([k, v]) => `${k}:${v?.id || ''}:${v?.dataUrl?.length || 0}`)
        .sort()
        .join(',')
    : '';
  const communitySig = lo.communitySlotAccessories
    ? Object.entries(lo.communitySlotAccessories)
        .map(([k, v]) => {
          const sp = v?.spec;
          if (!sp) return `${k}:none`;
          const payloadTag =
            sp.mode === 'procedural_3d'
              ? `p${sp.procedural3d?.primitives?.length || 0}`
              : sp.mode === 'sticker_2d'
                ? `s${sp.sticker?.dataUrl?.length || sp.sticker?.url?.length || 0}`
                : `g${sp.glb?.dataUrl?.length || sp.glb?.url?.length || 0}`;
          return `${k}:${v.id}:${sp.mode}:${sp.anim || ''}:${payloadTag}`;
        })
        .sort()
        .join(',')
    : '';
  const stickerSig = lo.customSticker
    ? `${lo.customSticker.x}:${lo.customSticker.y}:${lo.customSticker.scale}:${lo.customSticker.rotationDeg}:${lo.customSticker.dataUrl?.length || 0}`
    : '';
  return JSON.stringify({
    headTop: lo.headTop ?? null,
    headTopColor: lo.headTopColor ?? null,
    headTopAccent: lo.headTopAccent ?? null,
    face: lo.face ?? null,
    neck: lo.neck ?? null,
    neckColor: lo.neckColor ?? null,
    neckAccent: lo.neckAccent ?? null,
    headset: Boolean(lo.headset),
    transforms: lo.transforms ?? null,
    customMeta: lo.customSlotMeta ?? null,
    communityMeta: lo.communitySlotMeta ?? null,
    customSig,
    communitySig,
    stickerSig,
  });
}

/** Builds a standalone sculpted 3D mesh for Accessories Plaza 3D card thumbnails. */
export function createAccessory3DPreviewMesh(
  slot: 'headTop' | 'face' | 'neck' | 'headset',
  id: string,
  color?: string,
  accent?: string,
): THREE.Group {
  if (slot === 'headset' || id === 'headset') {
    return buildHeadsetMeshGroup();
  }
  const meta = getAccessoryMeta(id);
  const col = color || meta?.defaultColor || '#2d214a';
  const acc = accent || meta?.defaultAccent || '#f5c842';
  if (slot === 'headTop') {
    return buildHeadTopMeshGroup(id, col, acc).group;
  }
  if (slot === 'face') {
    return buildFaceMeshGroup(id, () => 0.49);
  }
  return buildNeckMeshGroup(id, col, acc, 0.56);
}

interface Engine3DInternals {
  scene?: THREE.Scene;
  headMount: THREE.Group;
  catRoot: THREE.Group;
  headsetGroup?: THREE.Group;
  activeCustomAdapter?: Character3DAdapter | null;
  surfaceZ?: (x: number, y: number) => number;
  radiusAtY?: (y: number) => number;
  collarY?: number;
  collarR?: number;
  bend?: { x: number; z: number; squash: number; bellySwell: number };
  headRot?: { pitch: number; yaw: number; roll: number };
  wakeRendering?: () => void;
}

/**
 * Mounts real sculpted Three.js 3D hats, facewear, neckwear, and custom stickers
 * directly onto KuroCatEngine3D's `headMount` and `catRoot`!
 */
export class AccessoryStage3D {
  private readonly engine: KuroCatEngine3D;
  private readonly headGroup = new THREE.Group();
  private readonly faceGroup = new THREE.Group();
  private readonly neckGroup = new THREE.Group();
  private readonly customHeadsetGroup = new THREE.Group();
  private readonly stickerGroup = new THREE.Group();
  private readonly tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly tmpVec = new THREE.Vector3();

  private animatedNodes: Array<{
    obj: THREE.Object3D;
    kind: 'halo' | 'sprout' | Exclude<AccessoryAnimKind, 'none'>;
    baseY: number;
  }> = [];
  private glbLoadSeq = 0;
  private phase = 0;
  private lastTs = 0;
  private currentLoadout: AccessoryLoadout = { headTop: null, face: null, neck: null };
  private lastAppliedSig = '';
  private prevSceneBeforeRender: THREE.Scene['onBeforeRender'] | null = null;
  private hookedScene: THREE.Scene | null = null;
  private usingCustomAdapter = false;
  private activeFit: Character3DAccessoryFit | null = null;

  constructor(engine: KuroCatEngine3D) {
    this.engine = engine;
    const raw = engine as unknown as Engine3DInternals;
    raw.headMount.add(this.headGroup);
    raw.headMount.add(this.faceGroup);
    raw.headMount.add(this.customHeadsetGroup);
    raw.headMount.add(this.stickerGroup);
    raw.catRoot.add(this.neckGroup);

    // Sync custom character mounts, neckGroup & native headset transform synchronously inside Three.js render()
    if (raw.scene) {
      const scene = raw.scene;
      this.hookedScene = scene;
      this.prevSceneBeforeRender = scene.onBeforeRender;
      const prev = this.prevSceneBeforeRender;
      scene.onBeforeRender = (...args) => {
        prev.apply(scene, args);
        this.syncCustomAdapterMount();
        this.stepAnim();
        this.syncNeckTransform();
        this.syncHeadsetTransform();
      };
    }
  }

  /**
   * Dynamically reparents `headGroup` & `faceGroup` between the standard cat `headMount`
   * and an active custom 3D character adapter's bone-attached mounts (e.g. Naiwa's `headTopMount` / `faceMount`).
   * Runs inside `scene.onBeforeRender` (O(1) pointer check) so async GLB finishes attach on the exact first frame.
   */
  private syncCustomAdapterMount(forceRebuild = false): boolean {
    const raw = this.engine as unknown as Engine3DInternals;
    const rawAdapter = raw.activeCustomAdapter ?? null;
    const adapter = rawAdapter && rawAdapter.isReady?.() !== false ? rawAdapter : null;
    const nextUsingCustom = Boolean(adapter);
    const nextFit = adapter?.getAccessoryFit?.() ?? null;

    const changed = nextUsingCustom !== this.usingCustomAdapter || nextFit !== this.activeFit;
    if (!changed && !forceRebuild) return false;

    this.usingCustomAdapter = nextUsingCustom;
    this.activeFit = nextFit;

    if (nextUsingCustom) {
      if (nextFit) {
        if (this.headGroup.parent !== nextFit.headTopMount) {
          nextFit.headTopMount.add(this.headGroup);
        }
        if (this.faceGroup.parent !== nextFit.faceMount) {
          nextFit.faceMount.add(this.faceGroup);
        }
      } else {
        // Custom character GLB still loading — detach so accessories never flash floating in mid-air
        this.headGroup.removeFromParent();
        this.faceGroup.removeFromParent();
      }
      this.neckGroup.visible = Boolean(nextFit?.allowedSlots.includes('neck'));
      this.customHeadsetGroup.visible = Boolean(nextFit?.allowedSlots.includes('headset'));
      this.stickerGroup.visible = false;
    } else {
      if (this.headGroup.parent !== raw.headMount) {
        raw.headMount.add(this.headGroup);
      }
      if (this.faceGroup.parent !== raw.headMount) {
        raw.headMount.add(this.faceGroup);
      }
      this.neckGroup.visible = true;
      this.customHeadsetGroup.visible = true;
      this.stickerGroup.visible = true;
    }

    if (changed && !forceRebuild) {
      this.rebuild();
    }
    return changed;
  }

  private getSurfaceZ(x: number, y: number): number {
    if (this.usingCustomAdapter) {
      return 0.49;
    }
    const raw = this.engine as unknown as Engine3DInternals;
    if (typeof raw.surfaceZ === 'function') {
      try {
        return raw.surfaceZ(x, y);
      } catch {
        // fallback below
      }
    }
    return 0.49;
  }

  private getCollarMetrics(): { y: number; r: number } {
    const raw = this.engine as unknown as Engine3DInternals;
    return {
      y: typeof raw.collarY === 'number' ? raw.collarY : 1.32,
      r: typeof raw.collarR === 'number' ? raw.collarR : 0.56,
    };
  }

  /**
   * Mirrors the exact GPU CAT_BODY vertex shader deformation at neck height so every 3D neck
   * accessory hugs the live neck surface tightly during mouse leaning, typing, petting,
   * kneading, scruff lifting, dizzy wobble, and skin contour changes.
   */
  public syncNeckTransform(): void {
    if (this.usingCustomAdapter || this.neckGroup.children.length === 0) return;
    const raw = this.engine as unknown as Engine3DInternals;
    const collarY = typeof raw.collarY === 'number' ? raw.collarY : 1.32;
    const baseR = typeof raw.collarR === 'number' ? raw.collarR : 0.56;

    const pitch = raw.headRot?.pitch ?? -0.04;
    const yaw = raw.headRot?.yaw ?? 0;
    const roll = raw.headRot?.roll ?? 0;
    const bx = raw.bend?.x ?? 0;
    const bz = raw.bend?.z ?? 0;
    const squash = raw.bend?.squash ?? 0;
    const bellySwell = raw.bend?.bellySwell ?? 0;

    // Gentle downward slide when head pitches forward so collar stays snugly in the neck crease
    const y0 = collarY - 0.16 * clampNum(pitch + 0.06, 0, 0.45);
    const headW = smoothstepNum(1.14, 1.44, y0);
    const sSpine = smoothstepNum(0.14, 1.75, y0);
    const wTorso = Math.pow(Math.max(0, sSpine), 1.45);
    const w = mixNum(wTorso, W_HEAD_3D, headW);
    const sw = smoothstepNum(0.18, BODY_H_3D, y0);
    const headSinkY = HEAD_CY_3D * (1 - squash * S_HEAD_3D);

    // Exact partial head rotation matching furShader3d.ts (Euler YXZ around HEAD_CY)
    const ax = pitch * headW;
    const ay = yaw * headW;
    const az = roll * headW;
    this.tmpEuler.set(ax, ay, az, 'YXZ');
    this.tmpVec.set(0, y0 - HEAD_CY_3D, 0).applyEuler(this.tmpEuler);

    const py = this.tmpVec.y + HEAD_CY_3D;
    const torsoY = py * (1 - squash * sw);
    const headRigidY = py - HEAD_CY_3D + headSinkY;
    const finalY = mixNum(torsoY, headRigidY, headW);

    this.neckGroup.position.set(this.tmpVec.x + bx * w, finalY, this.tmpVec.z + bz * w);

    // Blend spine shear tilt with partial head rotation
    const wPlus = Math.pow(Math.max(0, smoothstepNum(0.14, 1.75, y0 + 0.01)), 1.45);
    const wMinus = Math.pow(Math.max(0, smoothstepNum(0.14, 1.75, y0 - 0.01)), 1.45);
    const dw = (wPlus - wMinus) / 0.02;
    const tx = clampNum(Math.atan(bz * dw) * 0.45, -0.16, 0.16);
    const tz = clampNum(-Math.atan(bx * dw) * 0.45, -0.16, 0.16);
    const shearMix = 1 - headW * 0.5;
    this.neckGroup.rotation.set(ax + tx * shearMix, ay, az + tz * shearMix, 'YXZ');

    // Scale radially to match live skin contour radius & bellySwell at y0, plus user neck X/Y/scale transform!
    const liveR = typeof raw.radiusAtY === 'function' ? raw.radiusAtY(y0) : baseR;
    const swell = 1 + bellySwell * smoothstepNum(1.30, 0.65, y0) * smoothstepNum(0.0, 0.25, y0);
    const s = (liveR / Math.max(0.05, baseR)) * swell;
    const nt = getSlotTransform(this.currentLoadout, 'neck');
    this.neckGroup.position.x += nt.x * 0.30;
    this.neckGroup.position.y += nt.y * 0.28;
    this.neckGroup.scale.set(s * nt.scale, nt.scale, s * nt.scale);
    this.neckGroup.updateMatrixWorld(true);
  }

  private syncHeadsetTransform(): void {
    if (this.usingCustomAdapter) return;
    const raw = this.engine as unknown as Engine3DInternals;
    const hsGroup = raw.headsetGroup;
    if (!hsGroup || !hsGroup.visible) return;
    const t = getSlotTransform(this.currentLoadout, 'headset');
    if (isDefaultTransform(t)) return;
    hsGroup.position.x += t.x * 0.36;
    hsGroup.position.y += t.y * 0.36;
    hsGroup.scale.multiplyScalar(t.scale);
    hsGroup.updateMatrixWorld(true);
  }

  public apply(loadout: AccessoryLoadout): void {
    const mountChanged = this.syncCustomAdapterMount(true);
    const cm = this.getCollarMetrics();
    const faceZ = this.getSurfaceZ(0, 0.08);
    const nextSig = `${compactLoadoutSignature(loadout)}|${cm.y.toFixed(4)}:${cm.r.toFixed(4)}:${faceZ.toFixed(4)}`;
    if (nextSig === this.lastAppliedSig && !mountChanged) {
      return;
    }
    this.lastAppliedSig = nextSig;
    this.currentLoadout = cloneWardrobeData(loadout);
    this.rebuild();
  }

  public refreshFit(): void {
    this.lastAppliedSig = '';
    this.syncCustomAdapterMount(true);
    this.rebuild();
  }

  private applyGroupPivotTransform(
    group: THREE.Group,
    anchorX: number,
    anchorY: number,
    anchorZ: number,
    t: AccessoryTransform,
    dxScale: number,
    dyScale: number,
  ): void {
    const s = t.scale;
    group.position.set(
      anchorX * (1 - s) + t.x * dxScale,
      anchorY * (1 - s) + t.y * dyScale,
      anchorZ * (1 - s),
    );
    group.scale.setScalar(s);
  }

  private buildCustomSlotPlane(
    group: THREE.Group,
    acc: CustomSlotAccessory,
    anchorX: number,
    anchorY: number,
    anchorZ: number,
    baseHeight: number,
    renderOrder = 24,
  ): void {
    const img = new Image();
    img.onload = () => {
      if (this.currentLoadout.customSlotAccessories?.[acc.slot]?.dataUrl !== acc.dataUrl) return;
      disposeGroup(group);
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      const aspect = img.width > 0 && img.height > 0 ? img.width / img.height : 1;
      const h = baseHeight;
      const w = h * aspect;
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        side: THREE.DoubleSide,
        depthTest: true,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      mesh.position.set(anchorX, anchorY, anchorZ);
      mesh.renderOrder = renderOrder;
      group.add(mesh);
      (this.engine as unknown as Engine3DInternals).wakeRendering?.();
    };
    img.src = acc.dataUrl;
  }

  private buildCommunityAccessoryIntoGroup(
    group: THREE.Group,
    slot: AccessorySlot,
    spec: AccessoryPackageSpec,
    anchorX: number,
    anchorY: number,
    anchorZ: number,
    stickerBaseHeight: number,
    renderOrder = 25,
  ): void {
    if (spec.mode === 'procedural_3d') {
      const inner = buildProceduralAccessoryMeshGroup(spec);
      inner.position.set(anchorX, anchorY, anchorZ);
      group.add(inner);
      if (spec.anim && spec.anim !== 'none') {
        this.animatedNodes.push({ obj: inner, kind: spec.anim, baseY: anchorY });
      }
      return;
    }

    if (spec.mode === 'sticker_2d') {
      const src = spec.sticker?.dataUrl || spec.sticker?.url || '';
      if (!src) return;
      const seq = ++this.glbLoadSeq;
      const img = new Image();
      if (!/^data:/i.test(src)) img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (this.currentLoadout.communitySlotAccessories?.[slot]?.spec !== spec && seq !== this.glbLoadSeq) return;
        disposeGroup(group);
        const tex = new THREE.Texture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        const aspect = img.width > 0 && img.height > 0 ? img.width / img.height : 1;
        const scaleMult = typeof spec.sticker?.scale === 'number' && Number.isFinite(spec.sticker.scale)
          ? Math.max(0.3, Math.min(2.5, spec.sticker.scale))
          : 1;
        const h = stickerBaseHeight * scaleMult;
        const w = h * aspect;
        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          side: THREE.DoubleSide,
          depthTest: true,
        });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
        const ox = typeof spec.sticker?.offsetX === 'number' ? spec.sticker.offsetX : 0;
        const oy = typeof spec.sticker?.offsetY === 'number' ? spec.sticker.offsetY : 0;
        mesh.position.set(anchorX + ox, anchorY + oy, anchorZ);
        mesh.renderOrder = renderOrder;
        group.add(mesh);
        if (spec.anim && spec.anim !== 'none') {
          this.animatedNodes.push({ obj: mesh, kind: spec.anim, baseY: mesh.position.y });
        }
        (this.engine as unknown as Engine3DInternals).wakeRendering?.();
      };
      img.src = src;
      return;
    }

    if (spec.mode === 'glb_3d') {
      const src = spec.glb?.dataUrl || spec.glb?.url || '';
      if (!src) return;
      const seq = ++this.glbLoadSeq;
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      loader.load(
        src,
        (gltf) => {
          if (this.currentLoadout.communitySlotAccessories?.[slot]?.spec !== spec && seq !== this.glbLoadSeq) {
            disposeObject3D(gltf.scene);
            return;
          }
          disposeGroup(group);
          const model = gltf.scene;
          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const maxDim = Math.max(0.05, size.x, size.y, size.z);
          const targetSize = slot === 'headTop' ? 0.64 : slot === 'face' ? 0.66 : 0.48;
          const normScale = (targetSize / maxDim) * (spec.glb?.scale ?? 1.0);

          const pivot = new THREE.Group();
          model.position.set(-center.x, slot === 'headTop' ? -box.min.y : -center.y, -center.z);
          pivot.add(model);
          pivot.scale.setScalar(normScale);
          pivot.rotation.y = spec.glb?.facingYaw ?? 0;
          pivot.position.set(
            anchorX + (spec.glb?.offsetX ?? 0),
            anchorY + (spec.glb?.offsetY ?? 0),
            anchorZ + (spec.glb?.offsetZ ?? 0),
          );
          group.add(pivot);
          if (spec.anim && spec.anim !== 'none') {
            this.animatedNodes.push({ obj: pivot, kind: spec.anim, baseY: pivot.position.y });
          }
          (this.engine as unknown as Engine3DInternals).wakeRendering?.();
        },
        undefined,
        () => {
          // ignore network/parse errors gracefully
        },
      );
    }
  }

  private rebuild(): void {
    disposeGroup(this.headGroup);
    disposeGroup(this.faceGroup);
    disposeGroup(this.neckGroup);
    disposeGroup(this.customHeadsetGroup);
    disposeGroup(this.stickerGroup);
    this.headGroup.position.set(0, 0, 0);
    this.headGroup.scale.setScalar(1);
    this.faceGroup.position.set(0, 0, 0);
    this.faceGroup.scale.setScalar(1);
    this.customHeadsetGroup.position.set(0, 0, 0);
    this.customHeadsetGroup.scale.setScalar(1);
    this.animatedNodes = [];

    const lo = this.currentLoadout;
    const allowSlot = (slot: AccessoryTabSlot): boolean => {
      if (!this.usingCustomAdapter) return true;
      return Boolean(this.activeFit?.allowedSlots.includes(slot));
    };

    // 1) Gaming headset (either custom uploaded headset image OR native 3D headset)
    const customHeadset = lo.customSlotAccessories?.headset;
    if (!allowSlot('headset')) {
      this.engine.setHeadphones(false);
    } else if (customHeadset?.dataUrl) {
      this.engine.setHeadphones(false);
      const ht = getSlotTransform(lo, 'headset');
      this.applyGroupPivotTransform(this.customHeadsetGroup, 0, 0.24, 0.22, ht, 0.40, 0.38);
      this.buildCustomSlotPlane(this.customHeadsetGroup, customHeadset, 0, 0.24, 0.22, 0.62, 24);
    } else {
      this.engine.setHeadphones(Boolean(lo.headset));
    }

    // 2) HeadTop hat / clip (custom uploaded OR community Plaza accessory OR built-in 3D)
    if (allowSlot('headTop')) {
      const headT = getSlotTransform(lo, 'headTop');
      const customHead = lo.customSlotAccessories?.headTop;
      const communityHead = lo.communitySlotAccessories?.headTop;
      if (customHead?.dataUrl) {
        this.applyGroupPivotTransform(this.headGroup, 0, 0.48, 0.16, headT, 0.42, 0.42);
        this.buildCustomSlotPlane(this.headGroup, customHead, 0, 0.48, 0.16, 0.46, 25);
      } else if (communityHead?.spec) {
        const anchorY = communityHead.spec.mode === 'sticker_2d' ? 0.48 : 0.41;
        const anchorZ = communityHead.spec.mode === 'sticker_2d' ? 0.16 : 0;
        this.buildCommunityAccessoryIntoGroup(this.headGroup, 'headTop', communityHead.spec, 0, anchorY, anchorZ, 0.46, 25);
        this.applyGroupPivotTransform(this.headGroup, 0, anchorY, anchorZ, headT, 0.42, 0.42);
      } else if (lo.headTop) {
        const meta = getAccessoryMeta(lo.headTop);
        const col = lo.headTopColor || meta?.defaultColor || '#2d214a';
        const acc = lo.headTopAccent || meta?.defaultAccent || '#f5c842';
        this.buildHeadTop(lo.headTop, col, acc);
        this.applyGroupPivotTransform(this.headGroup, 0, 0.42, 0, headT, 0.42, 0.42);
      }
    }

    // 3) Facewear (custom uploaded OR community Plaza accessory OR built-in 3D)
    if (allowSlot('face')) {
      const faceT = getSlotTransform(lo, 'face');
      const customFace = lo.customSlotAccessories?.face;
      const communityFace = lo.communitySlotAccessories?.face;
      const zFront = this.getSurfaceZ(0, 0.08) + 0.065;
      if (customFace?.dataUrl) {
        this.applyGroupPivotTransform(this.faceGroup, 0, 0.08, zFront, faceT, 0.36, 0.34);
        this.buildCustomSlotPlane(this.faceGroup, customFace, 0, 0.08, zFront, 0.34, 25);
      } else if (communityFace?.spec) {
        this.buildCommunityAccessoryIntoGroup(this.faceGroup, 'face', communityFace.spec, 0, 0.08, zFront, 0.34, 25);
        this.applyGroupPivotTransform(this.faceGroup, 0, 0.08, zFront, faceT, 0.36, 0.34);
      } else if (lo.face) {
        this.buildFace(lo.face);
        this.applyGroupPivotTransform(this.faceGroup, 0, 0.08, zFront, faceT, 0.36, 0.34);
      }
    }

    // 4) Neckwear (custom uploaded OR community Plaza accessory OR built-in 3D, GPU-synced via syncNeckTransform)
    this.engine.setCollar('none');
    if (allowSlot('neck')) {
      const customNeck = lo.customSlotAccessories?.neck;
      const communityNeck = lo.communitySlotAccessories?.neck;
      if (customNeck?.dataUrl) {
        const { r: cr } = this.getCollarMetrics();
        this.buildCustomSlotPlane(this.neckGroup, customNeck, 0, -0.02, (cr + 0.06) * Z_SCALE_3D, 0.36, 24);
        this.syncNeckTransform();
      } else if (communityNeck?.spec) {
        const { r: cr } = this.getCollarMetrics();
        const neckZ = (cr + 0.045) * Z_SCALE_3D;
        this.buildCommunityAccessoryIntoGroup(this.neckGroup, 'neck', communityNeck.spec, 0, -0.015, neckZ, 0.36, 24);
        this.syncNeckTransform();
      } else if (lo.neck) {
        const meta = getAccessoryMeta(lo.neck);
        const col = lo.neckColor || meta?.defaultColor || '#d93b48';
        const acc = lo.neckAccent || meta?.defaultAccent || '#f5c842';
        this.buildNeck(lo.neck, col, acc);
        this.syncNeckTransform();
      }
    }

    // 5) Legacy Custom PNG sticker (backward-compatible, cat-only)
    if (!this.usingCustomAdapter && lo.customSticker?.dataUrl) {
      this.buildCustomSticker(lo.customSticker);
    }

    // Ensure freshly mounted/rebuilt groups have valid world matrices on this exact frame (no 1-frame origin flash!)
    this.headGroup.updateMatrixWorld(true);
    this.faceGroup.updateMatrixWorld(true);
  }

  private buildHeadTop(id: string, color: string, accent: string): void {
    const { group, animKind, baseY } = buildHeadTopMeshGroup(id, color, accent);
    if (animKind && typeof baseY === 'number') {
      this.animatedNodes.push({ obj: group, kind: animKind, baseY });
    }
    this.headGroup.add(group);
  }

  private buildFace(id: string): void {
    const g = buildFaceMeshGroup(id, (x, y) => this.getSurfaceZ(x, y));
    this.faceGroup.add(g);
  }

  private buildNeck(id: string, color: string, accent: string): void {
    const { r: cr } = this.getCollarMetrics();
    const g = buildNeckMeshGroup(id, color, accent, cr);
    this.neckGroup.add(g);
  }

  private buildCustomSticker(st: CustomStickerConfig): void {
    const img = new Image();
    img.onload = () => {
      if (this.currentLoadout.customSticker?.dataUrl !== st.dataUrl) return;
      disposeGroup(this.stickerGroup);
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      const aspect = img.width > 0 && img.height > 0 ? img.width / img.height : 1;
      const h = st.scale;
      const w = h * aspect;
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        side: THREE.DoubleSide,
        depthTest: true,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      const zBase = st.y > 0.36 ? 0.16 : this.getSurfaceZ(st.x, st.y) + 0.075;
      mesh.position.set(st.x, st.y, zBase);
      mesh.rotation.z = (st.rotationDeg * Math.PI) / 180;
      mesh.renderOrder = 25;
      this.stickerGroup.add(mesh);
      (this.engine as unknown as Engine3DInternals).wakeRendering?.();
    };
    img.src = st.dataUrl;
  }

  /**
   * Advances animated headwear (halo / sprout) synchronously during scene.onBeforeRender.
   * Zero background requestAnimationFrame loop — preserves KuroCat's 0-FPS idle sleep!
   */
  private stepAnim(): void {
    if (this.animatedNodes.length === 0) {
      this.lastTs = 0;
      return;
    }
    const ts = performance.now();
    const dt = this.lastTs ? Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000)) : 0.016;
    this.lastTs = ts;
    // Phase-accumulated animation (strictly no elapsed * dynamicFreq!)
    this.phase = (this.phase + dt * 2.6) % (Math.PI * 2);

    for (const item of this.animatedNodes) {
      if (item.kind === 'halo' || item.kind === 'float') {
        item.obj.position.y = item.baseY + Math.sin(this.phase) * 0.028;
      } else if (item.kind === 'sprout' || item.kind === 'sway') {
        item.obj.rotation.z = Math.sin(this.phase * 1.2) * 0.095;
      } else if (item.kind === 'spin') {
        item.obj.rotation.y = (item.obj.rotation.y + dt * 1.1) % (Math.PI * 2);
      }
    }
  }

  public dispose(): void {
    if (this.hookedScene && this.prevSceneBeforeRender) {
      this.hookedScene.onBeforeRender = this.prevSceneBeforeRender;
      this.hookedScene = null;
      this.prevSceneBeforeRender = null;
    }
    this.animatedNodes = [];
    this.lastAppliedSig = '';
    disposeGroup(this.headGroup);
    disposeGroup(this.faceGroup);
    disposeGroup(this.neckGroup);
    disposeGroup(this.customHeadsetGroup);
    disposeGroup(this.stickerGroup);
    this.headGroup.removeFromParent();
    this.faceGroup.removeFromParent();
    this.neckGroup.removeFromParent();
    this.customHeadsetGroup.removeFromParent();
    this.stickerGroup.removeFromParent();
  }
}
