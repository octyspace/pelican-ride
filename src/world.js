import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { v3, hdrColor, ellipsoid, tubeBetween, canvasTexture } from './util.js';

function wrap(v, min, max) {
  const range = max - min;
  return ((((v - min) % range) + range) % range) + min;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ───────────────────────── environment map ───────────────────────── */

export function createEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color().setRGB(0.004, 0.006, 0.012);

  const addPanel = (w, h, rgb, pos, rot) => {
    const mat = new THREE.MeshBasicMaterial({ color: hdrColor(...rgb), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(...pos);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    envScene.add(mesh);
  };

  // cool overhead softbox
  addPanel(20, 24, [0.75, 0.95, 1.2], [0, 11, 0], [Math.PI / 2, 0, 0]);
  // warm key strip on the camera side (+Z)
  addPanel(22, 8, [1.8, 0.65, 0.18], [2, 5.5, 11], [0, Math.PI, 0]);
  // teal rim strip on the far side (-Z)
  addPanel(24, 5, [0.1, 1.5, 1.25], [-2, 4.5, -11], [0, 0, 0]);
  // bright front panel (+X)
  addPanel(8, 8, [0.8, 1.15, 1.3], [13, 5, 1], [0, -Math.PI / 2, 0]);
  // low amber bounce from behind (-X)
  addPanel(9, 6, [1.0, 0.35, 0.1], [-13, 4, 2], [0, Math.PI / 2, 0]);
  // narrow white strip to get crisp streaks on the chrome
  addPanel(1.2, 14, [2.4, 2.6, 3.0], [6, 6, 8.5], [0, Math.PI + 0.4, 0.2]);

  const target = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  envScene.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  return target.texture;
}

/* ───────────────────────── sky, planet, stars ───────────────────────── */

function createSky(scene) {
  const group = new THREE.Group();
  group.name = 'sky';

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: {},
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 zenith = vec3(0.0035, 0.0065, 0.013);
        vec3 horizon = vec3(0.024, 0.062, 0.08);
        vec3 col = mix(horizon, zenith, pow(clamp(h * 1.3, 0.0, 1.0), 0.52));

        float band = exp(-abs(d.y) * 8.5);
        col += vec3(0.035, 0.12, 0.115) * band * 0.6;

        vec2 flat = normalize(vec2(d.x, d.z) + 1e-5);
        float warm = pow(max(dot(flat, normalize(vec2(-0.52, -0.85))), 0.0), 3.0);
        col += vec3(0.2, 0.066, 0.02) * band * warm * 1.0;

        // high thin cloud bands
        float c1 = sin(d.x * 7.0 + d.z * 5.0 + sin(d.z * 6.0 + d.x * 2.0) * 1.4) * 0.5 + 0.5;
        float c2 = sin(d.x * 13.0 - d.z * 8.0 + sin(d.x * 3.0) * 1.2) * 0.5 + 0.5;
        float cloudMask = smoothstep(0.03, 0.22, d.y) * (1.0 - smoothstep(0.22, 0.62, d.y));
        col += vec3(0.012, 0.03, 0.036) * (c1 * 0.65 + c2 * 0.35) * cloudMask;

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(160, 48, 28), skyMat);
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  group.add(sky);

  // stars
  {
    const rng = mulberry32(207707);
    const count = 780;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const az = rng() * Math.PI * 2;
      const y = 0.02 + Math.pow(rng(), 0.75) * 0.95;
      const r = Math.sqrt(1 - y * y);
      const dist = 120 + rng() * 24;
      positions[i * 3] = Math.cos(az) * r * dist;
      positions[i * 3 + 1] = y * dist;
      positions[i * 3 + 2] = Math.sin(az) * r * dist;
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: hdrColor(0.55, 0.72, 0.8),
      size: 0.52,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const stars = new THREE.Points(geom, mat);
    group.add(stars);
  }

  // ringed planet
  const planetGroup = new THREE.Group();
  planetGroup.position.set(-60, 24, -100);
  planetGroup.scale.setScalar(0.62);
  const planetMat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: {
      uLight: { value: new THREE.Vector3(0.25, 0.42, 0.87).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vWorld;
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uLight;
      varying vec3 vN;
      varying vec3 vWorld;
      varying vec3 vLocal;
      void main() {
        vec3 n = normalize(vN);
        vec3 v = normalize(cameraPosition - vWorld);
        float ndl = dot(n, uLight);
        float diff = smoothstep(-0.18, 0.62, ndl);
        float bands = sin(vLocal.y * 2.6 + sin(vLocal.x * 1.3 + vLocal.z) * 0.9) * 0.5 + 0.5;
        float bands2 = sin(vLocal.y * 7.5 + sin(vLocal.z * 2.0) * 0.6) * 0.5 + 0.5;
        vec3 lit = mix(vec3(0.42, 0.15, 0.055), vec3(0.82, 0.44, 0.2), bands * 0.55 + bands2 * 0.25);
        vec3 dark = vec3(0.012, 0.018, 0.032);
        vec3 col = mix(dark, lit, diff);
        float rim = pow(1.0 - max(dot(n, v), 0.0), 3.2);
        col += vec3(0.06, 0.22, 0.24) * rim * (0.25 + 0.75 * (1.0 - diff));
        col += vec3(0.25, 0.08, 0.02) * diff * 0.25;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(13.5, 48, 32), planetMat);
  planet.rotation.z = 0.28;
  planetGroup.add(planet);

  const ringMatA = new THREE.MeshBasicMaterial({
    color: hdrColor(0.5, 0.24, 0.11),
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const ringMatB = new THREE.MeshBasicMaterial({
    color: hdrColor(0.3, 0.55, 0.58),
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const ring1 = new THREE.Mesh(new THREE.RingGeometry(17.5, 25.5, 128, 1), ringMatA);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(26.8, 27.4, 128, 1), ringMatB);
  for (const r of [ring1, ring2]) {
    r.rotation.x = 1.14;
    r.rotation.y = 0.12;
    planetGroup.add(r);
  }
  group.add(planetGroup);

  scene.add(group);
  return { group, planet, planetGroup };
}

/* ───────────────────────── road (reflective shader) ───────────────────────── */

function createRoad(scene, quality) {
  const uniforms = {
    color: { value: new THREE.Color(0x101418) },
    tDiffuse: { value: null },
    textureMatrix: { value: new THREE.Matrix4() },
    uScroll: { value: 0 },
    uTime: { value: 0 },
    uBoost: { value: 0 },
  };

  const shader = {
    name: 'HyperRoadShader',
    uniforms,
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      varying vec2 vRoad;
      void main() {
        vUv = textureMatrix * vec4(position, 1.0);
        vRoad = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform sampler2D tDiffuse;
      uniform float uScroll;
      uniform float uTime;
      uniform float uBoost;
      varying vec4 vUv;
      varying vec2 vRoad;

      float lineMask(float d, float halfWidth) {
        float w = fwidth(d) + 0.0009;
        return 1.0 - smoothstep(halfWidth - w, halfWidth + w, abs(d));
      }
      float periodic(float x, float period, float halfWidth) {
        float d = (fract(x / period + 0.5) - 0.5) * period;
        return lineMask(d, halfWidth);
      }

      void main() {
        float worldX = vRoad.x + 10.0;
        float travel = worldX + uScroll;
        float z = -vRoad.y;
        float az = abs(z);

        vec3 refl = texture2DProj(tDiffuse, vUv).rgb;
        vec3 reflB = texture2DProj(tDiffuse, vUv + vec4(0.0032 * vUv.w, 0.0, 0.0, 0.0)).rgb;
        vec3 reflC = texture2DProj(tDiffuse, vUv + vec4(0.0, 0.0032 * vUv.w, 0.0, 0.0)).rgb;
        vec3 reflection = refl * 0.56 + reflB * 0.22 + reflC * 0.22;

        float fadeX = smoothstep(-38.0, -12.0, worldX) * (1.0 - smoothstep(34.0, 62.0, worldX));
        float laneFade = 1.0 - smoothstep(3.35, 4.35, az);

        float grain = fract(sin(dot(floor(vec2(travel * 3.0, z * 5.0)), vec2(127.1, 311.7))) * 43758.5453);
        vec3 base = vec3(0.0075, 0.0105, 0.016) + (grain - 0.5) * 0.0035;

        vec3 mint = vec3(0.06, 0.92, 0.78);
        vec3 amber = vec3(1.15, 0.4, 0.08);
        vec3 warm = vec3(0.95, 0.9, 0.78);

        float pulse = 0.72 + 0.28 * sin(travel * 0.55 - uTime * 5.0);
        float edges = lineMask(az - 2.78, 0.032);
        float outerEdge = lineMask(az - 3.02, 0.014) * 0.5;
        float dash = step(fract(travel / 5.0), 0.46);
        float centerDash = lineMask(z, 0.05) * dash;
        float gridZ = periodic(z, 0.78, 0.011) * 0.1;
        float gridX = periodic(travel, 1.56, 0.014) * 0.075;
        float chevron = step(0.55, fract((travel + az * 0.85) / 3.1)) * step(0.55, fract((travel - az * 0.85) / 3.1)) * smoothstep(2.35, 1.4, az) * 0.045;

        vec3 col = base;
        col += reflection * mix(0.72, 0.16, smoothstep(3.3, 7.6, az));

        vec3 laneArt = vec3(0.0);
        laneArt += mint * edges * pulse * 1.0;
        laneArt += mint * outerEdge * 0.55;
        laneArt += warm * centerDash * (0.92 + uBoost * 0.25);
        laneArt += mint * (gridZ + gridX + chevron);
        col += laneArt * laneFade * fadeX;

        float wave = sin(travel * 0.42 - uTime * 9.0) * 0.5 + 0.5;
        float sweep = smoothstep(0.86, 0.99, wave) * uBoost;
        col += mint * sweep * 0.13 * laneFade * fadeX;

        vec3 shoulder = vec3(0.006, 0.008, 0.012) + reflection * 0.05;
        col = mix(shoulder, col, smoothstep(4.45, 3.55, az));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  };

  const geom = new THREE.PlaneGeometry(220, 80);
  const road = new Reflector(geom, {
    clipBias: 0.003,
    textureWidth: quality.reflectW,
    textureHeight: quality.reflectH,
    color: 0x101418,
    shader,
    multisample: 0,
  });
  road.rotation.x = -Math.PI / 2;
  road.position.set(10, 0, 0);
  road.name = 'road-reflector';
  scene.add(road);

  // shadow catcher above the mirror
  const shadowMat = new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.5 });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0.1, 0.012, 0);
  shadowPlane.receiveShadow = true;
  scene.add(shadowPlane);

  // contact shadow blob under the bike
  const blobTex = canvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.85)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.42)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 2.3),
    new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.7, color: 0x000000 })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.rotation.z = 0.15;
  blob.position.set(0.05, 0.02, 0);
  blob.renderOrder = 1;
  scene.add(blob);

  return { road, uniforms: road.material.uniforms, shadowPlane };
}

/* ───────────────────────── gates ───────────────────────── */

function createGates(scene) {
  const GATE_PERIOD = 20;
  const GATE_COUNT = 6;
  const GATE_SPAN = GATE_PERIOD * GATE_COUNT;
  const CY = 2.05;

  const gates = [];
  for (let i = 0; i < GATE_COUNT; i++) {
    const amberGate = i % 3 === 1;
    const base = amberGate ? [2.1, 0.72, 0.12] : [0.055, 1.3, 1.08];
    const accent = amberGate ? [0.055, 1.3, 1.08] : [2.1, 0.72, 0.12];

    const group = new THREE.Group();
    group.position.set(0, CY, 0);

    // per-gate materials so the whole gate can dissolve smoothly while sweeping past the camera
    const structMat = new THREE.MeshStandardMaterial({
      color: 0x131a24,
      roughness: 0.32,
      metalness: 0.9,
      envMapIntensity: 0.9,
      transparent: true,
      opacity: 1,
    });
    const clampMat = new THREE.MeshStandardMaterial({
      color: 0x0b1017,
      roughness: 0.4,
      metalness: 0.8,
      transparent: true,
      opacity: 1,
    });
    const ringMat = new THREE.MeshBasicMaterial({ color: hdrColor(...base) });
    const haloMat = new THREE.MeshBasicMaterial({
      color: hdrColor(base[0] * 0.55, base[1] * 0.55, base[2] * 0.55),
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beaconMat = new THREE.MeshBasicMaterial({ color: hdrColor(...accent) });
    const stripMat = new THREE.MeshBasicMaterial({ color: hdrColor(...accent) });

    const structural = new THREE.Mesh(new THREE.TorusGeometry(3.95, 0.09, 10, 112), structMat);
    structural.rotation.y = Math.PI / 2;
    group.add(structural);

    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.045, 8, 128), ringMat);
    glowRing.rotation.y = Math.PI / 2;
    group.add(glowRing);

    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(4.16, 0.022, 6, 128), haloMat);
    haloRing.rotation.y = Math.PI / 2;
    group.add(haloRing);

    // clamps around the ring
    for (let j = 0; j < 12; j++) {
      const a = (j / 12) * Math.PI * 2 + Math.PI / 12;
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.34), clampMat);
      clamp.position.set(0, Math.sin(a) * 3.95, Math.cos(a) * 3.95);
      clamp.rotation.x = -a;
      group.add(clamp);
    }

    // beacons on diagonals
    for (const a of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.13, 0.18), beaconMat);
      beacon.position.set(0, Math.sin(a) * 4.02, Math.cos(a) * 4.02);
      beacon.rotation.x = -a;
      group.add(beacon);
    }

    // side pylons resting on the ground
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.9, 0.32), clampMat);
      pylon.position.set(0, -CY + 0.95, 3.56 * side);
      group.add(pylon);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.35, 0.1), stripMat);
      strip.position.set(0.16, -CY + 0.95, 3.56 * side);
      group.add(strip);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.9), clampMat);
      foot.position.set(0, -CY + 0.06, 3.56 * side);
      group.add(foot);
    }

    // slow rotating holo arc inside the gate
    const arcPivot = new THREE.Group();
    const arcMat = new THREE.MeshBasicMaterial({
      color: hdrColor(accent[0] * 0.8, accent[1] * 0.8, accent[2] * 0.8),
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.018, 4, 72, Math.PI * 0.62), arcMat);
    arc.rotation.y = Math.PI / 2;
    arcPivot.add(arc);
    group.add(arcPivot);

    scene.add(group);
    gates.push({
      group,
      base,
      accent,
      ringMat,
      haloMat,
      beaconMat,
      stripMat,
      structMat,
      clampMat,
      arcPivot,
      arcMat,
      idx: i,
    });
  }

  return {
    gates,
    update(time, scroll, boost, camX = 0) {
      for (const g of gates) {
        const x = wrap(g.idx * GATE_PERIOD + 11 - scroll, -16, 104);
        g.group.position.x = x;
        const near = Math.exp(-(x * x) / 26);
        // dissolve the whole gate while its plane sweeps past the camera: rings, pylons and clamps vanish
        // smoothly instead of blocking the view for a few frames
        const dxCam = Math.abs(x - camX);
        const camFade = Math.min(1, Math.max(0, (dxCam - 1.5) / 5.2));
        const smoothFade = camFade * camFade * (3 - 2 * camFade);
        g.structMat.opacity = smoothFade;
        g.clampMat.opacity = smoothFade;
        g.structMat.depthWrite = smoothFade > 0.35;
        g.clampMat.depthWrite = smoothFade > 0.35;

        const pulse = (1 + 0.2 * Math.sin(time * 2.1 + g.idx * 0.8) + boost * (0.28 + near * 0.45)) * smoothFade;
        g.ringMat.color.setRGB(g.base[0] * pulse, g.base[1] * pulse, g.base[2] * pulse);
        g.haloMat.opacity = (0.26 + 0.1 * Math.sin(time * 1.7 + g.idx) + boost * 0.1) * smoothFade;
        const bp = (1 + 0.3 * Math.sin(time * 3.2 + g.idx * 1.7) + boost * 0.35) * smoothFade;
        g.beaconMat.color.setRGB(g.accent[0] * bp, g.accent[1] * bp, g.accent[2] * bp);
        const sp = (0.72 + 0.12 * Math.sin(time * 2.4 + g.idx * 0.9) + boost * 0.2) * smoothFade;
        g.stripMat.color.setRGB(g.accent[0] * sp, g.accent[1] * sp, g.accent[2] * sp);
        g.arcPivot.rotation.x = time * (0.28 + g.idx * 0.025) + g.idx;
        g.arcMat.opacity = (0.3 + 0.14 * Math.sin(time * 1.4 + g.idx * 0.5) + boost * 0.1) * smoothFade;
      }
    },
    GATE_SPAN,
  };
}

/* ───────────────────────── rails, posts, skyline, billboards ───────────────────────── */

function createStreet(scene) {
  const group = new THREE.Group();
  const rng = mulberry32(77031);

  /* rail guards */
  const railMat = new THREE.MeshStandardMaterial({ color: 0x0d131c, roughness: 0.35, metalness: 0.85, envMapIntensity: 0.9 });
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(230, 0.15, 0.24), railMat);
    rail.position.set(10, 0.075, 3.27 * s);
    group.add(rail);
  }

  /* moving light panels on the rail tops */
  const RAIL_COUNT = 72;
  const RAIL_PERIOD = 180;
  const railGeo = new THREE.BoxGeometry(1.65, 0.045, 0.085);
  const railLightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const railLights = new THREE.InstancedMesh(railGeo, railLightMat, RAIL_COUNT);
  railLights.frustumCulled = false;
  const railData = [];
  const cMint = hdrColor(0.045, 0.95, 0.78);
  const cAmber = hdrColor(1.25, 0.36, 0.07);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < RAIL_COUNT; i++) {
    const s = i % 2 === 0 ? 1 : -1;
    const base = (i / RAIL_COUNT) * RAIL_PERIOD;
    const col = i % 9 === 3 ? cAmber : cMint;
    railData.push({ base, z: s * 3.27 });
    dummy.position.set(base, 0.165, s * 3.27);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    railLights.setMatrixAt(i, dummy.matrix);
    railLights.setColorAt(i, col);
  }
  railLights.instanceColor.needsUpdate = true;
  group.add(railLights);

  /* roadside posts */
  const POST_COUNT = 26;
  const POST_PERIOD = 117;
  const postGeo = new THREE.BoxGeometry(0.09, 2.3, 0.09);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x0c121a, roughness: 0.4, metalness: 0.8 });
  const posts = new THREE.InstancedMesh(postGeo, postMat, POST_COUNT);
  posts.frustumCulled = false;
  const capGeo = new THREE.BoxGeometry(0.17, 0.3, 0.17);
  const capMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const caps = new THREE.InstancedMesh(capGeo, capMat, POST_COUNT);
  caps.frustumCulled = false;
  const postData = [];
  for (let i = 0; i < POST_COUNT; i++) {
    const s = i % 2 === 0 ? 1 : -1;
    const base = i * 4.5;
    const col = i % 5 === 2 ? cAmber : i % 5 === 4 ? hdrColor(0.75, 0.72, 0.62) : cMint;
    postData.push({ base, s });
    caps.setColorAt(i, col);
  }
  caps.instanceColor.needsUpdate = true;
  group.add(posts, caps);

  /* skyline towers + emissive seams */
  const TOWER_COUNT = 70;
  const TOWER_PERIOD = 190;
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  const towerMat = new THREE.MeshBasicMaterial({
    color: 0x060c14,
    fog: true,
  });
  const towers = new THREE.InstancedMesh(towerGeo, towerMat, TOWER_COUNT);
  towers.frustumCulled = false;
  const towerData = [];
  for (let i = 0; i < TOWER_COUNT; i++) {
    const s = i % 2 === 0 ? 1 : -1;
    const z = s * (13 + rng() * 24);
    const w = 3.2 + rng() * 3.8;
    const d = 3.0 + rng() * 4.2;
    const h = 7 + Math.pow(rng(), 1.4) * 34;
    const base = rng() * TOWER_PERIOD;
    const ry = (rng() - 0.5) * 0.5;
    towerData.push({ base, z, w, d, h, ry, s });
  }

  const SEAM_PER_TOWER = 2;
  const seamGeo = new THREE.BoxGeometry(1, 1, 1);
  const seamMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const seams = new THREE.InstancedMesh(seamGeo, seamMat, TOWER_COUNT * SEAM_PER_TOWER);
  seams.frustumCulled = false;
  const seamData = [];
  for (let i = 0; i < TOWER_COUNT; i++) {
    const t = towerData[i];
    for (let k = 0; k < SEAM_PER_TOWER; k++) {
      const col = rng() < 0.24 ? hdrColor(0.55, 0.18, 0.04) : hdrColor(0.02, 0.25, 0.22);
      const idx = i * SEAM_PER_TOWER + k;
      seamData.push({
        base: t.base + (rng() - 0.5) * t.w * 0.66,
        z: t.z - t.s * (t.d * 0.5 + 0.08),
        w: 0.07 + rng() * 0.1,
        h: t.h * (0.22 + rng() * 0.34),
        y: t.h * (0.5 + rng() * 0.26),
      });
      seams.setColorAt(idx, col);
    }
  }
  seams.instanceColor.needsUpdate = true;
  group.add(towers, seams);

  /* holographic billboards */
  const billboardTextures = [
    drawBillboard(0),
    drawBillboard(1),
    drawBillboard(2),
    drawBillboard(3),
  ];
  const billboards = [];
  const BB_PERIOD = 64;
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x0a1018, roughness: 0.5, metalness: 0.8 });
  for (let i = 0; i < 4; i++) {
    const s = i % 2 === 0 ? 1 : -1;
    const g = new THREE.Group();
    const y = 3.25 + (i % 2) * 0.55;
    const panelMat = new THREE.MeshBasicMaterial({
      map: billboardTextures[i],
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      color: hdrColor(0.52, 0.52, 0.52),
    });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 2.0), panelMat);
    panel.position.set(0, y, 0);
    panel.rotation.y = s > 0 ? Math.PI - 0.34 : 0.34;
    g.add(panel);

    // slim support mast
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.22, y + 0.2, 0.22), poleMat);
    mast.position.set(0, (y + 0.2) / 2 - 0.4, 0.12 * s);
    g.add(mast);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.4), poleMat);
    collar.position.set(0, y - 1.72, 0.1 * s);
    g.add(collar);

    g.position.set(0, 0, s * 15.4);
    group.add(g);
    billboards.push({ group: g, base: i * 16, idx: i, panel, panelMat });
  }

  scene.add(group);

  function update(time, scroll, boost) {
    // rail lights
    for (let i = 0; i < RAIL_COUNT; i++) {
      const d = railData[i];
      const x = wrap(d.base - scroll, -85, 95);
      dummy.position.set(x, 0.165, d.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      railLights.setMatrixAt(i, dummy.matrix);
    }
    railLights.instanceMatrix.needsUpdate = true;

    // posts
    for (let i = 0; i < POST_COUNT; i++) {
      const d = postData[i];
      const x = wrap(d.base - scroll, -45, 72);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(x, 1.15, d.s * 4.95);
      dummy.updateMatrix();
      posts.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, 2.38, d.s * 4.95);
      dummy.updateMatrix();
      caps.setMatrixAt(i, dummy.matrix);
    }
    posts.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;

    // towers
    for (let i = 0; i < TOWER_COUNT; i++) {
      const t = towerData[i];
      const x = wrap(t.base - scroll, -75, 115);
      dummy.position.set(x, t.h / 2, t.z);
      dummy.rotation.set(0, t.ry, 0);
      dummy.scale.set(t.w, t.h, t.d);
      dummy.updateMatrix();
      towers.setMatrixAt(i, dummy.matrix);
    }
    towers.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < seamData.length; i++) {
      const s = seamData[i];
      const x = wrap(s.base - scroll, -75, 115);
      dummy.position.set(x, s.y, s.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(s.w, s.h, 0.1);
      dummy.updateMatrix();
      seams.setMatrixAt(i, dummy.matrix);
    }
    seams.instanceMatrix.needsUpdate = true;

    // billboards
    for (const b of billboards) {
      const x = wrap(b.base - scroll, -30, 34);
      b.group.position.x = x;
      b.panelMat.opacity = 0.24 + 0.03 * Math.sin(time * 2.2 + b.idx * 1.3) + boost * 0.04;
      b.panel.position.y = 3.25 + (b.idx % 2) * 0.55 + Math.sin(time * 0.9 + b.idx) * 0.05;
    }
  }

  return { group, update };
}

function drawBillboard(index) {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);

    const mint = '#63f5da';
    const amber = '#ff8a3a';
    const paper = '#eff5ef';
    const dim = 'rgba(239,245,239,0.62)';
    const cn = '"Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", sans-serif';
    const en = '"Bahnschrift", "DIN Alternate", "Arial Narrow", sans-serif';
    const mono = '"Cascadia Code", "Consolas", monospace';

    // frame corners + micro grid
    ctx.strokeStyle = 'rgba(239,245,239,0.28)';
    ctx.lineWidth = 2;
    const corner = (x, y, dx, dy) => {
      ctx.beginPath();
      ctx.moveTo(x + dx * 46, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + dy * 46);
      ctx.stroke();
    };
    corner(24, 24, 1, 1);
    corner(w - 24, 24, -1, 1);
    corner(24, h - 24, 1, -1);
    corner(w - 24, h - 24, -1, -1);
    ctx.strokeStyle = 'rgba(239,245,239,0.09)';
    ctx.lineWidth = 1;
    for (let x = 64; x < w - 40; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 36);
      ctx.lineTo(x, h - 36);
      ctx.stroke();
    }
    for (let y = 64; y < h - 40; y += 64) {
      ctx.beginPath();
      ctx.moveTo(36, y);
      ctx.lineTo(w - 36, y);
      ctx.stroke();
    }

    // scanlines
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);

    if (index === 0) {
      ctx.fillStyle = mint;
      ctx.font = `600 24px ${mono}`;
      ctx.fillText('NEO-AVES OUTDOOR', 62, 82);
      ctx.textAlign = 'right';
      ctx.fillStyle = dim;
      ctx.fillText('CH.07 / 2077', w - 62, 82);
      ctx.textAlign = 'left';
      ctx.shadowColor = mint;
      ctx.shadowBlur = 26;
      ctx.fillStyle = paper;
      ctx.font = `800 186px ${cn}`;
      ctx.fillText('超频夜巡', 54, 300);
      ctx.shadowBlur = 0;
      ctx.fillStyle = amber;
      ctx.fillRect(62, 338, 130, 12);
      ctx.fillStyle = dim;
      ctx.font = `600 32px ${en}`;
      ctx.fillText('EQUATORIAL LOOP · NIGHT RUN', 62, 408);
      // ticks
      ctx.fillStyle = 'rgba(239,245,239,0.5)';
      for (let i = 0; i < 22; i++) ctx.fillRect(w - 70 - i * 9, 448, i % 4 === 0 ? 4 : 2, 26);
    } else if (index === 1) {
      ctx.fillStyle = amber;
      ctx.font = `600 24px ${mono}`;
      ctx.fillText('SPECIMEN 07 — AVES CYBERNETICA', 62, 82);
      ctx.fillStyle = paper;
      ctx.shadowColor = amber;
      ctx.shadowBlur = 22;
      ctx.font = `800 172px ${en}`;
      ctx.fillText('FEARLESS', 54, 238);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = paper;
      ctx.lineWidth = 3;
      ctx.font = `800 172px ${en}`;
      ctx.strokeText('FLIGHTLESS', 54, 392);
      ctx.fillStyle = amber;
      ctx.font = `600 28px ${en}`;
      ctx.fillText('PELICAN // RIDER — MK-2077', 62, 456);
      // diagonal chevrons
      ctx.strokeStyle = amber;
      ctx.lineWidth = 5;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(w - 210 + i * 34, 110);
        ctx.lineTo(w - 170 + i * 34, 150);
        ctx.lineTo(w - 210 + i * 34, 190);
        ctx.stroke();
      }
    } else if (index === 2) {
      ctx.fillStyle = mint;
      ctx.font = `600 24px ${mono}`;
      ctx.fillText('POWER SYSTEM // FUSION POUCH', 62, 82);
      ctx.fillStyle = paper;
      ctx.shadowColor = mint;
      ctx.shadowBlur = 24;
      ctx.font = `800 178px ${cn}`;
      ctx.fillText('聚变喉囊', 54, 284);
      ctx.shadowBlur = 0;
      ctx.fillStyle = amber;
      ctx.fillRect(62, 318, 380, 10);
      ctx.fillStyle = 'rgba(239,245,239,0.22)';
      ctx.fillRect(442, 318, 420, 10);
      ctx.fillStyle = dim;
      ctx.font = `600 30px ${en}`;
      ctx.fillText('MK-II · 0.07 GJ / PEDAL', 62, 384);
      ctx.fillStyle = mint;
      ctx.font = `600 26px ${mono}`;
      ctx.fillText('STATUS: CHARGED', 62, 444);
      ctx.fillStyle = amber;
      ctx.font = `700 34px ${mono}`;
      ctx.textAlign = 'right';
      ctx.fillText('98.7%', w - 62, 444);
      ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = amber;
      ctx.font = `600 24px ${mono}`;
      ctx.fillText('ROUTE // EQUATORIAL HYPERLOOP', 62, 82);
      ctx.fillStyle = paper;
      ctx.shadowColor = mint;
      ctx.shadowBlur = 24;
      ctx.font = `800 180px ${cn}`;
      ctx.fillText('赤道环线', 54, 282);
      ctx.shadowBlur = 0;
      ctx.fillStyle = dim;
      ctx.font = `600 32px ${en}`;
      ctx.fillText('KEEP PEDALING. THE NIGHT IS LONG.', 62, 356);
      // speed bar
      ctx.fillStyle = 'rgba(239,245,239,0.18)';
      ctx.fillRect(62, 404, 700, 14);
      ctx.fillStyle = mint;
      ctx.fillRect(62, 404, 520, 14);
      ctx.fillStyle = amber;
      ctx.fillRect(590, 392, 10, 38);
      ctx.fillStyle = mint;
      ctx.font = `700 34px ${mono}`;
      ctx.textAlign = 'right';
      ctx.fillText('07 → ∞', w - 62, 462);
      ctx.textAlign = 'left';
      // chevrons pointing right
      ctx.strokeStyle = mint;
      ctx.lineWidth = 6;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(w - 250 + i * 46, 100);
        ctx.lineTo(w - 214 + i * 46, 136);
        ctx.lineTo(w - 250 + i * 46, 172);
        ctx.stroke();
      }
    }
  });
}

/* ───────────────────────── particles & holographic pad ───────────────────────── */

function createAtmosphere(scene, quality) {
  /* speed streaks */
  const STREAK_COUNT = quality.mobile ? 240 : quality.lowPower ? 320 : 460;
  const span = 72;
  const positions = new Float32Array(STREAK_COUNT * 2 * 3);
  const sides = new Float32Array(STREAK_COUNT * 2);
  const speeds = new Float32Array(STREAK_COUNT * 2);
  const colors = new Float32Array(STREAK_COUNT * 2 * 3);
  const rng = mulberry32(99127);
  const palette = [
    [0.06, 1.05, 0.9],
    [0.95, 1.0, 0.95],
    [1.35, 0.42, 0.1],
    [0.06, 1.05, 0.9],
    [0.06, 1.05, 0.9],
    [1.35, 0.42, 0.1],
  ];
  for (let i = 0; i < STREAK_COUNT; i++) {
    const x = rng() * span;
    const y = 0.15 + Math.pow(rng(), 1.25) * 7.6;
    const z = (rng() - 0.5) * 19;
    const speed = 0.7 + rng() * 0.75;
    const c = palette[Math.floor(rng() * palette.length)];
    const k = 0.5 + rng() * 0.7;
    for (let v = 0; v < 2; v++) {
      const idx = i * 2 + v;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;
      sides[idx] = v;
      speeds[idx] = speed;
      colors[idx * 3] = c[0] * k;
      colors[idx * 3 + 1] = c[1] * k;
      colors[idx * 3 + 2] = c[2] * k;
    }
  }
  const streakGeom = new THREE.BufferGeometry();
  streakGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  streakGeom.setAttribute('aSide', new THREE.BufferAttribute(sides, 1));
  streakGeom.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  streakGeom.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  const streakUniforms = {
    uTravel: { value: 0 },
    uBoost: { value: 0 },
    uTime: { value: 0 },
  };
  const streakMat = new THREE.ShaderMaterial({
    uniforms: streakUniforms,
    vertexShader: /* glsl */ `
      uniform float uTravel;
      uniform float uBoost;
      uniform float uTime;
      attribute float aSide;
      attribute float aSpeed;
      attribute vec3 aColor;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float span = 72.0;
        float headX = mod(p.x - uTravel * (0.55 + aSpeed * 0.75), span) - 24.0;
        float flicker = 1.0 + 0.25 * sin(uTime * 36.0 + p.y * 11.0) * uBoost;
        float len = (0.28 + aSpeed * 0.46) * (1.0 + uBoost * 1.9) * flicker;
        p.x = headX + aSide * len;
        float edge = smoothstep(-24.0, -13.0, headX) * (1.0 - smoothstep(35.0, 46.0, headX));
        vAlpha = (1.0 - aSide * 0.93) * edge * (0.26 + 0.32 * clamp(aSpeed - 0.7, 0.0, 1.0) + uBoost * 0.2);
        vColor = aColor;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        gl_FragColor = vec4(vColor * vAlpha, 1.0);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const streaks = new THREE.LineSegments(streakGeom, streakMat);
  streaks.frustumCulled = false;
  streaks.renderOrder = 4;
  scene.add(streaks);

  /* drifting dust motes */
  const DUST_COUNT = quality.mobile ? 60 : quality.lowPower ? 85 : 130;
  const dPos = new Float32Array(DUST_COUNT * 3);
  const dSize = new Float32Array(DUST_COUNT);
  const dColor = new Float32Array(DUST_COUNT * 3);
  const dPhase = new Float32Array(DUST_COUNT);
  for (let i = 0; i < DUST_COUNT; i++) {
    dPos[i * 3] = rng() * 40;
    dPos[i * 3 + 1] = 0.3 + rng() * 7.5;
    dPos[i * 3 + 2] = (rng() - 0.5) * 14;
    dSize[i] = 4 + rng() * 11;
    dPhase[i] = rng() * 20;
    const pick = rng();
    const c = pick < 0.45 ? [0.95, 0.42, 0.12] : pick < 0.8 ? [0.08, 0.75, 0.64] : [0.75, 0.82, 0.85];
    const k = 0.35 + rng() * 0.55;
    dColor[i * 3] = c[0] * k;
    dColor[i * 3 + 1] = c[1] * k;
    dColor[i * 3 + 2] = c[2] * k;
  }
  const dustGeom = new THREE.BufferGeometry();
  dustGeom.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dustGeom.setAttribute('aSize', new THREE.BufferAttribute(dSize, 1));
  dustGeom.setAttribute('aColor', new THREE.BufferAttribute(dColor, 3));
  dustGeom.setAttribute('aPhase', new THREE.BufferAttribute(dPhase, 1));
  const dustUniforms = {
    uTravel: { value: 0 },
    uTime: { value: 0 },
    uBoost: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
  };
  const dustMat = new THREE.ShaderMaterial({
    uniforms: dustUniforms,
    vertexShader: /* glsl */ `
      uniform float uTravel;
      uniform float uTime;
      uniform float uBoost;
      uniform float uPixelRatio;
      attribute float aSize;
      attribute vec3 aColor;
      attribute float aPhase;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.x = mod(p.x - uTravel * 0.38, 40.0) - 14.0;
        p.y += sin(uTime * 0.55 + aPhase) * 0.35;
        p.z += cos(uTime * 0.4 + aPhase * 1.3) * 0.25;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * (27.0 / max(1.2, -mv.z)), 1.0, 24.0);
        vAlpha = 0.3 + 0.3 * sin(uTime * 1.2 + aPhase * 2.0);
        vColor = aColor * (0.82 + uBoost * 0.45);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.04, d);
        a *= a;
        gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dust = new THREE.Points(dustGeom, dustMat);
  dust.frustumCulled = false;
  dust.renderOrder = 3;
  scene.add(dust);

  /* holographic scan ring on the ground under the rider */
  const padUniforms = { uTime: { value: 0 }, uBoost: { value: 0 } };
  const padMat = new THREE.ShaderMaterial({
    uniforms: padUniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uBoost;
      varying vec2 vUv;
      float ring(float r, float target, float w) {
        float a = fwidth(r) + 0.004;
        return 1.0 - smoothstep(w - a, w + a, abs(r - target));
      }
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float ang = atan(p.y, p.x);
        float mintR = ring(r, 0.82, 0.008) * 0.8;
        float dash = step(0.34, fract((ang + uTime * 0.22) * 12.566 / 2.094));
        float mintR2 = ring(r, 0.91, 0.012) * dash * 0.62;
        float ticksAng = abs(fract((ang - uTime * 0.05) * 24.0 / 6.28318 * 1.0) - 0.5);
        float ticks = smoothstep(0.44, 0.5, 1.0 - ticksAng) * 0.0;
        // angular ticks: 48 per revolution
        float seg = fract((ang + uTime * 0.05) / 6.28318 * 48.0);
        float tick = (1.0 - smoothstep(0.08, 0.16, abs(seg - 0.5))) * step(0.67, r) * step(r, 0.735);
        float sweep = pow(max(sin(ang - uTime * 1.5), 0.0), 10.0) * smoothstep(0.5, 0.82, r) * step(r, 0.84) * 0.45;
        float fade = 1.0 - smoothstep(0.9, 1.0, r);
        vec3 mint = vec3(0.07, 1.15, 0.95);
        vec3 amber = vec3(1.75, 0.52, 0.1);
        vec3 col = mint * (mintR + mintR2 + sweep) + amber * tick * 0.75;
        col *= (0.62 + uBoost * 0.75) * fade;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 6.8), padMat);
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0.02, 0.032, 0);
  pad.renderOrder = 2;
  scene.add(pad);

  return {
    streakUniforms,
    dustUniforms,
    padUniforms,
    update(time, scroll, boost) {
      streakUniforms.uTravel.value = scroll;
      streakUniforms.uBoost.value = boost;
      streakUniforms.uTime.value = time;
      dustUniforms.uTravel.value = scroll;
      dustUniforms.uTime.value = time;
      dustUniforms.uBoost.value = boost;
      padUniforms.uTime.value = time;
      padUniforms.uBoost.value = boost;
    },
  };
}

/* ───────────────────────── lights ───────────────────────── */

function createLights(scene, rig, anchors) {
  const hemi = new THREE.HemisphereLight(0x5c8ea6, 0x1a0d07, 0.32);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xe8f1ff, 1.35);
  key.position.set(5.5, 9.5, 6.5);
  key.target.position.set(0.2, 1.6, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -4.6;
  key.shadow.camera.right = 4.6;
  key.shadow.camera.top = 4.8;
  key.shadow.camera.bottom = -2.2;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 26;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);

  const rimTeal = new THREE.DirectionalLight(0x36efd9, 1.7);
  rimTeal.position.set(-6, 4.6, -5.5);
  rimTeal.target.position.set(0.1, 2.0, 0);
  scene.add(rimTeal, rimTeal.target);

  const fillWarm = new THREE.DirectionalLight(0xff8a45, 0.55);
  fillWarm.position.set(5, 3, 8);
  fillWarm.target.position.set(0.4, 2.2, 0);
  scene.add(fillWarm, fillWarm.target);

  // rider-attached accent lights
  const pouchLight = new THREE.PointLight(0xff8a3a, 4, 6.5, 2);
  pouchLight.position.set(1.45, 2.85, 0.85);
  rig.add(pouchLight);

  const coreLight = new THREE.PointLight(0x34f0d2, 5, 8, 2);
  coreLight.position.set(-0.7, 1.5, 1.35);
  rig.add(coreLight);

  const exhaustLight = new THREE.PointLight(0xff7a2a, 3.5, 5.5, 2);
  exhaustLight.position.set(-1.5, 1.6, 0);
  rig.add(exhaustLight);

  // headlight
  const headlight = new THREE.SpotLight(0xd9f1ff, 55, 24, 0.36, 0.8, 1.5);
  headlight.position.copy(anchors.headlightAnchor.position);
  const target = new THREE.Object3D();
  target.position.set(7.5, 0.2, 0);
  anchors.headlightAnchor.parent.add(target);
  headlight.target = target;
  anchors.headlightAnchor.add(headlight);

  return { hemi, key, rimTeal, fillWarm, pouchLight, coreLight, exhaustLight, headlight };
}

/* ───────────────────────── assemble ───────────────────────── */

export function createWorld(renderer, scene, rig, anchors, quality) {
  scene.fog = new THREE.FogExp2(0x040810, 0.0145);

  const envTex = createEnvironment(renderer);
  scene.environment = envTex;
  scene.environmentIntensity = 0.48;

  const sky = createSky(scene);
  const road = createRoad(scene, quality);
  const gates = createGates(scene);
  const street = createStreet(scene);
  const atmo = createAtmosphere(scene, quality);
  const lights = createLights(scene, rig, anchors);

  function update(dt, state) {
    const { time, scroll, boost } = state;
    road.uniforms.uScroll.value = scroll;
    road.uniforms.uTime.value = time;
    road.uniforms.uBoost.value = boost;
    gates.update(time, scroll, boost, state.camX);
    street.update(time, scroll, boost);
    atmo.update(time, scroll, boost);
    sky.planet.rotation.y = time * 0.012;
    lights.exhaustLight.intensity = 3 + boost * 8;
    lights.coreLight.intensity = 4.2 + Math.sin(time * 2.4) * 0.7 + boost * 2.5;
    lights.pouchLight.intensity = 3.2 + Math.sin(time * 1.8) * 0.4 + boost * 3.5;
    lights.rimTeal.intensity = 1.65 + Math.sin(time * 1.6) * 0.12 + boost * 0.6;
  }

  return { update, lights, road, sky, gates, street, atmo, envTex };
}
