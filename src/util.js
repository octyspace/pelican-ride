import * as THREE from 'three';

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);

export function v3(x, y, z) {
  return new THREE.Vector3(x, y, z);
}

export function hdrColor(r, g, b) {
  return new THREE.Color().setRGB(r, g, b);
}

/** Linear interpolation between two Vector3s. */
export function lerpV3(a, b, t) {
  return new THREE.Vector3().copy(a).lerp(b, t);
}

/** A cylinder between two points (axis-aligned to the segment). */
export function tubeBetween(a, b, radius, material, radialSegments = 12, radiusB = radius) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geom = new THREE.CylinderGeometry(radiusB, radius, len, radialSegments, 1, false);
  const mesh = new THREE.Mesh(geom, material);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(Y_AXIS, dir.normalize());
  return mesh;
}

/** Smooth tube through points (Catmull-Rom). */
export function curveTube(points, radius, material, tubularSegments = 32, radialSegments = 10, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'catmullrom', 0.5);
  const geom = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, closed);
  return new THREE.Mesh(geom, material);
}

export function curveFromPoints(points, closed = false, tension = 0.5) {
  return new THREE.CatmullRomCurve3(points, closed, 'catmullrom', tension);
}

/**
 * Tube whose radius follows radiusFn(t), t in [0, 1].
 * Built manually so the silhouette can taper (bits, necks, limbs).
 */
export function taperedTube(points, radiusFn, material, tubularSegments = 36, radialSegments = 14, closed = false) {
  const curve = typeof points.getPointAt === 'function' ? points : new THREE.CatmullRomCurve3(points, closed, 'catmullrom', 0.5);
  const frames = curve.computeFrenetFrames(tubularSegments, closed);
  const positions = [];
  const uvs = [];
  const indices = [];
  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);
    N.copy(frames.normals[i]);
    B.copy(frames.binormals[i]);
    const r = radiusFn(t);
    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      vertex.copy(P)
        .addScaledVector(N, r * cos)
        .addScaledVector(B, r * sin);
      positions.push(vertex.x, vertex.y, vertex.z);
      uvs.push(t, j / radialSegments);
    }
  }

  const row = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + j + 1;
      const d = i * row + j + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return new THREE.Mesh(geom, material);
}

/** Ellipsoid mesh built from a high-segment sphere. */
export function ellipsoid(rx, ry, rz, material, widthSeg = 32, heightSeg = 20) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, widthSeg, heightSeg), material);
  mesh.scale.set(rx, ry, rz);
  return mesh;
}

const FEATHER_PROFILE = [
  [0.0, 0.4],
  [0.12, 0.78],
  [0.3, 0.97],
  [0.55, 1.0],
  [0.8, 0.98],
  [0.93, 0.82],
  [1.0, 0.34],
];

function featherWidth(s) {
  let i = 0;
  while (i < FEATHER_PROFILE.length - 2 && s > FEATHER_PROFILE[i + 1][0]) i++;
  const [s0, w0] = FEATHER_PROFILE[i];
  const [s1, w1] = FEATHER_PROFILE[i + 1];
  const t = Math.max(0, Math.min(1, (s - s0) / (s1 - s0)));
  const e = t * t * (3 - 2 * t);
  return w0 + (w1 - w0) * e;
}

function makeVaneGeometry(length, halfW, thickness, s0, s1, widen = 1) {
  const shape = new THREE.Shape();
  const N = 14;
  for (let i = 0; i <= N; i++) {
    const s = s0 + (s1 - s0) * (i / N);
    const x = -length * s;
    const y = halfW * featherWidth(s) * widen;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  if (s1 >= 0.999) {
    const wt = halfW * featherWidth(1.0) * widen;
    shape.quadraticCurveTo(-length * 1.05, wt * 0.78, -length * 1.06, 0);
    shape.quadraticCurveTo(-length * 1.05, -wt * 0.78, -length, -wt);
  }
  for (let i = s1 >= 0.999 ? N - 1 : N; i >= 0; i--) {
    const s = s0 + (s1 - s0) * (i / N);
    const x = -length * s;
    const y = -halfW * featherWidth(s) * widen;
    shape.lineTo(x, y);
  }
  shape.closePath();
  const bevel = Math.min(thickness * 0.34, 0.011);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    steps: 1,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 1,
  });
  geom.translate(0, 0, -thickness * 0.5);
  return geom;
}

/**
 * Tapered feather extending along local -X from the pivot origin.
 * plane 'xy' puts the broad face toward ±Z (wings, crest, tail);
 * plane 'xz' lays it flat for horizontal fans.
 */
export function createFeather({
  length = 0.6,
  width = 0.17,
  thickness = 0.03,
  mainMaterial,
  tipMaterial = null,
  tipFraction = 0.34,
  quillMaterial = null,
  quill = true,
  plane = 'xy',
}) {
  const group = new THREE.Group();
  const halfW = width * 0.5;
  const split = 1 - tipFraction;

  const addVane = (geom, material) => {
    if (plane === 'xz') geom.rotateX(Math.PI / 2);
    group.add(new THREE.Mesh(geom, material));
  };

  if (tipMaterial) {
    addVane(makeVaneGeometry(length, halfW, thickness, 0, split, 1.0), mainMaterial);
    addVane(makeVaneGeometry(length, halfW, thickness * 1.16, Math.max(0, split - 0.005), 1, 1.035), tipMaterial);
  } else {
    addVane(makeVaneGeometry(length, halfW, thickness, 0, 1, 1.0), mainMaterial);
  }

  if (quill && quillMaterial) {
    const qw = Math.max(0.014, width * 0.07);
    const qGeom =
      plane === 'xy'
        ? new THREE.BoxGeometry(length * 0.8, qw, thickness * 1.45)
        : new THREE.BoxGeometry(length * 0.8, thickness * 1.45, qw);
    const quillMesh = new THREE.Mesh(qGeom, quillMaterial);
    quillMesh.position.set(-length * 0.44, 0, 0);
    group.add(quillMesh);
  }

  return group;
}

/** Orient a torus ring so its axis (local Z) points along dir, keeping a ring around a tube. */
export function ringAround(center, dir, radius, tube, material, radialSegments = 10, tubularSegments = 36) {
  const geom = new THREE.TorusGeometry(radius, tube, radialSegments, tubularSegments);
  const mesh = new THREE.Mesh(geom, material);
  mesh.position.copy(center);
  mesh.quaternion.setFromUnitVectors(Z_AXIS, dir.clone().normalize());
  return mesh;
}

/** Build a CanvasTexture from a 2D draw callback. */
export function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function setShadows(object, cast = true, receive = false, skipMaterial = null) {
  object.traverse((child) => {
    if (!child.isMesh) return;
    if (skipMaterial && child.material === skipMaterial) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    if (mats.some((m) => m && m.transparent && m.blending === THREE.AdditiveBlending)) return;
    if (mats.every((m) => !m || (!m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial))) return;
    child.castShadow = cast;
    child.receiveShadow = receive;
  });
  return object;
}

/** 2-bone IK in the XY plane. Returns knee position. */
export function solveKnee(hip, target, l1, l2, bendForward = true) {
  const dx = target.x - hip.x;
  const dy = target.y - hip.y;
  let d = Math.hypot(dx, dy);
  const maxD = l1 + l2 - 0.004;
  const minD = Math.abs(l1 - l2) + 0.004;
  d = Math.min(maxD, Math.max(minD, d));
  const base = Math.atan2(dy, dx);
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const A = Math.acos(cosA);
  const angle = bendForward ? base + A : base - A;
  return {
    knee: new THREE.Vector3(hip.x + Math.cos(angle) * l1, hip.y + Math.sin(angle) * l1, hip.z),
    end: new THREE.Vector3(hip.x + Math.cos(base) * d, hip.y + Math.sin(base) * d, hip.z),
  };
}
