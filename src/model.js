import * as THREE from 'three';
import {
  v3,
  hdrColor,
  lerpV3,
  tubeBetween,
  curveTube,
  taperedTube,
  ellipsoid,
  createFeather,
  ringAround,
  canvasTexture,
  setShadows,
  solveKnee,
} from './util.js';

const WHEEL_R = 0.62;
const BB = v3(-0.12, 0.68, 0);
const CRANK_L = 0.19;
const REAR_AXLE = v3(-1.04, 0.62, 0);
const FRONT_AXLE = v3(1.06, 0.62, 0);
const HIP = { x: -0.18, y: 1.95, z: 0.195 };
const LEG_L1 = 0.74;
const LEG_L2 = 0.78;

export function createRider() {
  const rig = new THREE.Group();
  rig.name = 'rider';

  /* ───────────────────────── materials ───────────────────────── */
  const glowRegistry = [];

  function hdrMat(r, g, b, opts = {}, boostGain = 0) {
    const mat = new THREE.MeshBasicMaterial({ color: hdrColor(r, g, b), ...opts });
    if (boostGain) glowRegistry.push({ mat, base: [r, g, b], gain: boostGain });
    return mat;
  }

  const G = {
    mint: hdrMat(0.08, 1.5, 1.25, {}, 0.45),
    mintSoft: hdrMat(0.06, 0.95, 0.8, {
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }, 0.35),
    amber: hdrMat(2.7, 0.95, 0.16, {}, 0.5),
    amberSoft: hdrMat(1.8, 0.62, 0.1, {
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }, 0.45),
    warmWhite: hdrMat(1.6, 1.5, 1.3, {}, 0.3),
    quill: hdrMat(0.04, 0.5, 0.44, {
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }, 0.3),
    glass: hdrMat(0.1, 1.0, 0.88, {
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }, 0.5),
  };

  const M = {
    pearl: new THREE.MeshPhysicalMaterial({
      color: 0xe9e4d7,
      roughness: 0.46,
      metalness: 0.05,
      clearcoat: 0.5,
      clearcoatRoughness: 0.4,
      sheen: 0.45,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color(0xb6e2ff),
      envMapIntensity: 0.5,
    }),
    pearlWarm: new THREE.MeshPhysicalMaterial({
      color: 0xf5e8d2,
      roughness: 0.46,
      metalness: 0.03,
      clearcoat: 0.4,
      clearcoatRoughness: 0.42,
      sheen: 0.4,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0xffd7a8),
      envMapIntensity: 0.48,
    }),
    featherDark: new THREE.MeshPhysicalMaterial({
      color: 0x1b2735,
      roughness: 0.34,
      metalness: 0.48,
      clearcoat: 0.45,
      clearcoatRoughness: 0.3,
      sheen: 0.7,
      sheenRoughness: 0.4,
      sheenColor: new THREE.Color(0x2ad9c2),
      envMapIntensity: 0.8,
    }),
    beak: new THREE.MeshPhysicalMaterial({
      color: 0xff7a1c,
      roughness: 0.28,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.14,
      emissive: 0xff4200,
      emissiveIntensity: 0.22,
      sheen: 0.8,
      sheenColor: new THREE.Color(0xffd08a),
      envMapIntensity: 0.7,
    }),
    beakRidge: new THREE.MeshPhysicalMaterial({
      color: 0xff9a3c,
      roughness: 0.26,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
      emissive: 0xff5a00,
      emissiveIntensity: 0.25,
      envMapIntensity: 0.68,
    }),
    beakDark: new THREE.MeshPhysicalMaterial({
      color: 0xb8420c,
      roughness: 0.34,
      metalness: 0.15,
      clearcoat: 0.8,
      clearcoatRoughness: 0.2,
      emissive: 0xff3c00,
      emissiveIntensity: 0.12,
    }),
    pouch: new THREE.MeshPhysicalMaterial({
      color: 0xffc98a,
      roughness: 0.44,
      metalness: 0.0,
      clearcoat: 0.45,
      clearcoatRoughness: 0.32,
      sheen: 1.0,
      sheenRoughness: 0.42,
      sheenColor: new THREE.Color(0xffe9c4),
      emissive: 0xff6a12,
      emissiveIntensity: 0.16,
      transparent: true,
      opacity: 0.93,
      side: THREE.DoubleSide,
      envMapIntensity: 0.6,
    }),
    carbon: new THREE.MeshPhysicalMaterial({
      color: 0x1a232e,
      roughness: 0.3,
      metalness: 0.82,
      clearcoat: 0.6,
      clearcoatRoughness: 0.22,
      envMapIntensity: 0.82,
    }),
    carbonMatte: new THREE.MeshStandardMaterial({
      color: 0x151c25,
      roughness: 0.6,
      metalness: 0.35,
    }),
    steel: new THREE.MeshStandardMaterial({
      color: 0xd7dee6,
      roughness: 0.2,
      metalness: 1.0,
      envMapIntensity: 0.95,
    }),
    steelDark: new THREE.MeshStandardMaterial({
      color: 0x6f7b89,
      roughness: 0.3,
      metalness: 0.95,
      envMapIntensity: 0.85,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: 0x07090d,
      roughness: 0.86,
      metalness: 0.0,
    }),
    tread: new THREE.MeshStandardMaterial({
      color: 0x1d232d,
      roughness: 0.9,
      metalness: 0.0,
    }),
    dark: new THREE.MeshStandardMaterial({
      color: 0x1c0a05,
      roughness: 0.8,
      metalness: 0.1,
    }),
    eyeWhite: new THREE.MeshPhysicalMaterial({
      color: 0xfbf8ef,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
    iris: new THREE.MeshStandardMaterial({
      color: 0xffa72e,
      roughness: 0.22,
      metalness: 0.25,
      emissive: 0xff7a00,
      emissiveIntensity: 0.55,
    }),
    pupil: new THREE.MeshBasicMaterial({ color: 0x030406 }),
    glint: new THREE.MeshBasicMaterial({ color: hdrColor(1.5, 1.45, 1.35) }),
  };

  /* ───────────────────────── wheels ───────────────────────── */
  function makeWheel(isFront) {
    const wheel = new THREE.Group();

    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.545, 0.075, 18, 72), M.rubber);
    wheel.add(tire);

    const treadGeo = new THREE.BoxGeometry(0.082, 0.03, 0.152);
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      const block = new THREE.Mesh(treadGeo, M.tread);
      block.position.set(Math.cos(a) * 0.607, Math.sin(a) * 0.607, 0);
      block.rotation.z = a + Math.PI / 2;
      wheel.add(block);
    }

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.492, 0.032, 12, 72), M.steelDark);
    wheel.add(rim);

    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.452, 0.021, 8, 80), G.mint);
    wheel.add(glowRing);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.642, 0.006, 6, 96), G.mintSoft);
    wheel.add(halo);

    // blades + spokes
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.26;
      const spoke = tubeBetween(
        v3(Math.cos(a) * 0.065, Math.sin(a) * 0.065, 0),
        v3(Math.cos(a) * 0.465, Math.sin(a) * 0.465, 0),
        0.012,
        M.steelDark,
        8
      );
      wheel.add(spoke);
    }
    for (const a of [0.35, 0.35 + Math.PI]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.035), M.carbon);
      blade.position.set(Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0);
      blade.rotation.z = a;
      wheel.add(blade);
    }

    // spinning marker lights on the rim
    for (const [a, mat, w] of [[1.05, G.amber, 0.07], [1.05 + Math.PI, G.mint, 0.055]]) {
      const marker = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.175), mat);
      marker.position.set(Math.cos(a) * 0.585, Math.sin(a) * 0.585, 0);
      marker.rotation.z = a + Math.PI / 2;
      wheel.add(marker);
    }

    // hub
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.205, 24), M.carbon);
    hub.rotation.x = Math.PI / 2;
    wheel.add(hub);

    for (const z of [-0.106, 0.106]) {
      const capRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 28), G.mint);
      capRing.position.z = z;
      wheel.add(capRing);
    }

    // brake rotor
    const rotor = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.023, 8, 44), M.steelDark);
    rotor.position.z = isFront ? -0.065 : 0.065;
    wheel.add(rotor);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.022, 0.016), M.steelDark);
      arm.position.set(Math.cos(a) * 0.085, Math.sin(a) * 0.085, rotor.position.z);
      arm.rotation.z = a;
      wheel.add(arm);
    }

    if (!isFront) {
      const cog = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.108, 0.024, 28), M.steelDark);
      cog.rotation.x = Math.PI / 2;
      cog.position.z = 0.132;
      wheel.add(cog);
      const cogRing = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.011, 6, 32), G.amber);
      cogRing.position.z = 0.148;
      wheel.add(cogRing);
    }

    return wheel;
  }

  const rearWheel = makeWheel(false);
  rearWheel.position.copy(REAR_AXLE);
  rig.add(rearWheel);

  const frontWheel = makeWheel(true);
  frontWheel.position.copy(FRONT_AXLE);
  rig.add(frontWheel);

  /* ───────────────────────── bicycle frame ───────────────────────── */
  const seatTop = v3(-0.56, 1.66, 0);
  const headTop = v3(0.80, 1.56, 0);
  const headBottom = v3(0.91, 1.24, 0);
  const topRear = v3(-0.47, 1.57, 0);
  const topFront = v3(0.80, 1.51, 0);
  const downFront = v3(0.87, 1.31, 0);

  const add = (mesh) => {
    rig.add(mesh);
    return mesh;
  };

  add(tubeBetween(BB, seatTop, 0.058, M.carbon, 16));
  add(tubeBetween(topRear, topFront, 0.056, M.carbon, 16));
  add(tubeBetween(BB, downFront, 0.074, M.carbon, 18));
  add(tubeBetween(headTop, headBottom, 0.08, M.carbon, 18));

  // head tube collars
  const headDir = new THREE.Vector3().subVectors(headBottom, headTop);
  add(ringAround(headTop.clone().addScaledVector(headDir, 0.08), headDir, 0.081, 0.018, M.steel, 10, 36));
  add(ringAround(headTop.clone().addScaledVector(headDir, 0.2), headDir, 0.087, 0.012, G.amber, 8, 36));
  add(ringAround(headTop.clone().addScaledVector(headDir, 0.88), headDir, 0.084, 0.018, M.steel, 10, 36));

  // chain stays / seat stays
  for (const s of [-1, 1]) {
    add(tubeBetween(v3(BB.x, BB.y, 0.085 * s), v3(REAR_AXLE.x, REAR_AXLE.y, 0.105 * s), 0.04, M.carbon, 12));
    add(tubeBetween(v3(-0.50, 1.50, 0.048 * s), v3(REAR_AXLE.x, REAR_AXLE.y, 0.105 * s), 0.031, M.carbon, 12));
    const dropout = ellipsoid(0.07, 0.085, 0.022, M.steelDark, 16, 10);
    dropout.position.set(REAR_AXLE.x, REAR_AXLE.y, 0.115 * s);
    add(dropout);
  }

  // front fork
  for (const s of [-1, 1]) {
    const fork = taperedTube(
      [v3(0.90, 1.24, 0.072 * s), v3(0.965, 1.06, 0.085 * s), v3(1.03, 0.84, 0.095 * s), v3(1.06, 0.62, 0.10 * s)],
      (t) => 0.052 - 0.016 * t,
      M.carbon,
      26,
      12
    );
    add(fork);
    const tip = ellipsoid(0.06, 0.072, 0.02, M.steelDark, 16, 10);
    tip.position.set(1.06, 0.62, 0.108 * s);
    add(tip);
    // thin aero light strip on each fork blade
    const strip = curveTube(
      [v3(0.925, 1.2, 0.118 * s), v3(0.975, 1.04, 0.126 * s), v3(1.02, 0.86, 0.126 * s)],
      0.008,
      G.mint,
      14,
      6
    );
    add(strip);
  }
  const crown = tubeBetween(v3(0.90, 1.24, -0.085), v3(0.90, 1.24, 0.085), 0.054, M.carbon, 14);
  add(crown);

  // glowing line along top tube
  add(curveTube([v3(-0.4, 1.63, 0), v3(0.18, 1.607, 0), v3(0.72, 1.572, 0)], 0.012, G.mint, 20, 8));
  // amber line along rear of top tube
  add(curveTube([v3(-0.43, 1.632, 0.02), v3(-0.32, 1.626, 0.02)], 0.009, G.amber, 6, 6));

  // down tube fusion cell
  {
    const p0 = lerpV3(BB, downFront, 0.2);
    const p1 = lerpV3(BB, downFront, 0.74);
    const dir = new THREE.Vector3().subVectors(p1, p0).normalize();
    const len = p0.distanceTo(p1) + 0.12;
    const cell = tubeBetween(p0, p1, 0.096, M.carbonMatte, 20);
    cell.scale.setScalar(1);
    add(cell);
    // extend caps
    add(tubeBetween(p0.clone().addScaledVector(dir, -0.045), p0.clone().addScaledVector(dir, 0.025), 0.11, M.steelDark, 20));
    add(tubeBetween(p1.clone().addScaledVector(dir, -0.025), p1.clone().addScaledVector(dir, 0.045), 0.11, M.steelDark, 20));
    for (const t of [0.3, 0.5, 0.7]) {
      const c = p0.clone().lerp(p1, t);
      add(ringAround(c, dir, 0.106, 0.012, G.mint, 8, 32));
    }
    const core = ellipsoid(0.04, 0.04, 0.04, G.warmWhite, 12, 8);
    core.position.copy(p0.clone().lerp(p1, 0.5)).add(v3(0, 0.1, 0));
    add(core);
  }

  // race plate 07
  {
    const tex = canvasTexture(512, 384, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#ff6a1f';
      ctx.beginPath();
      const r = 42;
      ctx.moveTo(r, 8);
      ctx.arcTo(w - 8, 8, w - 8, h - 8, r);
      ctx.arcTo(w - 8, h - 8, 8, h - 8, r);
      ctx.arcTo(8, h - 8, 8, 8, r);
      ctx.arcTo(8, 8, w - 8, 8, r);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(8,12,16,0.85)';
      ctx.lineWidth = 10;
      ctx.strokeRect(26, 26, w - 52, h - 52);
      ctx.fillStyle = '#090d12';
      ctx.font = '800 250px "Bahnschrift", "DIN Alternate", "Arial Narrow", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('07', w / 2, h / 2 - 10);
      ctx.font = '700 38px "Bahnschrift", "Arial Narrow", sans-serif';
      ctx.fillText('NEO-AVES', w / 2, h - 56);
      ctx.fillStyle = '#f4efe2';
      ctx.font = '700 28px "Bahnschrift", "Arial Narrow", sans-serif';
      ctx.fillText('PELICAN//RIDER', w / 2, 60);
    });
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.33, 0.25),
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.45,
        metalness: 0.25,
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: 0.22,
        side: THREE.DoubleSide,
      })
    );
    plate.position.set(-0.395, 1.13, 0.062);
    plate.rotation.z = -0.42;
    plate.rotation.y = 0.06;
    add(plate);
  }

  // seat post & saddle
  add(tubeBetween(seatTop, v3(-0.61, 1.86, 0), 0.034, M.steelDark, 14));
  add(ringAround(v3(-0.565, 1.69, 0), v3(-0.05, 0.2, 0), 0.056, 0.015, M.steel, 8, 28));

  const saddle = ellipsoid(0.27, 0.05, 0.135, M.carbonMatte, 28, 14);
  saddle.position.set(-0.64, 1.895, 0);
  saddle.rotation.z = 0.03;
  add(saddle);
  const saddleNose = ellipsoid(0.21, 0.038, 0.068, M.carbonMatte, 24, 12);
  saddleNose.position.set(-0.4, 1.887, 0);
  saddleNose.rotation.z = -0.05;
  add(saddleNose);
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.028, 0.155), G.amber);
  tailLight.position.set(-0.885, 1.868, 0);
  add(tailLight);

  // stem, bars, grips
  add(tubeBetween(headTop, v3(0.77, 1.78, 0), 0.04, M.carbon, 14));
  add(ringAround(v3(0.772, 1.77, 0), v3(-0.03, 0.22, 0), 0.043, 0.014, G.amber, 8, 26));
  add(tubeBetween(v3(0.77, 1.78, 0), v3(0.99, 1.85, 0), 0.043, M.carbon, 14));
  add(
    curveTube(
      [v3(0.99, 1.85, -0.36), v3(1.01, 1.85, -0.22), v3(1.01, 1.85, 0), v3(1.01, 1.85, 0.22), v3(0.99, 1.85, 0.36)],
      0.03,
      M.carbon,
      26,
      10
    )
  );
  const gripAnchors = [];
  for (const s of [-1, 1]) {
    add(
      curveTube(
        [v3(0.99, 1.85, 0.3 * s), v3(1.065, 1.86, 0.385 * s), v3(1.13, 1.925, 0.405 * s), v3(1.165, 2.0, 0.4 * s)],
        0.028,
        M.carbon,
        24,
        10
      )
    );
    const g0 = v3(1.105, 1.9, 0.402 * s);
    const g1 = v3(1.168, 2.0, 0.398 * s);
    add(tubeBetween(g0, g1, 0.043, M.carbonMatte, 16));
    add(tubeBetween(g1.clone().add(v3(-0.012, 0.014, 0)), g1.clone().add(v3(0.02, -0.024, 0)), 0.04, G.amber, 14));
    gripAnchors.push(g0.clone().lerp(g1, 0.42));

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.022, 0.02), M.steel);
    lever.position.set(1.13, 1.905, 0.335 * s);
    lever.rotation.z = -0.45;
    lever.rotation.y = 0.15 * s;
    add(lever);
  }

  // headlight housing
  {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.052, 0.16, 20), M.carbon);
    housing.rotation.z = Math.PI / 2;
    housing.position.set(1.09, 1.795, 0);
    add(housing);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.047, 24), G.warmWhite);
    lens.rotation.y = Math.PI / 2;
    lens.position.set(1.172, 1.795, 0);
    add(lens);
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 8, 26), M.steel);
    bezel.rotation.y = Math.PI / 2;
    bezel.position.set(1.174, 1.795, 0);
    add(bezel);
  }

  /* ───────────────────────── chain, crank, pedals ───────────────────────── */
  // chain runs
  add(tubeBetween(v3(-0.12, 0.68 + 0.2, 0.125), v3(-1.04, 0.62 + 0.105, 0.125), 0.015, M.steelDark, 8));
  add(tubeBetween(v3(-0.12, 0.68 - 0.2, 0.125), v3(-1.04, 0.62 - 0.105, 0.125), 0.015, M.steelDark, 8));

  const crankGroup = new THREE.Group();
  crankGroup.position.copy(BB);
  rig.add(crankGroup);

  {
    const chainring = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.024, 10, 56), M.steel);
    chainring.position.z = 0.125;
    crankGroup.add(chainring);
    const chainGlow = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.012, 8, 56), G.mint);
    chainGlow.position.z = 0.13;
    crankGroup.add(chainGlow);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spider = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.036, 0.022), M.carbon);
      spider.position.set(Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0.125);
      spider.rotation.z = a;
      crankGroup.add(spider);
    }
    // right arm (+X), left arm (-X)
    const armR = tubeBetween(v3(0, 0, 0.152), v3(CRANK_L, 0, 0.152), 0.028, M.carbon, 12);
    const armL = tubeBetween(v3(0, 0, -0.152), v3(-CRANK_L, 0, -0.152), 0.028, M.carbon, 12);
    crankGroup.add(armR, armL);
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 18), M.steelDark);
      cap.rotation.x = Math.PI / 2;
      cap.position.z = 0.158 * s;
      crankGroup.add(cap);
    }
    // amber tip markers on crank arms
    const markR = ellipsoid(0.035, 0.035, 0.018, G.amber, 12, 8);
    markR.position.set(CRANK_L, 0, 0.168);
    const markL = ellipsoid(0.035, 0.035, 0.018, G.mint, 12, 8);
    markL.position.set(-CRANK_L, 0, -0.168);
    crankGroup.add(markR, markL);
  }

  const pedals = [-1, 1].map((s) => {
    const group = new THREE.Group();
    const platform = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.028, 0.125), M.carbonMatte);
    group.add(platform);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.018), s > 0 ? G.amber : G.mint);
    edge.position.set(0.0, 0.004, 0.06 * s);
    group.add(edge);
    const cage = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.03), M.steelDark);
    cage.position.set(0.079, 0, 0);
    group.add(cage);
    const spindle = tubeBetween(v3(0, 0, 0.02 * s), v3(0, 0, -0.07 * s), 0.02, M.steel, 10);
    group.add(spindle);
    rig.add(group);
    return group;
  });

  /* ───────────────────────── pelican body ───────────────────────── */
  const bodyAssembly = new THREE.Group();
  bodyAssembly.position.set(-0.44, 2.41, 0);
  bodyAssembly.rotation.z = -0.26;
  rig.add(bodyAssembly);

  const bodyMesh = ellipsoid(0.6, 0.49, 0.42, M.pearl, 48, 32);
  bodyAssembly.add(bodyMesh);

  // flight harness hoop around the body
  {
    const pts = [];
    const rx = 0.08; // along body local X
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      pts.push(v3(rx, Math.cos(a) * 0.512, Math.sin(a) * 0.44));
    }
    const hoop = taperedTube(pts, () => 0.032, M.carbon, 80, 8, true);
    bodyAssembly.add(hoop);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.17, 0.05), M.carbon);
    buckle.position.set(rx, 0.02, 0.44);
    bodyAssembly.add(buckle);
    const buckleLight = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.02), G.amber);
    buckleLight.position.set(rx, 0.02, 0.468);
    bodyAssembly.add(buckleLight);

    const pack = ellipsoid(0.27, 0.082, 0.17, M.carbon, 28, 16);
    pack.position.set(rx - 0.07, 0.5, 0);
    pack.rotation.z = 0.03;
    bodyAssembly.add(pack);
    const packSpine = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.05), M.steelDark);
    packSpine.position.set(rx - 0.07, 0.575, 0);
    bodyAssembly.add(packSpine);
    const packLight = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.03), G.mint);
    packLight.position.set(rx - 0.02, 0.573, 0.06);
    packLight.rotation.z = 0.06;
    bodyAssembly.add(packLight);
    const packLight2 = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.022, 0.03), G.amber);
    packLight2.position.set(rx + 0.115, 0.562, 0.06);
    packLight2.rotation.z = 0.06;
    bodyAssembly.add(packLight2);
  }

  // tail feathers
  {
    const tailRoot = v3(-0.43, 0.07, 0);
    const spread = [-0.42, -0.2, 0, 0.2, 0.42];
    spread.forEach((yaw, i) => {
      const len = 0.62 - Math.abs(i - 2) * 0.075;
      const pivot = new THREE.Group();
      pivot.position.copy(tailRoot).add(v3(0, 0, (i - 2) * 0.045));
      pivot.rotation.y = -yaw;
      pivot.rotation.z = -0.3 - Math.abs(i - 2) * 0.085;
      const f = createFeather({
        length: len,
        width: 0.15,
        thickness: 0.032,
        mainMaterial: M.pearl,
        tipMaterial: M.featherDark,
        tipFraction: 0.3,
        quill: false,
      });
      pivot.add(f);
      bodyAssembly.add(pivot);
    });
  }

  /* ───────────────────────── neck & head ───────────────────────── */
  const neckCurve = new THREE.CatmullRomCurve3(
    [v3(-0.04, 2.6, 0), v3(0.18, 2.8, 0), v3(0.2, 3.02, 0), v3(0.34, 3.22, 0), v3(0.62, 3.35, 0)],
    false,
    'catmullrom',
    0.5
  );
  const neck = taperedTube(
    neckCurve,
    (t) => 0.205 * (1 - t) + 0.15 * t + 0.018 * Math.sin(Math.PI * t),
    M.pearl,
    44,
    18
  );
  add(neck);

  // neural collar at the base of the neck
  {
    const c = neckCurve.getPointAt(0.14);
    const tangent = neckCurve.getTangentAt(0.14).normalize();
    add(ringAround(c, tangent, 0.212, 0.026, M.carbon, 10, 40));
    const c2 = neckCurve.getPointAt(0.24);
    const t2 = neckCurve.getTangentAt(0.24).normalize();
    add(ringAround(c2, t2, 0.2, 0.011, G.mint, 8, 40));
    const node = ellipsoid(0.04, 0.03, 0.04, G.amber, 12, 8);
    node.position.copy(c).add(v3(0.02, 0.02, 0.2));
    add(node);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0.62, 3.35, 0);
  rig.add(headGroup);

  const headMesh = ellipsoid(0.31, 0.305, 0.285, M.pearl, 44, 30);
  headMesh.position.set(0.14, 0.04, 0);
  headGroup.add(headMesh);

  // beak base (cere) blends beak into the face
  const cere = ellipsoid(0.125, 0.135, 0.155, M.pearlWarm, 24, 16);
  cere.position.set(0.355, 0.012, 0);
  cere.rotation.z = -0.1;
  headGroup.add(cere);

  // eyes
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(0.27, 0.1, 0.242 * s);

    const white = ellipsoid(0.084, 0.084, 0.08, M.eyeWhite, 24, 18);
    eye.add(white);
    const iris = ellipsoid(0.052, 0.052, 0.03, M.iris, 20, 14);
    iris.position.set(0.008, 0.0, 0.07 * s);
    eye.add(iris);
    const pupil = ellipsoid(0.03, 0.03, 0.02, M.pupil, 16, 12);
    pupil.position.set(0.012, 0.0, 0.088 * s);
    eye.add(pupil);
    const glint = ellipsoid(0.013, 0.013, 0.01, M.glint, 10, 8);
    glint.position.set(0.03, 0.028, 0.102 * s);
    eye.add(glint);

    headGroup.add(eye);

    const brow = ellipsoid(0.12, 0.03, 0.036, M.featherDark, 20, 10);
    brow.position.set(0.275, 0.208, 0.218 * s);
    brow.rotation.z = -0.26;
    brow.rotation.x = 0.15 * s;
    headGroup.add(brow);
  }

  // AR monocle on the right eye (+Z)
  {
    const z = 0.335;
    const outer = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.019, 10, 44), M.carbon);
    outer.position.set(0.27, 0.1, z);
    headGroup.add(outer);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.007, 8, 44), G.mint);
    inner.position.set(0.27, 0.1, z + 0.008);
    headGroup.add(inner);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.102, 36), G.glass);
    lens.position.set(0.27, 0.1, z + 0.002);
    headGroup.add(lens);

    const sensor = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.04, 0.045), M.carbon);
    sensor.position.set(0.27, 0.245, z);
    headGroup.add(sensor);
    const sensorLight = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.018), G.amber);
    sensorLight.position.set(0.27, 0.25, z + 0.028);
    headGroup.add(sensorLight);

    const arm = curveTube(
      [v3(0.29, 0.215, z), v3(0.1, 0.235, 0.322), v3(-0.08, 0.19, 0.245), v3(-0.19, 0.1, 0.12)],
      0.017,
      M.carbon,
      24,
      8
    );
    headGroup.add(arm);
    const armTip = ellipsoid(0.03, 0.03, 0.02, G.amber, 10, 8);
    armTip.position.set(-0.19, 0.1, 0.132);
    headGroup.add(armTip);
  }

  // left ear comm module
  {
    const z = -0.262;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.06, 28), M.carbon);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(-0.03, 0.06, z);
    headGroup.add(disc);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.013, 8, 32), G.amber);
    ring.position.set(-0.03, 0.06, z - 0.034);
    headGroup.add(ring);
    const cap = new THREE.Mesh(new THREE.CircleGeometry(0.042, 24), M.carbonMatte);
    cap.rotation.y = Math.PI;
    cap.position.set(-0.03, 0.06, z - 0.036);
    headGroup.add(cap);
  }

  // crest feathers + antenna
  {
    const crests = [
      { pos: v3(-0.09, 0.265, 0.02), rot: [-0.44, 0.14], len: 0.46, w: 0.12 },
      { pos: v3(-0.1, 0.25, 0.06), rot: [-0.32, 0.32], len: 0.38, w: 0.105 },
      { pos: v3(-0.11, 0.235, -0.045), rot: [-0.3, -0.28], len: 0.4, w: 0.105 },
      { pos: v3(-0.13, 0.19, -0.01), rot: [-0.2, -0.06], len: 0.34, w: 0.095 },
    ];
    for (const c of crests) {
      const pivot = new THREE.Group();
      pivot.position.copy(c.pos);
      pivot.rotation.set(0, c.rot[1], c.rot[0]);
      pivot.add(
        createFeather({
          length: c.len,
          width: c.w,
          thickness: 0.026,
          mainMaterial: M.pearl,
          tipMaterial: M.featherDark,
          tipFraction: 0.36,
          quill: false,
        })
      );
      headGroup.add(pivot);
    }
    const antenna = curveTube(
      [v3(-0.08, 0.28, 0.0), v3(-0.17, 0.4, 0.0), v3(-0.28, 0.48, 0.0)],
      0.011,
      M.carbon,
      16,
      8
    );
    headGroup.add(antenna);
    const antennaTip = ellipsoid(0.032, 0.032, 0.032, G.amber, 12, 10);
    antennaTip.position.set(-0.285, 0.485, 0);
    headGroup.add(antennaTip);
  }

  /* ───────────────────────── beak & pouch ───────────────────────── */
  const beakBase = v3(0.36, 0.015, 0);
  const beakGroup = new THREE.Group();
  beakGroup.position.copy(beakBase);
  beakGroup.rotation.z = -0.04;
  headGroup.add(beakGroup);

  {
    const shape = new THREE.Shape();
    shape.moveTo(0.0, 0.085);
    shape.bezierCurveTo(0.32, 0.092, 0.7, 0.05, 0.97, -0.02);
    shape.bezierCurveTo(1.045, -0.038, 1.075, -0.1, 1.015, -0.175);
    shape.bezierCurveTo(0.99, -0.155, 0.955, -0.12, 0.925, -0.105);
    shape.bezierCurveTo(0.62, -0.058, 0.3, -0.035, 0.0, -0.03);
    shape.closePath();

    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: 0.18,
      steps: 1,
      bevelEnabled: true,
      bevelThickness: 0.036,
      bevelSize: 0.034,
      bevelSegments: 4,
      curveSegments: 26,
    });
    geom.translate(0, 0, -0.09);
    const upper = new THREE.Mesh(geom, M.beak);
    beakGroup.add(upper);

    // ridge highlight
    const ridge = ellipsoid(0.47, 0.023, 0.05, M.beakRidge, 26, 12);
    ridge.position.set(0.43, 0.088, 0);
    ridge.rotation.z = -0.108;
    beakGroup.add(ridge);

    // dark hook tip
    const hook = ellipsoid(0.062, 0.108, 0.078, M.beakDark, 16, 12);
    hook.position.set(1.0, -0.132, 0);
    hook.rotation.z = 0.36;
    beakGroup.add(hook);

    // nostrils
    for (const s of [-1, 1]) {
      const nostril = ellipsoid(0.036, 0.013, 0.02, M.dark, 12, 8);
      nostril.position.set(0.2, 0.105, 0.045 * s);
      nostril.rotation.z = -0.06;
      beakGroup.add(nostril);
    }

    // side sensor slits (cyan) + housings
    for (const s of [-1, 1]) {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.034, 0.024), M.carbon);
      housing.position.set(0.45, -0.002, 0.121 * s);
      housing.rotation.z = -0.095;
      housing.rotation.y = 0.012 * s;
      beakGroup.add(housing);
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.012, 0.014), G.mint);
      slit.position.set(0.45, 0.003, 0.136 * s);
      slit.rotation.z = -0.095;
      beakGroup.add(slit);
    }
  }

  // mouth cavity (visible when the pouch opens)
  const mouth = ellipsoid(0.43, 0.06, 0.105, M.dark, 24, 12);
  mouth.position.set(0.29, -0.095, 0);
  mouth.rotation.z = -0.04;
  headGroup.add(mouth);

  // lower mandible + pouch, hinged under the beak base
  const pouchPivot = new THREE.Group();
  pouchPivot.position.set(0.38, -0.02, 0);
  headGroup.add(pouchPivot);

  // lower rim (drawn in pouch-pivot local space)
  const lowerRim = curveTube(
    [v3(-0.03, 0.03, 0), v3(0.27, -0.025, 0), v3(0.62, -0.085, 0), v3(0.93, -0.142, 0)],
    0.04,
    M.beak,
    28,
    12
  );
  pouchPivot.add(lowerRim);
  const lowerTip = ellipsoid(0.085, 0.05, 0.085, M.beakDark, 16, 10);
  lowerTip.position.set(0.925, -0.148, 0);
  lowerTip.rotation.z = -0.16;
  pouchPivot.add(lowerTip);

  const pouchGeom = new THREE.SphereGeometry(1, 44, 28);
  {
    const pos = pouchGeom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      // narrow near the throat, keep the belly full, taper slightly toward the tip
      const throat = THREE.MathUtils.smoothstep(x, -1.0, 0.05);
      const tip = 1.0 - 0.18 * THREE.MathUtils.smoothstep(x, 0.35, 1.0);
      const kY = (0.42 + 0.58 * throat) * tip;
      const kZ = (0.58 + 0.42 * throat) * (0.82 + 0.18 * tip);
      pos.setY(i, y * kY);
      pos.setZ(i, z * kZ);
    }
    pos.needsUpdate = true;
    pouchGeom.computeVertexNormals();
  }
  const pouchMesh = new THREE.Mesh(pouchGeom, M.pouch);
  pouchMesh.position.set(0.36, -0.27, 0);
  pouchMesh.rotation.z = 0.06;
  pouchMesh.scale.set(0.47, 0.29, 0.2);
  pouchPivot.add(pouchMesh);

  // warm fusion core glowing inside the translucent pouch
  const pouchCoreMat = new THREE.MeshBasicMaterial({ color: hdrColor(2.2, 0.9, 0.28) });
  glowRegistry.push({ mat: pouchCoreMat, base: [2.2, 0.9, 0.28], gain: 0.7 });
  const pouchCore = ellipsoid(0.075, 0.075, 0.075, pouchCoreMat, 16, 12);
  pouchCore.position.set(0.35, -0.25, 0);
  pouchPivot.add(pouchCore);

  // soft ribs on the pouch sides
  for (const s of [-1, 1]) {
    for (const [bx, bulge, endY] of [[0.22, 0.135, -0.32], [0.47, 0.155, -0.4]]) {
      const rib = curveTube(
        [
          v3(bx - 0.02, 0.0, 0.11 * s),
          v3(bx + 0.02, bulge * 0.55 - 0.12, 0.17 * s),
          v3(bx + 0.03, bulge - 0.13, 0.145 * s),
          v3(bx + 0.01, endY + 0.02, 0.07 * s),
        ],
        0.009,
        M.beakDark,
        18,
        6
      );
      pouchPivot.add(rib);
    }
  }

  /* ───────────────────────── wings ───────────────────────── */
  const wingFeathers = [];
  for (const s of [-1, 1]) {
    const S = v3(0.0, 2.61, 0.36 * s);
    const E = v3(0.44, 2.28, 0.55 * s);
    const W = gripAnchors[s > 0 ? 1 : 0].clone().add(v3(-0.025, 0.015, -0.01 * s));

    // shoulder & leading-edge arm
    const shoulder = ellipsoid(0.185, 0.175, 0.135, M.pearl, 28, 18);
    shoulder.position.copy(S);
    shoulder.rotation.z = -0.3;
    add(shoulder);

    const arm = taperedTube(
      [S, v3(0.22, 2.44, 0.48 * s), E, v3(0.78, 2.12, 0.48 * s), W],
      (t) => 0.14 * (1 - t) + 0.066 * t + 0.012 * Math.sin(Math.PI * t),
      M.pearl,
      44,
      16
    );
    add(arm);

    const elbow = ellipsoid(0.104, 0.1, 0.098, M.pearl, 24, 16);
    elbow.position.copy(E);
    add(elbow);

    // carbon bracer on the forearm
    const fdir = new THREE.Vector3().subVectors(W, E);
    const bracerA = E.clone().addScaledVector(fdir, 0.66);
    const bracerB = E.clone().addScaledVector(fdir, 0.9);
    add(tubeBetween(bracerA, bracerB, 0.098, M.carbon, 20, 0.086));
    add(ringAround(E.clone().addScaledVector(fdir, 0.68), fdir, 0.103, 0.011, G.mint, 8, 30));
    add(ringAround(E.clone().addScaledVector(fdir, 0.88), fdir, 0.094, 0.012, G.amber, 8, 30));

    // hand / wing tip wrapping the grip
    const hand = ellipsoid(0.085, 0.078, 0.09, M.pearl, 24, 16);
    hand.position.copy(W);
    hand.rotation.z = -0.5;
    add(hand);
    for (let i = 0; i < 3; i++) {
      const finger = ellipsoid(0.08, 0.03, 0.035, M.featherDark, 16, 10);
      finger.position.copy(W).add(v3(0.045 + i * 0.02, -0.05 + i * 0.032, 0.033 * s));
      finger.rotation.z = -0.9 + i * 0.15;
      add(finger);
    }

    // folded wing blade: long dark primaries sweeping back along the flank
    const blade = [
      { t: 0.04, len: 1.0, w: 0.24, tilt: 0.16, yaw: 0.26, dz: 0.074 },
      { t: 0.26, len: 1.12, w: 0.26, tilt: 0.29, yaw: 0.32, dz: 0.08 },
      { t: 0.5, len: 1.14, w: 0.26, tilt: 0.43, yaw: 0.36, dz: 0.084 },
      { t: 0.74, len: 1.02, w: 0.24, tilt: 0.58, yaw: 0.32, dz: 0.082 },
      { t: 0.96, len: 0.88, w: 0.22, tilt: 0.74, yaw: 0.24, dz: 0.076 },
    ];
    blade.forEach((bf, i) => {
      const root = S.clone().lerp(E, bf.t).add(v3(-0.02, -0.03, bf.dz * s));
      const pivot = new THREE.Group();
      pivot.position.copy(root);
      pivot.rotation.set(0, -bf.yaw * s, bf.tilt);
      pivot.add(
        createFeather({
          length: bf.len,
          width: bf.w,
          thickness: 0.032,
          mainMaterial: M.featherDark,
          tipMaterial: null,
          quill: true,
          quillMaterial: G.quill,
        })
      );
      add(pivot);
      wingFeathers.push({ pivot, baseZ: bf.tilt, baseY: -bf.yaw * s, phase: i * 0.8 + (s > 0 ? 0.2 : 1.7), amp: 0.03 });
    });

    // white coverts layered over the blade
    const coverts = [
      { t: 0.02, len: 0.56, w: 0.22, tilt: 0.24, yaw: 0.2, dz: 0.125 },
      { t: 0.22, len: 0.64, w: 0.24, tilt: 0.36, yaw: 0.26, dz: 0.13 },
      { t: 0.44, len: 0.62, w: 0.23, tilt: 0.5, yaw: 0.32, dz: 0.132 },
      { t: 0.66, len: 0.54, w: 0.21, tilt: 0.64, yaw: 0.28, dz: 0.128 },
    ];
    coverts.forEach((cf, i) => {
      const root = S.clone().lerp(E, cf.t).add(v3(-0.02, -0.02, cf.dz * s));
      const pivot = new THREE.Group();
      pivot.position.copy(root);
      pivot.rotation.set(0, -cf.yaw * s, cf.tilt);
      pivot.add(
        createFeather({
          length: cf.len,
          width: cf.w,
          thickness: 0.03,
          mainMaterial: M.pearl,
          tipMaterial: null,
          quill: false,
        })
      );
      add(pivot);
      wingFeathers.push({ pivot, baseZ: cf.tilt, baseY: -cf.yaw * s, phase: i * 0.9 + (s > 0 ? 0.5 : 2.0), amp: 0.026 });
    });

    // secondaries trailing from the forearm
    const secondaries = [
      { t: 0.12, len: 0.66, w: 0.21, tilt: 0.94, yaw: 0.18, dz: 0.07 },
      { t: 0.38, len: 0.6, w: 0.2, tilt: 0.8, yaw: 0.22, dz: 0.066 },
      { t: 0.64, len: 0.5, w: 0.18, tilt: 0.64, yaw: 0.26, dz: 0.058 },
    ];
    secondaries.forEach((pf, i) => {
      const root = E.clone().lerp(W, pf.t).add(v3(-0.01, -0.02, pf.dz * s));
      const pivot = new THREE.Group();
      pivot.position.copy(root);
      pivot.rotation.set(0, -pf.yaw * s, pf.tilt);
      pivot.add(
        createFeather({
          length: pf.len,
          width: pf.w,
          thickness: 0.03,
          mainMaterial: M.featherDark,
          tipMaterial: null,
          quill: true,
          quillMaterial: G.quill,
        })
      );
      add(pivot);
      wingFeathers.push({ pivot, baseZ: pf.tilt, baseY: -pf.yaw * s, phase: i * 0.8 + (s > 0 ? 0.8 : 2.5), amp: 0.034 });
    });
  }

  /* ───────────────────────── legs & feet ───────────────────────── */
  const legs = [-1, 1].map((s) => {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, LEG_L1 - 0.2, 8, 20), M.pearl);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, LEG_L2 - 0.096, 8, 16), M.beak);
    const knee = ellipsoid(0.083, 0.083, 0.083, M.beak, 22, 16);
    const ankle = ellipsoid(0.058, 0.058, 0.058, M.beak, 18, 12);
    const hipPuff = ellipsoid(0.14, 0.13, 0.125, M.pearl, 22, 14);
    hipPuff.position.set(HIP.x + 0.02, HIP.y + 0.02, HIP.z * s);
    rig.add(thigh, shin, knee, ankle, hipPuff);

    const foot = new THREE.Group();
    const web = ellipsoid(0.17, 0.028, 0.125, M.beak, 22, 12);
    web.position.set(0.07, 0, 0);
    foot.add(web);
    for (const [ang, len] of [[-0.46, 0.21], [0, 0.25], [0.46, 0.21]]) {
      const toe = ellipsoid(0.12, 0.022, 0.036, M.beak, 16, 10);
      toe.position.set(0.06 + Math.cos(ang) * len * 0.62, 0.012, Math.sin(ang) * len * 0.62);
      toe.rotation.y = -ang;
      foot.add(toe);
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.07, 8), M.beakDark);
      claw.rotation.z = -Math.PI / 2;
      claw.rotation.y = -ang;
      claw.position.set(0.06 + Math.cos(ang) * len * 1.18, 0.004, Math.sin(ang) * len * 1.18);
      foot.add(claw);
    }
    rig.add(foot);

    return { s, thigh, shin, knee, ankle, foot };
  });
  {
    // pair each leg with its pedal group: -1 is left, +1 is right
    legs[0].pedal = pedals[0];
    legs[1].pedal = pedals[1];
  }

  /* ───────────────────────── exhaust stacks ───────────────────────── */
  const exhausts = [];
  const exhaustVS = /* glsl */ `
    varying float vT;
    void main() {
      vT = clamp(position.x + 0.5, 0.0, 1.0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;
  const exhaustFS = /* glsl */ `
    uniform float uOpacity;
    uniform vec3 uColorBase;
    uniform vec3 uColorTip;
    varying float vT;
    void main() {
      float a = pow(vT, 1.65) * uOpacity * smoothstep(0.0, 0.08, vT);
      vec3 col = mix(uColorTip, uColorBase, vT);
      gl_FragColor = vec4(col * (0.55 + vT * 0.85), a);
    }
  `;
  const coneGeom = new THREE.ConeGeometry(1, 1, 24, 6, true);
  coneGeom.rotateZ(Math.PI / 2);

  for (const s of [-1, 1]) {
    const y = 1.56;
    const z = 0.21 * s;
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.062, 0.3, 20, 1, true), M.carbon);
    nozzle.rotation.z = Math.PI / 2;
    nozzle.position.set(-0.88, y, z);
    add(nozzle);
    const nozzleEnd = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 8, 26), M.steel);
    nozzleEnd.rotation.y = Math.PI / 2;
    nozzleEnd.position.set(-1.035, y, z);
    add(nozzleEnd);
    const nozzleGlow = new THREE.Mesh(new THREE.CircleGeometry(0.055, 22), G.amber);
    nozzleGlow.rotation.y = -Math.PI / 2;
    nozzleGlow.position.set(-1.036, y, z);
    add(nozzleGlow);

    // strut connecting nozzle to the seat tube
    add(tubeBetween(v3(-0.88, y + 0.05, z * 0.9), v3(-0.55, 1.78, 0.08 * s), 0.022, M.carbon, 10));

    const mkMat = (base, tip) =>
      new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: 0.3 },
          uColorBase: { value: new THREE.Color().setRGB(...base) },
          uColorTip: { value: new THREE.Color().setRGB(...tip) },
        },
        vertexShader: exhaustVS,
        fragmentShader: exhaustFS,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

    const outerMat = mkMat([2.6, 1.05, 0.3], [0.25, 1.5, 1.25]);
    const innerMat = mkMat([2.6, 2.3, 2.0], [1.6, 0.85, 0.35]);
    const outer = new THREE.Mesh(coneGeom, outerMat);
    const inner = new THREE.Mesh(coneGeom, innerMat);
    const grp = new THREE.Group();
    grp.position.set(-1.04, y, z);
    grp.add(outer, inner);
    add(grp);
    exhausts.push({ grp, outer, inner, outerMat, innerMat });
  }

  /* ───────────────────────── animation state ───────────────────────── */
  let wheelAngle = 0;
  let crankAngle = 0;
  const tmpKnee = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();

  function placeLimb(mesh, a, b) {
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    mesh.rotation.z = ang - Math.PI / 2;
  }

  function update(dt, state) {
    const { time = 0, speed = 0.5, boost = 0, velocity = 6, wheelRate = null, crankRate = 5 } = state;

    if (dt > 0) {
      wheelAngle -= dt * (wheelRate !== null ? wheelRate : velocity / WHEEL_R);
      crankAngle -= dt * crankRate;
    }
    rearWheel.rotation.z = wheelAngle;
    frontWheel.rotation.z = wheelAngle;
    crankGroup.rotation.z = crankAngle;

    const pedalPositions = [-1, 1].map((s) => {
      const sign = s > 0 ? 1 : -1;
      return v3(
        BB.x + sign * CRANK_L * Math.cos(crankAngle),
        BB.y + sign * CRANK_L * Math.sin(crankAngle),
        s * 0.21
      );
    });

    // pedals + legs
    legs.forEach((leg, i) => {
      const pedalPos = pedalPositions[i];
      leg.pedal.position.copy(pedalPos);
      leg.pedal.rotation.z = 0.05 * Math.sin(crankAngle + (leg.s > 0 ? 0 : Math.PI));

      const hip = v3(HIP.x, HIP.y, HIP.z * leg.s);
      tmpTarget.set(pedalPos.x + 0.015, pedalPos.y + 0.06, HIP.z * leg.s);
      const { knee, end } = solveKnee(hip, tmpTarget, LEG_L1, LEG_L2, true);
      tmpKnee.copy(knee);

      placeLimb(leg.thigh, hip, knee);
      placeLimb(leg.shin, knee, end);
      leg.knee.position.copy(knee);
      leg.ankle.position.copy(end);

      leg.foot.position.set(pedalPos.x + 0.02, pedalPos.y + 0.048, pedalPos.z);
      leg.foot.rotation.z = 0.1 * Math.sin(crankAngle + (leg.s > 0 ? 0.4 : Math.PI + 0.4));
    });

    // subtle whole-bike cadence sway
    rig.rotation.x = Math.sin(crankAngle) * 0.017 * (0.5 + speed * 0.6 + boost * 0.5);
    rig.rotation.z = Math.sin(crankAngle * 2) * 0.0045;
    rig.position.y = 0.004 + Math.sin(crankAngle * 2) * 0.005 * (0.5 + speed * 0.5);

    // head & pouch life
    const breathe = Math.sin(time * 1.8);
    headGroup.rotation.y = Math.sin(time * 0.62) * 0.055 + Math.sin(time * 1.7) * 0.012;
    headGroup.rotation.z = -0.02 - 0.045 * speed + Math.sin(crankAngle * 2 + 0.4) * 0.018 - boost * 0.05;
    headGroup.rotation.x = Math.sin(time * 0.5 + 0.8) * 0.025;
    headGroup.position.y = 3.35 + Math.sin(crankAngle * 2) * 0.012;

    pouchPivot.rotation.z = -(0.012 + Math.sin(time * 1.8) * 0.012 + boost * 0.07);
    const jiggle = 1 + Math.sin(crankAngle * 2 + 0.9) * 0.035 + boost * 0.06 + Math.sin(time * 5) * 0.012 * speed;
    pouchMesh.scale.set(0.47, 0.29 * jiggle, 0.2 * (1 + (jiggle - 1) * 0.6));
    pouchMesh.rotation.z = 0.06 + Math.sin(crankAngle * 2) * 0.018;

    // wing feather flutter, scaled by speed and boost
    const wind = 0.45 + speed * 0.9 + boost * 1.3;
    for (const wf of wingFeathers) {
      wf.pivot.rotation.z = wf.baseZ + Math.sin(time * 2.6 * wind + wf.phase) * wf.amp * (0.35 + boost * 1.2 + speed * 0.35);
      wf.pivot.rotation.y = wf.baseY - Math.sin(time * 1.9 * wind + wf.phase * 1.4) * 0.014 * Math.sign(-wf.baseY || 1);
    }

    // exhaust plumes
    const plumeLen = 0.32 + speed * 0.95 + boost * 1.7;
    const plumeOpacity = 0.16 + speed * 0.24 + boost * 0.32;
    for (const ex of exhausts) {
      ex.outer.scale.set(plumeLen, 0.085 + boost * 0.035, 0.085 + boost * 0.035);
      ex.outer.position.x = -plumeLen * 0.5;
      ex.inner.scale.set(plumeLen * 0.4, 0.042 + boost * 0.02, 0.042 + boost * 0.02);
      ex.inner.position.x = -plumeLen * 0.2;
      ex.outerMat.uniforms.uOpacity.value = plumeOpacity;
      ex.innerMat.uniforms.uOpacity.value = plumeOpacity * 1.15;
    }

    // boost-reactive neon
    for (const g of glowRegistry) {
      const k = 1 + g.gain * boost;
      g.mat.color.setRGB(g.base[0] * k, g.base[1] * k, g.base[2] * k);
    }
  }

  setShadows(rig, true, false);

  // Headlight anchor for main.js lighting
  const headlightAnchor = new THREE.Object3D();
  headlightAnchor.position.set(1.2, 1.84, 0);
  rig.add(headlightAnchor);

  return {
    rig,
    headlightAnchor,
    update,
    wheelAngle: () => wheelAngle,
  };
}
