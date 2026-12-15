import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { createRider } from './model.js';
import { createWorld } from './world.js';
import { EngineAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const TAU = Math.PI * 2;

function angleDelta(target, current) {
  let d = (target - current) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
function wrapAngle(a) {
  let r = (a + Math.PI) % TAU;
  if (r < 0) r += TAU;
  return r - Math.PI;
}

/* ───────────────────────── final grade shader ───────────────────────── */
const GradeShader = {
  name: 'GradeShader',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uAberration: { value: 0.0016 },
    uVignette: { value: 0.64 },
    uGrain: { value: 0.03 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uAberration;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;

    void main() {
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      float r2 = dot(c, c);
      float ab = uAberration * (0.35 + r2 * 3.2);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + c * ab).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - c * ab).b;

      // gentle split-tone: keep shadows cool, highs warm
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col * vec3(0.975, 0.995, 1.02), col * vec3(1.025, 0.998, 0.962), smoothstep(0.18, 0.9, luma));

      float vig = smoothstep(1.0, 0.22, r2 * 1.42);
      col *= mix(1.0, vig, uVignette);

      float g = fract(sin(dot(uv * vec2(1920.0, 1080.0) + fract(uTime * 0.37) * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
      col += (g - 0.5) * uGrain;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/* ───────────────────────── camera configuration ───────────────────────── */
const PIVOT = new THREE.Vector3(0.16, 1.98, 0);
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const CAM_MODES = {
  hero: { theta: 0.78, phi: 0.19, radius: 8.2, fov: 36, label: '主视角' },
  chase: { theta: -1.36, phi: 0.22, radius: 8.0, fov: 41, label: '追尾视角' },
  side: { theta: 0.1, phi: 0.1, radius: 8.6, fov: 34, label: '侧掠视角' },
  free: { theta: 0.78, phi: 0.19, radius: 8.2, fov: 36, label: '自由环绕' },
};

function fatal(message) {
  const err = $('webglError');
  const boot = $('boot');
  if (boot) boot.classList.add('is-done');
  if (err) {
    const detail = err.querySelector('[data-detail]');
    if (detail && message) detail.textContent = message;
    err.hidden = false;
    err.classList.add('is-visible');
  }
}

function init() {
  const doc = document;
  const body = doc.body;
  const canvas = $('stage');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  const mobileQuality = coarse || uaMobile || window.innerWidth < 700;

  /* ── renderer ── */
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    stencil: false,
    powerPreference: 'high-performance',
  });
  const gl = renderer.getContext();
  const dbgInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const gpuName = dbgInfo ? String(gl.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL)) : '';
  const integrated = /Intel|UHD|Iris|Mali|Adreno|PowerVR|SwiftShader|llvmpipe/i.test(gpuName);
  const lowPower = mobileQuality || integrated;
  const computeDpr = () => {
    const mobileNow = coarse || uaMobile || window.innerWidth < 700;
    return Math.min(window.devicePixelRatio || 1, mobileNow ? 1.5 : lowPower ? 0.9 : 2);
  };
  let dpr = computeDpr();
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04070c);

  const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 360);

  /* ── scene content ── */
  const rider = createRider();
  scene.add(rider.rig);

  const quality = {
    mobile: mobileQuality,
    lowPower,
    reflectW: lowPower ? 512 : 1024,
    reflectH: lowPower ? 288 : 576,
  };
  const world = createWorld(renderer, scene, rider.rig, { headlightAnchor: rider.headlightAnchor }, quality);

  /* ── post-processing ── */
  const composerTarget = new THREE.WebGLRenderTarget(2, 2, {
    type: THREE.HalfFloatType,
    samples: lowPower ? 0 : 4,
  });
  const composer = new EffectComposer(renderer, composerTarget);
  composer.setPixelRatio(dpr);
  composer.setSize(window.innerWidth, window.innerHeight);

  const renderPass = new RenderPass(scene, camera);
  const afterimagePass = new AfterimagePass(0.0);
  afterimagePass.enabled = false;
  const bloomScale = lowPower ? 0.46 : 0.72;
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.round(window.innerWidth * bloomScale), Math.round(window.innerHeight * bloomScale)),
    0.42,
    0.45,
    0.95
  );
  const rawBloomSetSize = bloomPass.setSize.bind(bloomPass);
  bloomPass.setSize = (w, h) =>
    rawBloomSetSize(Math.max(2, Math.round(w * bloomScale)), Math.max(2, Math.round(h * bloomScale)));
  const outputPass = new OutputPass();
  const gradePass = new ShaderPass(GradeShader);
  const fxaaPass = new FXAAPass();

  composer.addPass(renderPass);
  composer.addPass(afterimagePass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);
  composer.addPass(gradePass);
  if (lowPower) composer.addPass(fxaaPass);

  /* ── state ── */
  const state = {
    time: 0,
    scroll: 0,
    cruise: 0.62,
    speed: 0.62,
    boost: 0,
    boostHeld: false,
    depleted: false,
    core: 100,
    paused: false,
    velocity: 3 + 0.62 * 9.4,
    wheelRate: 3.6 + 0.62 * 4.4,
    crankRate: 2.3 + 0.62 * 3.5,
    rpm: 0,
    power: 0,
    peakPower: 0,
    odo: 12.408,
  };
  state.rpm = (state.crankRate * 60) / TAU;
  state.power = Math.round(state.rpm * (4.8 + state.speed * 8.2 + state.boost * 15.5) * 0.95);

  // rolling torque history, seeded from the current derived power
  const history = [];
  for (let i = 0; i < 46; i++) {
    const wave = 0.9 + 0.08 * Math.sin(i * 0.37) + 0.04 * Math.sin(i * 0.83 + 1.2);
    history.push(Math.round(state.power * wave + 14 * Math.sin(i * 0.21)));
  }
  history.push(state.power);
  state.peakPower = Math.round(Math.max(...history) * 1.04);

  /* ── camera controller ── */
  const cam = {
    mode: 'hero',
    theta: CAM_MODES.hero.theta,
    phi: CAM_MODES.hero.phi,
    radius: CAM_MODES.hero.radius,
    fov: CAM_MODES.hero.fov,
    tTheta: CAM_MODES.hero.theta,
    tPhi: CAM_MODES.hero.phi,
    tRadius: CAM_MODES.hero.radius,
    tFov: CAM_MODES.hero.fov,
    pointers: new Map(),
    dragging: false,
    moved: false,
    downX: 0,
    downY: 0,
    prevX: 0,
    prevY: 0,
    prevT: 0,
    pinchDist: 0,
    velTheta: 0,
    velPhi: 0,
    lastInteract: -10,
  };
  let nowSec = performance.now() / 1000;

  const camButtons = Array.from(doc.querySelectorAll('.seg-btn'));
  const toastEl = $('toast');
  let toastTimer = 0;
  function showToast(message, ms = 1700) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), ms);
  }

  function paintCamButtons() {
    for (const b of camButtons) {
      const on = b.dataset.cam === cam.mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }

  function enterFree() {
    if (cam.mode === 'free') return;
    cam.mode = 'free';
    cam.tTheta = cam.theta;
    cam.tPhi = cam.phi;
    cam.tFov = cam.fov;
    cam.tRadius = cam.radius;
    paintCamButtons();
  }

  function setCamMode(mode, opts = {}) {
    const def = CAM_MODES[mode];
    if (!def) return;
    if (mode === 'free') {
      cam.tTheta = cam.theta;
      cam.tPhi = cam.phi;
      cam.tFov = cam.fov;
      cam.tRadius = cam.radius;
    } else {
      cam.tTheta = cam.theta + angleDelta(def.theta, cam.theta);
      cam.tPhi = def.phi;
      cam.tRadius = def.radius;
      cam.tFov = def.fov;
    }
    cam.mode = mode;
    cam.velTheta = 0;
    cam.velPhi = 0;
    cam.lastInteract = nowSec;
    paintCamButtons();
    if (opts.toast !== false) showToast(`机位 · ${def.label}`);
  }

  /* pointer / wheel camera control */
  function pointerDistance() {
    const pts = Array.from(cam.pointers.values());
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (_) {
      /* ignore */
    }
    cam.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    cam.lastInteract = nowSec;
    cam.velTheta = 0;
    cam.velPhi = 0;
    if (cam.pointers.size === 1) {
      cam.dragging = true;
      cam.moved = false;
      cam.downX = e.clientX;
      cam.downY = e.clientY;
      cam.prevX = e.clientX;
      cam.prevY = e.clientY;
      cam.prevT = performance.now();
    } else if (cam.pointers.size === 2) {
      cam.dragging = false;
      cam.pinchDist = pointerDistance();
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = cam.pointers.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX;
    p.y = e.clientY;
    cam.lastInteract = nowSec;
    if (cam.pointers.size === 2) {
      const d = pointerDistance();
      if (cam.pinchDist > 0) cam.tRadius = clamp(cam.tRadius * (cam.pinchDist / Math.max(1, d)), 4.2, 14.5);
      cam.pinchDist = d;
      return;
    }
    if (!cam.dragging) return;
    const nowMs = performance.now();
    if (!cam.moved) {
      if (Math.hypot(e.clientX - cam.downX, e.clientY - cam.downY) < 4) return;
      cam.moved = true;
      cam.prevX = e.clientX;
      cam.prevY = e.clientY;
      cam.prevT = nowMs;
      enterFree();
      canvas.classList.add('is-dragging');
      return;
    }
    const dx = e.clientX - cam.prevX;
    const dy = e.clientY - cam.prevY;
    const dtMove = clamp((nowMs - cam.prevT) / 1000, 0.008, 0.06);
    cam.prevX = e.clientX;
    cam.prevY = e.clientY;
    cam.prevT = nowMs;
    const sens = 0.0052 * (window.innerWidth < 768 ? 1.2 : 1);
    cam.tTheta -= dx * sens;
    cam.tPhi = clamp(cam.tPhi + dy * sens * 0.82, -0.04, 1.06);
    cam.velTheta = clamp((-dx * sens) / dtMove, -3.2, 3.2) * 0.5;
    cam.velPhi = clamp((dy * sens * 0.82) / dtMove, -1.8, 1.8) * 0.5;
  });

  function endPointer(e) {
    if (!cam.pointers.has(e.pointerId)) return;
    cam.pointers.delete(e.pointerId);
    cam.lastInteract = nowSec;
    if (cam.pointers.size === 1) {
      const only = Array.from(cam.pointers.values())[0];
      cam.prevX = only.x;
      cam.prevY = only.y;
      cam.prevT = performance.now();
      cam.dragging = true;
      cam.pinchDist = 0;
    } else if (cam.pointers.size === 0) {
      cam.dragging = false;
      cam.moved = false;
      cam.pinchDist = 0;
      canvas.classList.remove('is-dragging');
    }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('lostpointercapture', (e) => {
    if (cam.pointers.has(e.pointerId)) endPointer(e);
  });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const factor = Math.exp(clamp(e.deltaY, -120, 120) * 0.0012);
      cam.tRadius = clamp(cam.tRadius * factor, 4.2, 14.5);
      cam.lastInteract = nowSec;
    },
    { passive: false }
  );
  canvas.addEventListener('dblclick', () => setCamMode('hero'));

  function layoutOffset() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (h <= 520 && w >= 600) return { x: 0.02, y: 0.09 };
    if (w < 768) return { x: 0.0, y: 0.035 };
    if (w < 1120) return { x: 0.07, y: 0.0 };
    if (h < 700) return { x: 0.075, y: 0.0 };
    return { x: 0.085, y: 0.0 };
  }

  const tmpF = new THREE.Vector3();
  const tmpR = new THREE.Vector3();
  const tmpAim = new THREE.Vector3();
  const tmpPos = new THREE.Vector3();

  function updateCamera(dt, time, speed, boost, snap = false) {
    const minWidthVisible = 4.95;
    if (snap) {
      // deterministic placement for frame-by-frame media capture
      cam.theta = wrapAngle(cam.tTheta);
      cam.tTheta = cam.theta;
      cam.phi = cam.tPhi;
      cam.fov = cam.tFov + speed * 1.2 + boost * 3.6;
      cam.radius = Math.max(
        cam.tRadius,
        minWidthVisible / Math.max(0.2, camera.aspect * 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2))
      );
    } else {
      // inertia after dragging
      if (!cam.dragging && cam.pointers.size === 0) {
        if (Math.abs(cam.velTheta) > 0.003 || Math.abs(cam.velPhi) > 0.003) {
          cam.tTheta += cam.velTheta * dt;
          cam.tPhi = clamp(cam.tPhi + cam.velPhi * dt, -0.04, 1.06);
          const decay = Math.exp(-dt * 3.4);
          cam.velTheta *= decay;
          cam.velPhi *= decay;
        }
        if (cam.mode === 'free' && nowSec - cam.lastInteract > 2.4 && !reduceMotion) {
          cam.tTheta += dt * 0.07;
        }
      }

      const easeK = cam.dragging ? 13 : 4.2;
      cam.theta += angleDelta(cam.tTheta, cam.theta) * (1 - Math.exp(-dt * easeK));
      cam.phi += (cam.tPhi - cam.phi) * (1 - Math.exp(-dt * easeK));
      cam.theta = wrapAngle(cam.theta);
      cam.tTheta = wrapAngle(cam.tTheta);

      const fovTarget = cam.tFov + speed * 1.2 + boost * 3.6;
      cam.fov += (fovTarget - cam.fov) * (1 - Math.exp(-dt * 4.2));

      // keep the full rider in frame on narrow viewports
      const fitRadius = Math.max(
        cam.tRadius,
        minWidthVisible / Math.max(0.2, camera.aspect * 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2))
      );
      cam.radius += (fitRadius - cam.radius) * (1 - Math.exp(-dt * 3.8));
    }

    camera.fov = cam.fov;
    const cp = Math.cos(cam.phi);
    const sp = Math.sin(cam.phi);
    tmpPos.set(
      PIVOT.x + Math.sin(cam.theta) * cp * cam.radius,
      PIVOT.y + sp * cam.radius,
      PIVOT.z + Math.cos(cam.theta) * cp * cam.radius
    );

    // subtle speed shake (frozen while paused because `time` is frozen)
    const shakeAmp = reduceMotion ? 0 : 0.003 + speed * 0.009 + boost * 0.02;
    tmpPos.x += Math.sin(time * 16.7) * Math.sin(time * 7.3 + 1.1) * shakeAmp;
    tmpPos.y += Math.sin(time * 13.1 + 0.6) * Math.sin(time * 5.7) * shakeAmp;

    tmpF.subVectors(PIVOT, tmpPos).normalize();
    tmpR.crossVectors(tmpF, WORLD_UP).normalize();

    const heightVisible = 2 * cam.radius * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const widthVisible = heightVisible * camera.aspect;
    const off = layoutOffset();
    tmpAim.copy(PIVOT);
    tmpAim.addScaledVector(tmpR, -off.x * widthVisible);
    tmpAim.addScaledVector(WORLD_UP, -off.y * heightVisible);
    tmpAim.x += Math.sin(time * 10.3 + 0.4) * shakeAmp * 0.35;
    tmpAim.y += Math.cos(time * 8.9) * shakeAmp * 0.35;

    camera.position.copy(tmpPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(tmpAim);
    if (boost > 0.001 && !reduceMotion) camera.rotateZ(Math.sin(time * 8.0) * 0.004 * boost);
    camera.updateProjectionMatrix();
  }

  /* ── HUD wiring ── */
  const ui = {
    speedVal: $('speedVal'),
    speedBar: $('speedBar'),
    cadenceVal: $('cadenceVal'),
    powerVal: $('powerVal'),
    gearVal: $('gearVal'),
    corePct: $('corePct'),
    coreFill: $('coreFill'),
    peakVal: $('peakVal'),
    odoVal: $('odoVal'),
    runState: $('runState'),
    telemetry: doc.querySelector('.telemetry'),
    boostBtn: $('boostBtn'),
    boostRingFg: $('boostRingFg'),
    speedRange: $('speedRange'),
    speedOutput: $('speedOutput'),
    torqueChart: $('torqueChart'),
    pauseBtn: $('pauseBtn'),
    soundBtn: $('soundBtn'),
    fsBtn: $('fsBtn'),
  };
  const RING_C = 2 * Math.PI * 54;
  if (ui.boostRingFg) {
    ui.boostRingFg.style.strokeDasharray = RING_C.toFixed(1);
    ui.boostRingFg.style.strokeDashoffset = '0';
  }

  // speed slider
  function paintSlider() {
    const v = Number(ui.speedRange.value);
    ui.speedRange.style.setProperty('--val', `${v}%`);
    ui.speedOutput.textContent = `${String(v).padStart(2, '0')}%`;
    ui.speedRange.setAttribute('aria-valuetext', `巡航速度 ${v}%`);
  }
  ui.speedRange.addEventListener('input', () => {
    state.cruise = Number(ui.speedRange.value) / 100;
    paintSlider();
  });
  paintSlider();

  // camera buttons
  camButtons.forEach((b) => {
    b.addEventListener('click', () => setCamMode(b.dataset.cam));
  });

  // pause / sound / fullscreen / hud
  function togglePause(force) {
    state.paused = typeof force === 'boolean' ? force : !state.paused;
    body.classList.toggle('is-paused', state.paused);
    ui.pauseBtn.setAttribute('aria-pressed', String(state.paused));
    ui.pauseBtn.setAttribute('aria-label', state.paused ? '继续动态' : '暂停动态');
    ui.telemetry.classList.toggle('is-paused', state.paused);
    updateRunState();
    showToast(state.paused ? '动态已暂停 · 仍可拖拽观察' : '动态继续 · 夜巡重启');
  }

  function updateRunState() {
    if (!ui.runState) return;
    const label = state.paused ? 'PAUSED' : state.boost > 0.45 ? 'HYPER' : 'RUN';
    if (ui.runState.textContent !== label) ui.runState.textContent = label;
  }

  ui.pauseBtn.addEventListener('click', () => togglePause());

  const audio = new EngineAudio();
  async function toggleSound() {
    const on = await audio.toggle();
    ui.soundBtn.setAttribute('aria-pressed', String(on));
    ui.soundBtn.setAttribute('aria-label', on ? '关闭声场' : '开启声场');
    ui.soundBtn.classList.toggle('is-on', on);
    if (!on && !audio.ctx) showToast('当前环境不支持音频');
    else showToast(on ? '声场已开启 · ENGINE AUDIO ON' : '声场已关闭');
  }
  ui.soundBtn.addEventListener('click', toggleSound);

  function toggleFullscreen() {
    const el = doc.documentElement;
    if (!doc.fullscreenElement) {
      if (el.requestFullscreen) el.requestFullscreen().catch(() => showToast('无法进入全屏模式'));
    } else if (doc.exitFullscreen) {
      doc.exitFullscreen().catch(() => {});
    }
  }
  ui.fsBtn.addEventListener('click', toggleFullscreen);
  doc.addEventListener('fullscreenchange', () => {
    ui.fsBtn.classList.toggle('is-on', !!doc.fullscreenElement);
    ui.fsBtn.setAttribute('aria-label', doc.fullscreenElement ? '退出全屏' : '全屏');
  });

  function toggleHud(force) {
    const hide = typeof force === 'boolean' ? force : !body.classList.contains('hud-hidden');
    body.classList.toggle('hud-hidden', hide);
    const ret = $('hudReturn');
    if (ret) ret.classList.toggle('is-visible', hide);
    if (hide) showToast('界面已隐藏 · 按 H 恢复', 1500);
  }
  const retBtn = $('hudReturn');
  if (retBtn) retBtn.addEventListener('click', () => toggleHud(false));
  const brandLink = $('brandLink');
  if (brandLink) {
    brandLink.addEventListener('click', (e) => {
      e.preventDefault();
      setCamMode('hero');
    });
  }

  // boost control: hold button / Space
  const boostSources = new Set();
  let boostToastLock = false;
  let boostPressAt = 0;
  let burstTimer = 0;

  function syncBoostHeld() {
    state.boostHeld = boostSources.size > 0;
  }
  function triggerBurst() {
    if (boostSources.has('burst') || state.paused) return;
    boostSources.add('burst');
    syncBoostHeld();
    clearTimeout(burstTimer);
    burstTimer = setTimeout(() => {
      boostSources.delete('burst');
      syncBoostHeld();
    }, 1500);
    showToast('氮气注入 · HYPERDRIVE', 1200);
  }
  function startBoost(source) {
    if (state.paused) {
      showToast('已暂停 · 先按 P 继续');
      return;
    }
    if (source !== 'burst') boostPressAt = performance.now();
    if (state.core < 1 && !state.boostHeld) {
      showToast('聚变核心充能中…');
    } else if (!state.boostHeld) {
      showToast('氮气注入 · HYPERDRIVE', 1200);
    }
    boostSources.add(source);
    syncBoostHeld();
  }
  function releaseBoost(source) {
    const wasHeld = boostSources.has(source);
    boostSources.delete(source);
    syncBoostHeld();
    boostToastLock = false;
    // a quick tap becomes a 1.5s afterburner burst; holding sustains as long as the key / pointer is down
    if (wasHeld && source !== 'burst' && source !== 'debug' && !state.paused) {
      if (performance.now() - boostPressAt < 260 && state.core > 6 && !boostSources.has('burst')) triggerBurst();
    }
  }

  ui.boostBtn.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try {
      ui.boostBtn.setPointerCapture(e.pointerId);
    } catch (_) {
      /* ignore */
    }
    ui.boostBtn.classList.add('is-pressed');
    startBoost('pointer');
  });
  const endBoostPointer = (e) => {
    ui.boostBtn.classList.remove('is-pressed');
    releaseBoost('pointer');
  };
  ui.boostBtn.addEventListener('pointerup', endBoostPointer);
  ui.boostBtn.addEventListener('pointercancel', endBoostPointer);
  ui.boostBtn.addEventListener('lostpointercapture', endBoostPointer);
  ui.boostBtn.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) startBoost('btnkey');
    }
  });
  ui.boostBtn.addEventListener('keyup', (e) => {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      e.stopPropagation();
      releaseBoost('btnkey');
    }
  });
  ui.boostBtn.addEventListener('blur', () => releaseBoost('btnkey'));

  let spaceSource = false;
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName ? e.target.tagName : '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (typing) {
      if (e.code === 'Escape') e.target.blur();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    switch (e.code) {
      case 'Digit1':
        setCamMode('hero');
        break;
      case 'Digit2':
        setCamMode('chase');
        break;
      case 'Digit3':
        setCamMode('side');
        break;
      case 'Digit4':
        setCamMode('free');
        break;
      case 'Space':
        e.preventDefault();
        if (!e.repeat && !spaceSource) {
          spaceSource = true;
          startBoost('space');
        }
        break;
      case 'KeyP':
        togglePause();
        break;
      case 'KeyS':
        toggleSound();
        break;
      case 'KeyF':
        toggleFullscreen();
        break;
      case 'KeyH':
        if (!e.repeat) toggleHud();
        break;
      case 'Escape':
        if (body.classList.contains('hud-hidden')) toggleHud(false);
        break;
      default:
        break;
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' && spaceSource) {
      spaceSource = false;
      releaseBoost('space');
    }
  });
  window.addEventListener('blur', () => {
    if (spaceSource) {
      spaceSource = false;
      releaseBoost('space');
    }
    releaseBoost('pointer');
    releaseBoost('btnkey');
    ui.boostBtn.classList.remove('is-pressed');
  });

  /* ── chart ── */
  const chartCtx = ui.torqueChart.getContext('2d');
  function drawChart() {
    const w = 320;
    const h = 72;
    chartCtx.setTransform(2, 0, 0, 2, 0, 0);
    chartCtx.clearRect(0, 0, w, h);
    chartCtx.strokeStyle = 'rgba(232,244,238,0.10)';
    chartCtx.lineWidth = 1;
    chartCtx.beginPath();
    chartCtx.moveTo(0, 36.5);
    chartCtx.lineTo(w, 36.5);
    chartCtx.stroke();
    for (let i = 1; i < 6; i++) {
      const x = Math.round((i * w) / 6) + 0.5;
      chartCtx.beginPath();
      chartCtx.moveTo(x, 2);
      chartCtx.lineTo(x, h - 2);
      chartCtx.stroke();
    }
    const max = Math.max(1500, state.peakPower * 1.14);
    const n = history.length;
    const pts = history.map((v, i) => [(i / (n - 1)) * w, h - 8 - clamp(v / max, 0, 1) * (h - 18)]);
    const grad = chartCtx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255,122,42,0.34)');
    grad.addColorStop(1, 'rgba(255,122,42,0)');
    chartCtx.beginPath();
    chartCtx.moveTo(0, h);
    for (const p of pts) chartCtx.lineTo(p[0], p[1]);
    chartCtx.lineTo(w, h);
    chartCtx.closePath();
    chartCtx.fillStyle = grad;
    chartCtx.fill();

    chartCtx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) chartCtx.moveTo(pts[i][0], pts[i][1]);
      else chartCtx.lineTo(pts[i][0], pts[i][1]);
    }
    chartCtx.strokeStyle = '#ff8a3a';
    chartCtx.lineWidth = 1.8;
    chartCtx.lineJoin = 'round';
    chartCtx.stroke();

    const last = pts[pts.length - 1];
    chartCtx.fillStyle = '#ffe1bd';
    chartCtx.beginPath();
    chartCtx.arc(last[0] - 2, last[1], 2.6, 0, TAU);
    chartCtx.fill();
  }

  /* ── HUD refresh ── */
  let hudAccum = 0;
  let chartAccum = 0;
  function paintTelemetry() {
    const kmh = Math.round(state.velocity * 12.6);
    const gear = clamp(Math.ceil((0.08 + state.speed * 0.74 + state.boost * 0.3) * 7), 1, 7);
    ui.speedVal.textContent = String(kmh).padStart(3, '0');
    ui.cadenceVal.textContent = String(Math.round(state.rpm)).padStart(3, '0');
    ui.powerVal.textContent = String(state.power);
    ui.gearVal.textContent = String(gear).padStart(2, '0');
    ui.peakVal.textContent = String(state.peakPower);
    ui.odoVal.textContent = state.odo.toFixed(3);
    ui.corePct.textContent = `${Math.round(state.core)}%`;
    ui.coreFill.style.width = `${state.core.toFixed(1)}%`;
    ui.speedBar.style.width = `${clamp((kmh / 360) * 100, 0, 100).toFixed(1)}%`;
    ui.boostRingFg.style.strokeDashoffset = (RING_C * (1 - state.core / 100)).toFixed(1);
    ui.boostBtn.classList.toggle('is-boosting', state.boost > 0.25);
    ui.boostBtn.classList.toggle('is-empty', state.core < 1);
    ui.telemetry.classList.toggle('is-hyper', state.boost > 0.45);
    updateRunState();
  }
  function refreshHud(dt) {
    hudAccum += dt;
    chartAccum += dt;
    if (hudAccum >= 0.075) {
      hudAccum = 0;
      paintTelemetry();
    }
    if (chartAccum >= 0.11) {
      chartAccum = 0;
      history.push(state.power);
      if (history.length > 48) history.shift();
      drawChart();
    }
  }

  /* ── resize ── */
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    viewW = w;
    viewH = h;
    dpr = computeDpr();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    world.atmo.dustUniforms.uPixelRatio.value = dpr;
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 120));

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    fatal('图形上下文已丢失，请刷新页面重新进入环线。');
  });

  /* ── boot reveal ── */
  const bootEl = $('boot');
  function beginBootReveal() {
    if (!bootEl) {
      body.classList.add('is-ready');
      return;
    }
    const fill = $('bootFill');
    const pct = $('bootPct');
    const msg = $('bootMsg');
    const duration = reduceMotion ? 220 : 900;
    const start = performance.now();
    const stages = [
      [0, '校准聚变喉囊…'],
      [28, '接入光轮传动…'],
      [55, '点亮赤道环线…'],
      [82, '夜巡系统就绪'],
    ];
    function tick(now) {
      const t = clamp((now - start) / duration, 0, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(eased * 100);
      if (fill) fill.style.transform = `scaleX(${eased.toFixed(4)})`;
      if (pct) pct.textContent = `${String(val).padStart(2, '0')}%`;
      if (msg) {
        for (const [th, text] of stages) if (val >= th) msg.textContent = text;
      }
      if (t < 1) {
        requestAnimationFrame(tick);
      } else {
        bootEl.classList.add('is-done');
        body.classList.add('is-ready');
        setTimeout(() => {
          bootEl.setAttribute('aria-hidden', 'true');
        }, 800);
      }
    }
    requestAnimationFrame(tick);
  }

  /* ── main loop ── */
  let lastNow = performance.now();
  let bootStarted = false;
  let afterimageWarm = 0;
  let captureActive = false;
  let captureStep = 1 / 20;

  function applyPost() {
    // grade / post: motion trails only while boosting, so the pass costs nothing at cruise
    const wantAfterimage = state.boost > 0.015;
    if (wantAfterimage && !afterimagePass.enabled) {
      afterimagePass.enabled = true;
      afterimageWarm = 1;
    } else if (!wantAfterimage && afterimagePass.enabled) {
      afterimagePass.enabled = false;
    }
    afterimagePass.uniforms.damp.value = afterimageWarm > 0 ? 0 : clamp(state.boost * 0.26, 0, 0.4);
    if (afterimageWarm > 0) afterimageWarm--;
    bloomPass.strength = 0.41 + state.speed * 0.05 + state.boost * 0.05;
    gradePass.uniforms.uTime.value = state.time;
    gradePass.uniforms.uAberration.value = 0.0014 + state.speed * 0.0006 + state.boost * 0.0042;
  }

  // Deterministic frame-by-frame capture for docs / GIF rendering. While active, the live loop stops
  // advancing time so a screenshot taken right after this call matches the requested frame exactly.
  function captureFrame(spec) {
    captureActive = true;
    captureStep = spec.step || 1 / 20;
    state.time = spec.time;
    state.scroll = spec.scroll;
    state.speed = spec.speed;
    state.cruise = spec.cruise ?? spec.speed;
    state.boost = spec.boost;
    state.boostHeld = !!spec.boostHeld;
    state.core = spec.core;
    state.velocity = 3.0 + state.speed * 9.4 + state.boost * 12.5;
    state.crankRate = 2.3 + state.speed * 3.5 + state.boost * 3.55;
    state.wheelRate = 3.6 + state.speed * 4.4 + state.boost * 4.7;
    state.rpm = (state.crankRate * 60) / TAU;
    state.power = Math.round(state.rpm * (4.8 + state.speed * 8.2 + state.boost * 15.5) * 0.95);
    if (state.power > state.peakPower) state.peakPower = state.power;
    if (typeof spec.odo === 'number') state.odo = spec.odo;
    state.paused = false;

    cam.mode = spec.cam.mode || cam.mode;
    cam.tTheta = spec.cam.theta;
    cam.tPhi = spec.cam.phi;
    cam.tRadius = spec.cam.radius;
    cam.tFov = spec.cam.fov;
    cam.dragging = false;
    cam.pointers.clear();
    cam.velTheta = 0;
    cam.velPhi = 0;
    paintCamButtons();

    updateCamera(0, state.time, state.speed, state.boost, true);
    rider.update(captureStep, {
      time: state.time,
      speed: state.speed,
      boost: state.boost,
      velocity: state.velocity,
      wheelRate: state.wheelRate,
      crankRate: state.crankRate,
    });
    world.update(0, {
      time: state.time,
      scroll: state.scroll,
      boost: state.boost,
      speed: state.speed,
      camX: camera.position.x,
    });

    if (spec.toast) {
      toastEl.textContent = spec.toast;
      toastEl.classList.add('is-visible');
    } else {
      toastEl.classList.remove('is-visible');
    }
    history.push(state.power);
    if (history.length > 48) history.shift();
    drawChart();
    paintTelemetry();
    applyPost();
    renderer.shadowMap.needsUpdate = true;
    composer.render();
  }

  function endCapture() {
    captureActive = false;
    lastNow = performance.now();
    toastEl.classList.remove('is-visible');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    nowSec = now / 1000;
    if (viewW !== window.innerWidth || viewH !== window.innerHeight) onResize();
    if (captureActive) {
      applyPost();
      composer.render();
      return;
    }
    const rawDt = clamp((now - lastNow) / 1000, 0.0001, 0.05);
    lastNow = now;
    const dtSim = state.paused ? 0 : rawDt;

    if (dtSim > 0) {
      state.time += dtSim * (0.85 + 0.25 * state.speed + 0.35 * state.boost);
      state.speed += (state.cruise - state.speed) * (1 - Math.exp(-dtSim * 3.2));

      // boost resource loop
      if (state.boostHeld && state.core <= 0.001) state.depleted = true;
      if (!state.boostHeld) state.depleted = false;
      const wantBoost = state.boostHeld && !state.depleted && state.core > 0.5;
      if (wantBoost) {
        state.core = Math.max(0, state.core - 26 * dtSim);
        if (state.core <= 0.001 && !boostToastLock) {
          boostToastLock = true;
          showToast('核心过载 · 松开按键充能', 1600);
        }
      } else {
        state.core = Math.min(100, state.core + 12.5 * dtSim);
      }
      const boostTarget = wantBoost ? 1 : 0;
      state.boost += (boostTarget - state.boost) * (1 - Math.exp(-dtSim * (boostTarget > state.boost ? 7.5 : 3.2)));
      if (state.boost < 0.002) state.boost = 0;

      const velocity = 3.0 + state.speed * 9.4 + state.boost * 12.5;
      state.velocity = velocity;
      state.scroll += velocity * dtSim;
      state.crankRate = 2.3 + state.speed * 3.5 + state.boost * 3.55;
      state.wheelRate = 3.6 + state.speed * 4.4 + state.boost * 4.7;
      state.rpm = (state.crankRate * 60) / TAU;
      state.power = Math.round(state.rpm * (4.8 + state.speed * 8.2 + state.boost * 15.5) * 0.95);
      if (state.power > state.peakPower) state.peakPower = state.power;
      state.odo += velocity * 0.0035 * dtSim;

      rider.update(dtSim, {
        time: state.time,
        speed: state.speed,
        boost: state.boost,
        velocity,
        wheelRate: state.wheelRate,
        crankRate: state.crankRate,
      });
      world.update(dtSim, {
        time: state.time,
        scroll: state.scroll,
        boost: state.boost,
        speed: state.speed,
        camX: camera.position.x,
        camY: camera.position.y,
        camZ: camera.position.z,
      });
    }

    updateCamera(rawDt, state.time, state.speed, state.boost);

    applyPost();

    audio.update(state.speed, state.boost, state.paused);

    if (!state.paused) renderer.shadowMap.needsUpdate = true;
    composer.render();
    refreshHud(rawDt);

    if (!bootStarted) {
      bootStarted = true;
      beginBootReveal();
    }
  }

  // exposed for tests / curious minds
  window.__pelican = {
    state,
    cam,
    debug: { renderer, scene, camera, composer, world, rider, bloomPass, afterimagePass, gradePass, fxaaPass, gpuName, lowPower },
    setCamMode,
    togglePause,
    startBoost: (source = 'debug') => startBoost(source),
    releaseBoost: (source = 'debug') => releaseBoost(source),
    captureFrame,
    endCapture,
    setCruise: (v) => {
      ui.speedRange.value = String(Math.round(clamp(v, 0, 1) * 100));
      state.cruise = clamp(v, 0, 1);
      paintSlider();
    },
  };

  requestAnimationFrame((now) => {
    lastNow = now;
    frame(now);
  });
}

try {
  init();
} catch (err) {
  console.error(err);
  window.__pelicanError = err && err.stack ? err.stack : String(err);
  fatal(err && err.message ? `初始化失败：${err.message}` : '初始化失败，请刷新页面重试。');
}
