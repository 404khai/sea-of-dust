import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeContactPass, makeDofPass } from './engine/post.js';
import { WindField } from './engine/wind.js';
import { Ship } from './engine/ship.js';
import { FlowViz } from './engine/flow.js';
import { sandTexture, heightToNormal } from './engine/textures.js';
import { SHIPS } from './ships/index.js';
import { loadBakes } from './engine/bakes.js';

const params = new URLSearchParams(location.search);
const num = (k, d) => (params.has(k) ? Number(params.get(k)) : d);
const flag = (k, d) => (params.has(k) ? params.get(k) !== '0' : d);
const MANUAL = flag('manual', false);
const DT = 1 / 60;

// ---------- renderer, scene, lighting
// Look-dev stack: AgX tonemapping (Blender's default view transform), a baked desert-sky PMREM
// environment for image-based light, soft PCF sun shadows, GTAO contact shadowing, gentle bloom
// on emissive ports and lanterns, and exponential haze. Set ?fx=0 to drop the post stack.
const FX = flag('fx', true);
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !FX, preserveDrawingBuffer: MANUAL, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, MANUAL ? 1 : 2));
renderer.toneMapping = params.get('tone') === 'agx' ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = num('exposure', params.get('tone') === 'agx' ? 1.15 : 0.9);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const SUN_DIR = new THREE.Vector3(0.45, 0.62, 0.35).normalize();
const HAZE = new THREE.Color(0xd8c3a0);
scene.fog = new THREE.FogExp2(HAZE, num('haze', 0.00065));

function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: SUN_DIR }, zenith: { value: new THREE.Color(0x3a6fb8) }, horizon: { value: new THREE.Color(0xe6d2ac) }, ground: { value: new THREE.Color(0xb88752) }, sun: { value: new THREE.Color(0xfff0d0) } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 sunDir, zenith, horizon, ground, sun; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); float h = d.y;
        vec3 c = h > 0.0 ? mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.38)) : mix(horizon, ground, pow(clamp(-h * 3.0, 0.0, 1.0), 0.7));
        float s = max(dot(d, sunDir), 0.0);
        c += sun * (pow(s, 900.0) * 30.0 + pow(s, 12.0) * 0.35 + pow(s, 3.0) * 0.12);
        gl_FragColor = vec4(c, 1.0); }`,
  });
}
const sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 48, 24), skyMaterial());
sky.renderOrder = -1;
scene.add(sky);
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), skyMaterial()));
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.75;
  pmrem.dispose();
}

const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 6000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.maxDistance = 300;
controls.minDistance = 10;
controls.autoRotateSpeed = 0.5;
controls.autoRotate = flag('turntable', false);

scene.add(new THREE.HemisphereLight(0xcfe0ff, 0xa8794a, 0.35));
const sun = new THREE.DirectionalLight(0xfff0d8, 3.6);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 20, far: 320 });
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 3;
scene.add(sun, sun.target);
// cool fill from the shadow side so dark hulls (Trident, Wyrm Corsair) never go to a flat silhouette
const fill = new THREE.DirectionalLight(0xc8d8ff, 0.45);
fill.position.set(-55, 18, 60);
scene.add(fill);
const rim = new THREE.DirectionalLight(0xffc89a, 0.7);
rim.position.set(-60, 25, -70);
scene.add(rim);

let composer = null, gtao = null, contact = null, dof = null;
if (FX) {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  gtao = new GTAOPass(scene, camera, 1, 1);
  gtao.updateGtaoMaterial({ radius: 1.8, distanceExponent: 1.6, thickness: 1.5, scale: 1.15, samples: 16, distanceFallOff: 1, screenSpaceRadius: false });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 16 });
  gtao.blendIntensity = 0.85;
  composer.addPass(gtao);
  // contact shadows (?contact=0 to drop) and a subtle depth of field (?dof=1, off by default)
  contact = makeContactPass(() => gtao.depthTexture, () => gtao.normalTexture); contact.enabled = flag('contact', true); composer.addPass(contact);
  dof = makeDofPass(() => gtao.depthTexture); dof.enabled = flag('dof', false); composer.addPass(dof);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.55, 0.95));
  composer.addPass(new OutputPass());
}

// ---------- dune sea: asymmetric barchan ridges (gentle windward, steep slip face) + ripples
const GROUND_Y = -75;
{
  const g = new THREE.PlaneGeometry(2600, 2600, 260, 260);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const ridge = (s) => { const f = s - Math.floor(s); return f < 0.78 ? (f / 0.78) ** 1.6 : (1 - (f - 0.78) / 0.22) ** 1.2; };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const a = x * 0.0062 + Math.sin(z * 0.004) * 1.3, b = (x * 0.6 + z * 0.8) * 0.0034 + Math.sin(x * 0.002) * 0.9;
    const h = 16 * ridge(a) + 10 * ridge(b + 0.37) + 3 * Math.sin(x * 0.013 + z * 0.009) + 1.4 * Math.sin(z * 0.031 - x * 0.017);
    p.setY(i, h);
  }
  g.computeVertexNormals();
  const sand = sandTexture();
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: sand, normalMap: heightToNormal(sand.image, 2.5, { repeat: [60, 60] }), color: 0xe6caa0, roughness: 0.95, metalness: 0, envMapIntensity: 0.6 }));
  ground.position.y = GROUND_Y;
  ground.receiveShadow = true;
  scene.add(ground);
}

// ---------- wind, ship, airflow
const wind = new WindField({
  enabled: flag('wind', true), speed: num('speed', 14), fromDeg: num('from', 65), gust: num('gust', 0.35),
});
const flow = new FlowViz(scene);
flow.setVisible(flag('flow', true));
let ship = null;
let arrows = [];
let showForces = flag('forces', false);
let shading = flag('shade', true);

const blowerCone = new THREE.Mesh(
  new THREE.ConeGeometry(4, 22, 24, 1, true).translate(0, -11, 0).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }),
);
blowerCone.visible = false;
scene.add(blowerCone);

function frameCamera(def) {
  const v = def.view || {};
  const az = THREE.MathUtils.degToRad(v.az ?? 55), el = THREE.MathUtils.degToRad(v.el ?? 12), d = v.dist ?? 70;
  const t = new THREE.Vector3(...(v.target || [0, 4, 0]));
  camera.position.set(t.x + d * Math.sin(az) * Math.cos(el), t.y + d * Math.sin(el), t.z + d * Math.cos(az) * Math.cos(el));
  controls.target.copy(t);
  controls.update();
}

function loadShip(id) {
  const def = SHIPS.find((s) => s.id === id) || SHIPS[0];
  if (ship) { ship.dispose(); for (const a of arrows) { a.lift.dispose(); a.drag.dispose(); } arrows = []; }
  ship = new Ship(def, scene, { windShading: shading });
  for (const m of ship.kit.membranes) {
    if (m.kind === 'pennant') continue;
    const lift = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1, 0x5fe6ff, 1.2, 0.7);
    const drag = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1, 0xffb347, 1.2, 0.7);
    ship.root.add(lift, drag);
    arrows.push({ m, lift, drag });
  }
  frameCamera(def);
  ui.setShip(def);
  renderer.compile(scene, camera); // compile every program now, not mid-flight (avoids 400 ms first-view hitches)
  return ship;
}

const tmpV = new THREE.Vector3(), tmpN = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
function flowContext() {
  const q = ship.root.quaternion;
  const inv = tmpQ.copy(q).invert().clone();
  const obstacles = ship.kit.obstacles.map((o) => ({ center: o.center.clone().applyMatrix4(ship.root.matrixWorld), radii: o.radii, quat: q.clone(), inv }));
  const sails = ship.kit.membranes.filter((m) => m.kind !== 'pennant').map((m) => {
    const t = m.telemetry;
    tmpV.fromArray(t.centroid).applyMatrix4(ship.root.matrixWorld);
    tmpN.fromArray(t.normal).applyQuaternion(q);
    return { c: tmpV.toArray(), n: tmpN.toArray(), r: Math.sqrt(m.area) * 0.75 };
  });
  return { obstacles, sails };
}

function updateArrows() {
  const ref = ship.body.refForce || 1;
  for (const a of arrows) {
    a.lift.visible = a.drag.visible = showForces;
    if (!showForces) continue;
    const t = a.m.telemetry;
    const c = tmpV.fromArray(t.ce);
    for (const [h, v] of [[a.lift, t.liftVec], [a.drag, t.dragVec]]) {
      const mag = Math.hypot(v[0], v[1], v[2]);
      const len = Math.min(16, (mag / ref) * 40);
      h.visible = len > 0.3;
      if (!h.visible) continue;
      h.position.copy(c);
      h.setDirection(tmpN.set(v[0], v[1], v[2]).divideScalar(mag));
      h.setLength(len, Math.min(1.6, len * 0.3), Math.min(0.9, len * 0.18));
    }
  }
}

function simStep() {
  wind.step(DT);
  ship.step(DT, wind);
  if (flow.visible) { const ctx = flowContext(); flow.step(DT, wind, ctx.obstacles, ctx.sails); }
}

function renderFrame() {
  ship.sync();
  if (flow.visible) flow.sync(wind.speed);
  updateArrows();
  sun.target.position.copy(ship.root.position);
  sun.position.copy(ship.root.position).addScaledVector(SUN_DIR, 150);
  sky.position.copy(camera.position);
  if (composer) {
    const sz = renderer.getDrawingBufferSize(tmpSize);
    if (contact.enabled) contact.update(camera, SUN_DIR, sz.x, sz.y);
    if (dof.enabled) dof.update(camera, camera.position.distanceTo(controls.target), sz.x, sz.y);
    composer.render();
  } else renderer.render(scene, camera);
}
const tmpSize = new THREE.Vector2();

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

// ---------- UI (DOM built with createElement/textContent only)
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'text') e.textContent = v; else e.setAttribute(k, v);
  }
  for (const k of kids) if (k) e.append(k);
  return e;
}

const ui = (() => {
  const root = document.getElementById('ui');
  if (!flag('hud', true)) document.body.classList.add('hud-off');
  const name = el('h2'), sub = el('p'), ref = el('img', { id: 'ref', alt: 'reference concept' });
  ref.addEventListener('click', () => ref.classList.toggle('big'));
  root.append(el('div', { id: 'title', class: 'panel' }, el('h1', { text: 'SEA OF DUST · WIND TUNNEL' }), name, sub, ref));

  const out = {};
  const slider = (key, label, min, max, step, value, fmt, on) => {
    const o = el('output');
    const i = el('input', { type: 'range', min, max, step, value });
    const set = () => { o.textContent = fmt(Number(i.value)); on(Number(i.value)); };
    i.addEventListener('input', set);
    out[key] = { input: i, refresh: () => { o.textContent = fmt(Number(i.value)); } };
    out[key].refresh();
    return el('div', { class: 'row' }, el('label', { text: label }), i, o);
  };
  const toggle = (label, on, fn) => {
    const b = el('button', { class: on ? 'on' : '', text: label });
    b.addEventListener('click', () => { const v = !b.classList.contains('on'); b.classList.toggle('on', v); fn(v); });
    return b;
  };
  const svgNS = 'http://www.w3.org/2000/svg';
  const compass = document.createElementNS(svgNS, 'svg');
  compass.setAttribute('id', 'compass'); compass.setAttribute('viewBox', '-32 -32 64 64');
  const ring = document.createElementNS(svgNS, 'circle');
  Object.entries({ r: 28, fill: 'none', stroke: 'rgba(214,176,120,.45)' }).forEach(([k, v]) => ring.setAttribute(k, v));
  const hullMark = document.createElementNS(svgNS, 'path');
  Object.entries({ d: 'M0,-14 L5,8 L0,12 L-5,8Z', fill: 'rgba(234,220,196,.5)' }).forEach(([k, v]) => hullMark.setAttribute(k, v));
  const arrow = document.createElementNS(svgNS, 'path');
  Object.entries({ d: 'M0,-28 L0,-6 M-5,-12 L0,-5 L5,-12', stroke: '#7fe3e0', 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' }).forEach(([k, v]) => arrow.setAttribute(k, v));
  compass.append(ring, hullMark, arrow);
  const setCompass = () => arrow.setAttribute('transform', `rotate(${wind.fromDeg})`);

  const tele = el('div', { id: 'tele' });
  const teleRows = {};
  for (const [k, label] of [['apparentWind', 'Apparent wind'], ['liftN', 'Lift (all surfaces)'], ['dragN', 'Drag (all surfaces)'], ['heelDeg', 'Roll / heel'], ['pitchDeg', 'Pitch'], ['yawDeg', 'Yaw'], ['driftM', 'Sway / drift'], ['billowM', 'Max sail billow'], ['shadeMax', 'Wind shadow (max)']]) {
    teleRows[k] = el('b', { text: '–' });
    tele.append(el('span', { text: label }), teleRows[k]);
  }
  const windBtn = toggle(wind.enabled ? 'Wind on' : 'Wind off', wind.enabled, (v) => { wind.set({ enabled: v }); windBtn.textContent = v ? 'Wind on' : 'Wind off'; });
  const blowBtn = toggle('Air blower', false, (v) => { blowerArmed = v; });
  root.append(el('div', { id: 'dock', class: 'panel' },
    el('h3', { text: 'WIND FIELD' }),
    el('div', { class: 'btns' }, windBtn, el('button', { text: 'Gust burst', onclick: () => wind.burst(1) }), blowBtn),
    slider('speed', 'Speed', 0, 35, 0.5, wind.speed, (v) => `${v.toFixed(1)} m/s`, (v) => wind.set({ speed: v })),
    slider('from', 'From', 0, 359, 1, wind.fromDeg, (v) => `${Math.round(v)}°`, (v) => { wind.set({ fromDeg: v }); setCompass(); }),
    slider('gust', 'Gustiness', 0, 1, 0.01, wind.gust, (v) => `${Math.round(v * 100)}%`, (v) => wind.set({ gust: v })),
    compass,
    el('h3', { text: 'VIEW' }),
    el('div', { class: 'btns' },
      toggle('Airflow', flow.visible, (v) => flow.setVisible(v)),
      toggle('Lift / drag', showForces, (v) => { showForces = v; }),
      toggle('Wind shading', flag('shade', true), (v) => { shading = v; if (ship) ship.windShading = v; }),
      ...(composer ? [toggle('Contact shadows', contact.enabled, (v) => { contact.enabled = v; }), toggle('Depth of field', dof.enabled, (v) => { dof.enabled = v; })] : []),
      el('button', { text: 'Reset ship', onclick: () => ship.reset() }),
      el('button', { text: 'Ref view', onclick: () => frameCamera(ship.def) }),
      toggle('Turntable', controls.autoRotate, (v) => { controls.autoRotate = v; })),
    el('h3', { text: 'TELEMETRY' }), tele));
  setCompass();

  const roster = el('div', { id: 'roster', class: 'panel' });
  const rosterBtns = {};
  for (const s of SHIPS) {
    const b = el('button', { onclick: () => { loadShip(s.id); const u = new URL(location.href); u.searchParams.set('ship', s.id); history.replaceState(null, '', u); } }, s.name, el('small', { text: s.archetype }));
    rosterBtns[s.id] = b; roster.append(b);
  }
  root.append(roster);
  root.append(el('div', { id: 'hint', class: 'panel', text: 'Drag to orbit, scroll to zoom. Air blower: toggle it on (or hold Shift) and drag across the ship to blow on its wings. Click the reference image to enlarge.' }));

  return {
    setShip(def) {
      name.textContent = def.name; sub.textContent = `${def.archetype} · ${def.credit}`;
      ref.src = def.reference; for (const [id, b] of Object.entries(rosterBtns)) b.classList.toggle('on', id === def.id);
    },
    tick(t) {
      const f = { apparentWind: `${t.apparentWind.toFixed(1)} m/s`, liftN: `${(t.liftN / 1000).toFixed(1)} kN`, dragN: `${(t.dragN / 1000).toFixed(1)} kN`, heelDeg: `${t.heelDeg.toFixed(1)}°`, pitchDeg: `${t.pitchDeg.toFixed(1)}°`, yawDeg: `${t.yawDeg.toFixed(1)}°`, driftM: `${t.driftM.toFixed(2)} m`, billowM: `${t.billowM.toFixed(2)} m`, shadeMax: `${Math.round((t.shadeMax || 0) * 100)}%` };
      for (const k in f) teleRows[k].textContent = f[k];
    },
    syncWind() { out.speed.input.value = wind.speed; out.from.input.value = wind.fromDeg; out.gust.input.value = wind.gust; for (const k of ['speed', 'from', 'gust']) out[k].refresh(); setCompass(); windBtn.classList.toggle('on', wind.enabled); windBtn.textContent = wind.enabled ? 'Wind on' : 'Wind off'; },
  };
})();

// ---------- air blower: drag across the ship to blow air along the view ray
let blowerArmed = false, blowing = false;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function aimBlower(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const d = ray.ray.direction;
  const dist = camera.position.distanceTo(ship.root.position);
  const o = ray.ray.origin.clone().addScaledVector(d, Math.max(4, dist - 30));
  wind.blower.origin = o.toArray(); wind.blower.dir = d.toArray(); wind.blower.active = true;
  blowerCone.position.copy(o); blowerCone.lookAt(o.clone().add(d)); blowerCone.visible = true;
}
canvas.addEventListener('pointerdown', (e) => { if (blowerArmed || e.shiftKey) { blowing = true; controls.enabled = false; aimBlower(e); } });
canvas.addEventListener('pointermove', (e) => { if (blowing) aimBlower(e); });
addEventListener('pointerup', () => { if (blowing) { blowing = false; controls.enabled = true; wind.blower.active = false; blowerCone.visible = false; } });

// ---------- QA / automation hooks
let lastErr = 0;
addEventListener('error', () => { lastErr++; });
window.__hub = {
  get ship() { return ship; }, wind, renderer, scene, camera,
  telemetry() { return { ship: ship.def.id, ...ship.telemetry, jsErrors: lastErr, sailArea: ship.sailArea, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }; },
};
window.__tick = (n = 1) => { for (let i = 0; i < n; i++) simStep(); renderFrame(); return window.__hub.telemetry(); };
window.__setWind = (o) => { wind.set(o); ui.syncWind(); return { ...o }; };
window.__setShip = (id) => { loadShip(id); renderFrame(); return id; };
window.__burst = (s = 1) => wind.burst(s);
window.__blow = (o) => { if (!o) { wind.blower.active = false; return; } Object.assign(wind.blower, o, { active: true }); };
window.__view = (o) => { frameCamera({ view: { ...ship.def.view, ...o } }); renderFrame(); };
window.__leakCheck = (cycles = 6) => {
  const ids = SHIPS.map((s) => s.id), start = ship.def.id;
  loadShip(start); renderFrame();
  const base = { ...renderer.info.memory };
  const per = [];
  for (let c = 0; c < cycles; c++) { for (const id of ids) { loadShip(id); renderFrame(); } loadShip(start); renderFrame(); per.push({ ...renderer.info.memory }); }
  return { base, per };
};

// ---------- boot
resize();
await loadBakes(SHIPS);
loadShip(params.get('ship') || SHIPS[0].id);
const warm = num('warm', MANUAL ? 240 : 0);
for (let i = 0; i < warm; i++) simStep();
renderFrame();
window.__ready = true;

let acc = 0, last = performance.now(), teleT = 0;
// per-frame phase timings (ring of 2400) so the fps gate can attribute long frames: a long gap with
// short sim + render means the stall happened outside our JS (GC, compositor, GPU upload).
const PERF = (window.__perf = { frames: new Float32Array(2400 * 4), i: 0 });
function loop(now) {
  const gap = now - last;
  const dt = Math.min(0.1, gap / 1000); last = now;
  acc += dt;
  let n = 0;
  const t0 = performance.now();
  while (acc >= DT && n < 3) { simStep(); acc -= DT; n++; }
  if (n === 3) acc = 0;
  const t1 = performance.now();
  controls.update();
  renderFrame();
  const k = (PERF.i++ % 2400) * 4;
  PERF.frames[k] = now; PERF.frames[k + 1] = gap; PERF.frames[k + 2] = t1 - t0; PERF.frames[k + 3] = performance.now() - t1;
  teleT += dt;
  if (teleT > 0.2) { ui.tick(ship.telemetry); teleT = 0; }
  requestAnimationFrame(loop);
}
ui.tick(ship.telemetry);
if (!MANUAL) requestAnimationFrame(loop);
