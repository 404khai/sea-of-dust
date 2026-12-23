import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeContactPass, makeDofPass } from './engine/post.js';
import { markCavity } from './engine/grime.js';
import * as M from './engine/mat.js';
import { rng, GRIME } from './engine/mat.js';
import { DESIGNS } from './designs/index.js';

const params = new URLSearchParams(location.search);
const num = (k, d) => (params.has(k) ? Number(params.get(k)) : d);
const flag = (k, d) => (params.has(k) ? params.get(k) !== '0' : d);
const MANUAL = flag('manual', false);
if (!flag('grime', true)) { GRIME.edgeWear.value = 0; GRIME.dustAmount.value = 0; }
const DT = 1 / 60;

const MODES = ['studio', 'atmosphere', 'clay'];
const OPTICS = ['day', 'tv', 'flir'];
let mode = MODES.includes(params.get('mode')) ? params.get('mode') : 'studio';
let optics = OPTICS.includes(params.get('optics')) ? params.get('optics') : 'day';
// Deep links accept the unit code as well as the file id, so ?mech=salt-ox and ?mech=SK-12 both land.
const MECH_ALIAS = { 'salt-ox': 'saltox', saltox: 'saltox', 'st-07': 'barchan', barchan: 'barchan', 'cr-09': 'carrion', carrion: 'carrion' };
const wantMech = MECH_ALIAS[String(params.get('mech') || '').trim().toLowerCase()] ?? params.get('mech');
const wanted = DESIGNS.findIndex((d) => d.id === wantMech || (d.code || '').toLowerCase() === String(wantMech || '').toLowerCase());
let designIndex = wanted < 0 ? 0 : wanted;

// ---------------------------------------------------------------- renderer & look-dev
const canvas = document.getElementById('view');
// A browser without WebGL2 would otherwise leave a silent black rectangle: say so instead, and let the
// boot guard in index.html show the fallback poster.
if (!document.createElement('canvas').getContext('webgl2')) {
  throw new Error('This browser did not provide a WebGL2 context, so the workshop cannot draw.');
}
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, MANUAL ? 1 : 1.75));
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 0.98;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 4000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.06;

const SUN = new THREE.Vector3(0.66, 0.56, 0.5).normalize();
function skyMat() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: SUN }, zenith: { value: new THREE.Color(0x2f5f92) }, horizon: { value: new THREE.Color(0xe8d6b4) }, ground: { value: new THREE.Color(0x8d6b4a) }, sun: { value: new THREE.Color(0xfff2d6) } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 sunDir, zenith, horizon, ground, sun; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); float h = d.y;
        vec3 c = h > 0.0 ? mix(horizon, zenith, pow(clamp(h,0.0,1.0), 0.42)) : mix(horizon, ground, pow(clamp(-h*2.2,0.0,1.0),0.8));
        float s = max(dot(d, sunDir), 0.0);
        c += sun * (pow(s, 1200.0) * 40.0 + pow(s, 10.0) * 0.32 + pow(s, 2.5) * 0.10);
        gl_FragColor = vec4(c, 1.0); }`,
  });
}
const sky = new THREE.Mesh(new THREE.SphereGeometry(2200, 40, 20), skyMat());
const skyU = sky.material.uniforms;
sky.renderOrder = -2;
scene.add(sky);
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(100, 40, 20), skyMat()));
  scene.environment = pmrem.fromScene(env, 0.03).texture;
  scene.environmentIntensity = 0.5;
  pmrem.dispose();
}

const hemi = new THREE.HemisphereLight(0x9fb6d4, 0x6b5137, 0.2);
const sun = new THREE.DirectionalLight(0xfff0d4, 3.3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 90 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.025;
sun.shadow.radius = 2;
const fill = new THREE.DirectionalLight(0x8fa8cc, 0.45);
fill.position.set(-26, 7, 22);
const rim = new THREE.DirectionalLight(0xffb877, 1.25);
rim.position.set(-22, 9, -18);
const kick = new THREE.DirectionalLight(0xffd9a8, 0.35);
kick.position.set(12, -4, -18);
const practical = new THREE.PointLight(0xffb35c, 0, 8, 2);
scene.add(hemi, sun, sun.target, fill, rim, kick, practical);

let composer = null, gtao = null, contact = null, dof = null, grade = null;
const FX = flag('fx', true);
if (FX) {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  gtao = new GTAOPass(scene, camera, 1, 1);
  gtao.updateGtaoMaterial({ radius: 1.1, distanceExponent: 1.5, thickness: 1.0, scale: 1.2, samples: 20, distanceFallOff: 1, screenSpaceRadius: false });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, rings: 2, samples: 16 });
  gtao.blendIntensity = 1.25;
  composer.addPass(gtao);
  contact = makeContactPass(() => gtao.depthTexture, () => gtao.normalTexture);
  contact.enabled = flag('contact', true);
  composer.addPass(contact);
  dof = makeDofPass(() => gtao.depthTexture);
  dof.enabled = flag('dof', false);
  composer.addPass(dof);
  grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, mode: { value: 0 }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform int mode; uniform vec2 res; uniform float time; varying vec2 vUv;
      vec3 tv(vec3 c){ float l = dot(c, vec3(0.299,0.587,0.114)); c = mix(vec3(l), c, 0.25); return pow(c, vec3(1.18)) * 1.06; }
      vec3 flir(vec3 c){ float l = dot(c, vec3(0.299,0.587,0.114));
        vec3 k = vec3(0.02,0.05,0.12) + vec3(0.9,0.85,0.7)*pow(l,1.15) + vec3(0.9,0.35,0.05)*smoothstep(0.55,1.0,l);
        return k; }
      void main(){ vec4 c = texture2D(tDiffuse, vUv);
        if (mode == 1) c.rgb = tv(c.rgb);
        if (mode == 2) c.rgb = flir(c.rgb);
        // scanlines + vignette only in optics modes, restrained
        if (mode > 0) { float s = 0.985 + 0.015 * sin(vUv.y * res.y * 1.6); c.rgb *= s; c.rgb *= 1.0 - 0.25 * pow(length(vUv - 0.5) * 1.25, 2.4); }
        gl_FragColor = c; }`,
  });
  composer.addPass(grade);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.5, 1.05));
  composer.addPass(new OutputPass());
}

// ---------------------------------------------------------------- ground: concrete pad / desert pan
function concreteTexture(seed = 4) {
  const S = 1024;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); const r = rng(seed);
  g.fillStyle = '#6e6a63'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 420; i++) {
    const x = r() * S, y = r() * S, rad = 6 + r() * 90;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    const v = 90 + r() * 46 | 0;
    grd.addColorStop(0, `rgba(${v},${v - 3},${v - 8},0.35)`); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 90; i++) {
    const x = r() * S, y = r() * S;
    g.strokeStyle = `rgba(40,38,34,${0.12 + r() * 0.25})`; g.lineWidth = 0.6 + r() * 1.6;
    g.beginPath(); g.moveTo(x, y);
    let cx = x, cy = y;
    for (let k = 0; k < 6; k++) { cx += (r() - 0.5) * 90; cy += (r() - 0.5) * 90; g.lineTo(cx, cy); }
    g.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const x = r() * S, y = r() * S, rad = 10 + r() * 60;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, 'rgba(28,24,20,0.4)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function sandTexture(seed = 8) {
  const S = 1024;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); const r = rng(seed);
  g.fillStyle = '#c9a877'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) {
    const x = r() * S, y = r() * S, rad = 20 + r() * 120;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, r() > 0.5 ? 'rgba(232,206,166,0.22)' : 'rgba(150,112,74,0.18)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // wind ripples
  for (let y = 0; y < S; y += 3) {
    const w = Math.sin(y * 0.11) * 6 + Math.sin(y * 0.031) * 12;
    g.strokeStyle = `rgba(255,240,210,${0.02 + 0.02 * Math.sin(y * 0.05)})`;
    g.beginPath();
    for (let x = 0; x < S; x += 8) g.lineTo(x, y + Math.sin(x * 0.05) * 3 + w);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 14); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const groundGeo = new THREE.PlaneGeometry(220, 220, 1, 1);
groundGeo.rotateX(-Math.PI / 2);
const groundMatConcrete = new THREE.MeshStandardMaterial({ map: concreteTexture(), color: 0x4a443d, roughness: 0.88, metalness: 0.05, envMapIntensity: 0.35 });
const groundMatSand = new THREE.MeshStandardMaterial({ map: sandTexture(), color: 0xd9bd92, roughness: 0.96, metalness: 0, envMapIntensity: 0.5 });
const ground = new THREE.Mesh(groundGeo, groundMatConcrete);
ground.receiveShadow = true;
scene.add(ground);

// painted hazard circle + tie-down padeyes on the studio pad
const padPaint = new THREE.Group();
{
  const ring = new THREE.Mesh(new THREE.RingGeometry(5.1, 5.35, 96), new THREE.MeshStandardMaterial({ color: 0xc8a12c, roughness: 0.8, metalness: 0.05, transparent: true, opacity: 0.55 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.006; ring.receiveShadow = true;
  padPaint.add(ring);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.22), new THREE.MeshStandardMaterial({ color: 0xc8a12c, roughness: 0.85, transparent: true, opacity: 0.4 }));
    mark.rotation.x = -Math.PI / 2; mark.rotation.z = -a;
    mark.position.set(Math.cos(a) * 6.4, 0.006, Math.sin(a) * 6.4);
    padPaint.add(mark);
  }
}
scene.add(padPaint);

// desert haze for atmosphere mode
const fog = new THREE.FogExp2(0xd9c3a0, 0.004);
scene.fog = fog;

// dust motes drifting through the beams
const dust = (() => {
  const N = 900;
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(N * 3), s = new Float32Array(N), ph = new Float32Array(N);
  const r = rng(17);
  for (let i = 0; i < N; i++) {
    p[i * 3] = (r() - 0.5) * 30; p[i * 3 + 1] = r() * 9; p[i * 3 + 2] = (r() - 0.5) * 30;
    s[i] = 0.4 + r(); ph[i] = r() * 100;
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('aScale', new THREE.BufferAttribute(s, 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { sunDir: { value: SUN }, t: { value: 0 }, amount: { value: 0 } },
    vertexShader: `attribute float aScale; attribute float aPhase; uniform float t; varying float vA;
      void main(){ vec3 p = position;
        p.x += sin(t*0.25 + aPhase)*0.8; p.y += sin(t*0.17 + aPhase*1.7)*0.5; p.z += cos(t*0.21 + aPhase)*0.7;
        vec4 mv = modelViewMatrix * vec4(p,1.0);
        gl_PointSize = aScale * 26.0 / -mv.z; gl_Position = projectionMatrix * mv; vA = aScale; }`,
    fragmentShader: `varying float vA; uniform float amount;
      void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)); gl_FragColor = vec4(vec3(1.0,0.93,0.8)*a*0.35*amount, a*amount); }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  return pts;
})();
scene.add(dust);

// ---------------------------------------------------------------- design loading
let current = null;
let poseName = 'idle';
const telemetry = { jsErrors: 0, networkErrors: 0, builds: 0 };

function setMode(next) {
  mode = next;
  const atm = mode === 'atmosphere';
  // studio: a dark cyc wall so the enamel does the talking; atmosphere: the Sea of Dust pan
  skyU.zenith.value.set(atm ? 0x2f5f92 : 0x0e1013);
  skyU.horizon.value.set(atm ? 0xe8d6b4 : 0x2b2c2e);
  skyU.ground.value.set(atm ? 0x8d6b4a : 0x101112);
  skyU.sun.value.set(atm ? 0xfff2d6 : 0x6a5a44);
  scene.fog = atm ? fog : null;
  ground.material = atm ? groundMatSand : groundMatConcrete;
  padPaint.visible = !atm;
  sky.visible = !atm || true;
  hemi.intensity = atm ? 0.3 : 0.16;
  sun.color.set(atm ? 0xffd9a0 : 0xfff0d4);
  sun.intensity = atm ? 2.9 : 3.0;
  rim.intensity = atm ? 2.0 : 3.4;
  scene.background = null;
  dust.material.uniforms.amount.value = atm ? 1 : 0.35;
  scene.environmentIntensity = atm ? 0.5 : 0.55;
  applyOptics();
  syncUI();
}

function applyOptics() {
  if (grade) grade.uniforms.mode.value = optics === 'tv' ? 1 : optics === 'flir' ? 2 : 0;
}

function buildDesign(d) {
  const root = new THREE.Group();
  M.beginBuild();
  const built = d.build({ mode });
  root.add(built.root);
  markCavity(root);
  return { root, built, d };
}

function loadDesign(i) {
  designIndex = ((i % DESIGNS.length) + DESIGNS.length) % DESIGNS.length;
  if (current) {
    scene.remove(current.root);
    disposeTree(current.root);
    current = null;
  }
  const d = DESIGNS[designIndex];
  current = buildDesign(d);
  current.start = clock;
  scene.add(current.root);
  M.releaseOldTextures();
  poseName = flag('pose') ? params.get('pose') : 'idle';
  if (!(current.built.poses || []).includes(poseName)) poseName = 'idle';
  current.built.setPose?.(poseName);
  frameCamera(params.get('view') || 'hero');
  params.set('mech', d.id);
  history.replaceState(null, '', `?mech=${d.id}${params.get('manual') ? '&manual=1' : ''}`);
  syncUI();
}

function frameCamera(which = 'hero') {
  const d = DESIGNS[designIndex];
  const v = { ...((which === 'close' ? d.closeup : d.view) || d.view) };
  // Auto-frame: the camera distance comes from the model's own bounding box so nothing is ever cut
  // off, and a design only has to declare an angle and where the mass sits.
  const box = new THREE.Box3().setFromObject(current.root);
  const size = box.getSize(new THREE.Vector3());
  const mid = box.getCenter(new THREE.Vector3());
  if (!v.target) v.target = [mid.x, mid.y, mid.z];
  const fov = v.fov ?? 30;
  const t = new THREE.Vector3(...v.target);
  const az = THREE.MathUtils.degToRad(v.az), el = THREE.MathUtils.degToRad(v.el);
  // Fit every corner of the box inside the frustum along the chosen view axis. A bounding sphere
  // is wrong for anything tall and thin — it frames the diagonal, so a 8 m walker loses its feet.
  if (v.dist == null) {
    const tanV = Math.tan(THREE.MathUtils.degToRad(fov) * 0.5);
    const tanH = tanV * (canvas.clientWidth / Math.max(1, canvas.clientHeight));
    const fwd = new THREE.Vector3(-Math.cos(el) * Math.sin(az), -Math.sin(el), -Math.cos(el) * Math.cos(az));
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
    const o = new THREE.Vector3();
    let dist = 0;
    for (let i = 0; i < 8; i++) {
      o.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(t);
      const along = o.dot(fwd);
      dist = Math.max(dist, along + Math.abs(o.dot(up)) / tanV, along + Math.abs(o.dot(right)) / tanH);
    }
    v.dist = which === 'close' ? dist * 0.54 : dist * 1.02;
  }
  camera.position.set(t.x + Math.cos(el) * Math.sin(az) * v.dist, t.y + Math.sin(el) * v.dist, t.z + Math.cos(el) * Math.cos(az) * v.dist);
  camera.fov = v.fov ?? 30;
  camera.updateProjectionMatrix();
  controls.target.copy(t);
  controls.minDistance = v.dist * 0.25;
  controls.maxDistance = v.dist * 3.2;
  controls.update();
  sun.target.position.copy(t);
  sun.position.copy(t).add(SUN.clone().multiplyScalar(38));
  sun.shadow.camera.left = -v.dist * 0.42; sun.shadow.camera.right = v.dist * 0.42;
  sun.shadow.camera.top = v.dist * 0.42; sun.shadow.camera.bottom = -v.dist * 0.42;
  sun.shadow.camera.updateProjectionMatrix();
}

function disposeTree(o) {
  o.traverse((n) => {
    if (n.geometry) n.geometry.dispose();
    if (n.isInstancedMesh) n.dispose();
  });
}

// ---------------------------------------------------------------- clock & loop
let clock = 0;
let tPrev = 0;
let frames = 0, fpsAcc = 0, fps = 0;
let dirty = true;

function step(dt) {
  clock += dt;
  if (!current) return;
  current.built.update?.(dt, clock, poseName);
  dust.material.uniforms.t.value = clock;
  const s = current.built.shake?.() ?? 0;
  if (s > 0.0001) {
    const a = clock * 37.0;
    camera.position.x += Math.sin(a) * s * 0.02;
    camera.position.y += Math.cos(a * 1.7) * s * 0.016;
  }
  if (grade) grade.uniforms.time.value = clock;
}

let cameraSave = null;
function render() {
  if (MANUAL && cameraSave) { camera.position.copy(cameraSave.pos); }
  if (composer) {
    gtao.update?.(renderer, scene, camera);
    contact.update(camera, SUN, canvas.width, canvas.height);
    const dist = camera.position.distanceTo(controls.target);
    dof.update(camera, dist * 0.92, canvas.width, canvas.height);
    composer.render();
  } else renderer.render(scene, camera);
}

function resize() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (composer) composer.setSize(w, h);
  if (grade) grade.uniforms.res.value.set(w, h);
}
addEventListener('resize', resize);

function loop(t) {
  const dt = tPrev ? Math.min(0.05, (t - tPrev) / 1000) : DT;
  tPrev = t;
  if (!MANUAL) {
    for (let i = 0; i < Math.min(3, Math.max(1, Math.round(dt / DT))); i++) step(DT);
    controls.update();
    fpsAcc += dt; frames++;
    if (fpsAcc > 0.5) { fps = frames / fpsAcc; frames = 0; fpsAcc = 0; }
  }
  render();
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- QA hooks
globalThis.__ready = false;
globalThis.__tick = (n = 1, dt = DT) => {
  for (let i = 0; i < n; i++) step(dt);
  render();
  return clock;
};
window.__hub = {
  getTelemetry() {
    const b = current.built;
    b.actuators?.length && b.updateActuators?.();
    const t = b.telemetry?.() || {};
    let geo = 0, tex = 0;
    for (const k in renderer.info.memory) { if (k === 'geometries') geo = renderer.info.memory[k]; if (k === 'textures') tex = renderer.info.memory[k]; }
    return {
      mech: DESIGNS[designIndex].id, mode, pose: poseName, optical: optics,
      fps: Number(fps.toFixed(1)), drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
      geometries: geo, textures: tex,
      clock: Number(clock.toFixed(3)), ...t, jsErrors: telemetry.jsErrors, networkErrors: telemetry.networkErrors,
    };
  },
  setMode, setOptics: (o) => { optics = o; applyOptics(); syncUI(); },
  setPose: (p) => { poseName = p; current?.built.setPose?.(p); syncUI(); },
  load: (i) => loadDesign(i),
  frame: (w) => frameCamera(w),
  list: () => DESIGNS.map((d) => ({ id: d.id, name: d.name, role: d.role })),
};
window.__leakCheck = () => {
  const baseline = { g: renderer.info.memory.geometries, t: renderer.info.memory.textures };
  for (let i = 0; i < 6; i++) {
    scene.remove(current.root); disposeTree(current.root);
    current = buildDesign(DESIGNS[designIndex]);
    scene.add(current.root);
    M.releaseOldTextures();
    step(DT); render();
  }
  return { baseline, after: { g: renderer.info.memory.geometries, t: renderer.info.memory.textures } };
};
window.__hero = (v = 'hero') => { frameCamera(v); step(DT); render(); };
window.__showTex = () => { const t = window.__mats().find((m) => m.map && m.map.image && m.map.image.width > 100).map; const c = document.createElement('canvas'); c.width = c.height = 700; c.style.cssText = 'position:fixed;inset:0;z-index:99;width:700px;height:700px'; c.getContext('2d').drawImage(t.image, 0, 0, 700, 700); document.body.append(c); };
window.__mats = () => { const out = []; scene.traverse((o) => { if (o.isMesh && o.material && !out.includes(o.material)) out.push(o.material); }); return out; };

addEventListener('error', () => telemetry.jsErrors++);
addEventListener('unhandledrejection', () => telemetry.jsErrors++);

// ---------------------------------------------------------------- honest UI
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const ui = document.getElementById('ui');
if (!flag('ui', true)) ui.style.display = 'none';
const roster = el('div', 'roster');
const dock = el('div', 'dock');
const modeCards = el('div', 'modes');
const optChips = el('div', 'opts');
ui.append(roster, modeCards, optChips, dock);

DESIGNS.forEach((d, i) => {
  const card = el('button', 'card');
  card.type = 'button';
  const thumb = el('div', 'thumb');
  thumb.style.setProperty('--hue', d.hue || '34');
  const ph = el('div', 'ph', d.code || String(i + 1).padStart(2, '0'));
  thumb.append(ph);
  const meta = el('div', 'meta');
  meta.append(el('b', null, d.name), el('span', null, d.role || ''));
  card.append(thumb, meta);
  card.onclick = () => loadDesign(i);
  card.dataset.index = String(i);
  roster.append(card);
});

const dockTitle = el('div', 'dockTitle');
const dockRow = el('div', 'dockRow');
dock.append(dockTitle, dockRow, el('div', 'pitch', 'Painted enamel · bare steel · brass · EPDM. Feet plant on world anchors; no sliding. Deterministic build, no CDN, no baked text.'));
dock.append();

MODES.forEach((m, i) => {
  const b = el('button', 'modeCard', m.toUpperCase());
  b.type = 'button';
  b.onclick = () => setMode(m);
  b.dataset.mode = m;
  modeCards.append(b);
});
OPTICS.forEach((o) => {
  const b = el('button', 'chip', o.toUpperCase());
  b.type = 'button';
  b.onclick = () => { optics = o; applyOptics(); syncUI(); };
  b.dataset.optics = o;
  optChips.append(b);
});

const poseRow = el('div', 'poses');
const poses = ['idle', 'patrol', 'work', 'overdrive'];
poses.forEach((p) => {
  const b = el('button', 'chip wide', p.toUpperCase());
  b.type = 'button';
  b.onclick = () => { poseName = p; current?.built.setPose?.(p); syncUI(); };
  b.dataset.pose = p;
  poseRow.append(b);
});
dockRow.append(poseRow);
const heroRow = el('div', 'poses');
[['HERO 3/4', 'hero'], ['CLOSE-UP', 'close']].forEach(([label, which]) => {
  const b = el('button', 'chip wide', label);
  b.type = 'button';
  b.onclick = () => frameCamera(which);
  heroRow.append(b);
});
dockRow.append(heroRow);

function syncUI() {
  [...roster.children].forEach((c, i) => c.classList.toggle('on', i === designIndex));
  [...modeCards.children].forEach((c) => c.classList.toggle('on', c.dataset.mode === mode));
  [...optChips.children].forEach((c) => c.classList.toggle('on', c.dataset.optics === optics));
  [...poseRow.children].forEach((c) => c.classList.toggle('on', c.dataset.pose === poseName));
  const d = DESIGNS[designIndex];
  dockTitle.textContent = `${d.code || ''} ${d.name}`.trim();
}

// ---------------------------------------------------------------- boot
resize();
setMode(mode);
loadDesign(designIndex);
if (flag('optics') || optics !== 'day') applyOptics();
if (params.get('view')) frameCamera(params.get('view'));
requestAnimationFrame(loop);
globalThis.__ready = true;
document.body.dataset.ready = '1';
