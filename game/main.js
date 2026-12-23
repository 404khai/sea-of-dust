import * as THREE from 'three';
import { SHIPS } from '../airships/ships/index.js';
import { loadBakes } from '../airships/engine/bakes.js';
import { Ship } from '../airships/engine/ship.js';
import { Terrain } from './world/terrain.js';
import { patchFog, makeSky, makeLights, PALETTE, WIND_DIR, SUN_DIR } from './world/atmosphere.js';
import { COURSE, courseAt, nearestOnCourse, CONTROL } from './world/course.js';
import { Storms, GameWind, SandParticles } from './world/storms.js';
import { placeLandmarks } from './world/placement.js';
import { Gates, Pickups, BoostStacks } from './race.js';
import { Craft, shipMetrics, deriveStats } from './craft/craft.js';
import { Rival } from './ai.js';
import { mergeStatic, shipLOD } from './craft/merge.js';
import { HUD, fmtTime } from './hud.js';
import { Menu } from './menu.js';
import { SandSpray, SpeedStreaks } from './fx.js';
import { REGIONS, TORNADO_FIELD, regionAt, atmosphereAt, buildProps } from './world/regions/index.js';
import { Tornadoes } from './world/tornadoes.js';
import { EndlessTerrain, EndlessHazards, heightAt as endlessHeight } from './world/endless.js';

const Q = new URLSearchParams(location.search);
const qn = (k, d) => (Q.has(k) ? +Q.get(k) : d);
const DT = 1 / 60;
const COLORS = ['#ffffff', '#ff6a4a', '#5fd0ff', '#ffd23a', '#9cff6a', '#e67aff', '#ff9a3a'];
const loading = document.getElementById('loading'), loadMsg = document.getElementById('load-msg');
const say = (t) => { if (loadMsg) loadMsg.textContent = t; };
const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

// optional modules (built in parallel): fall back gracefully if one is missing
const opt = async (p) => { try { return await import(p); } catch (e) { console.warn('optional module', p, e.message); return null; } };

// ---------- renderer / scene
patchFog();
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: Q.has('capture') });
const maxDPR = Math.min(devicePixelRatio, qn('dpr', 1.5));
let dpr = maxDPR;
renderer.setPixelRatio(dpr);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = qn('exposure', 1.0);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const FOG = { density: 0.00042, scale: 170 };
scene.fog = new THREE.Fog(PALETTE.haze, FOG.density, FOG.scale);
const U = { time: { value: 0 }, windDir: { value: new THREE.Vector2(WIND_DIR.x, WIND_DIR.z) }, storm: { value: 0 }, sunDir: { value: SUN_DIR.clone() }, fogColor: { value: new THREE.Color(PALETTE.haze) } };
const camera = new THREE.PerspectiveCamera(62, 1, 1.5, 14000);
const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();

say('Raising dunes and carving canyons…'); await frame();
const terrain = new Terrain();
scene.add(terrain.buildMesh(U));
const sky = makeSky(U); scene.add(sky);
const lights = makeLights(scene);
{
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(makeSky(U));
  scene.environment = pm.fromScene(es, 0.04).texture; scene.environmentIntensity = 0.6; pm.dispose();
}
say('Raising arches, ruins and bones…'); await frame();
const gates = new Gates(scene, terrain);
const world = await placeLandmarks(scene, terrain, gates);
const pickups = new Pickups(scene, terrain, gates);
const storms = new Storms(scene, 3);
const tornadoes = new Tornadoes(scene);
const wind = new GameWind(storms, tornadoes);
const regions = await buildProps(scene, terrain, { gates, wind, storms });
for (const c of regions.colliders) {
  const w = c.type === 'sphere'
    ? { type: 'sphere', c: new THREE.Vector3(...(c.c || c.center)), r: c.r }
    : { type: 'capsule', a: new THREE.Vector3(...(c.a || c.p0)), b: new THREE.Vector3(...(c.b || c.p1)), r: c.r };
  if (w.type === 'sphere' ? w.c && w.r : w.a && w.b && w.r) world.addCollider(w);
}
const sand = new SandParticles(scene);
const spray = new SandSpray(scene);
scene.add(camera);
const streaks = new SpeedStreaks(camera);
const audioMod = await opt('./audio.js');
const audio = audioMod ? new audioMod.GameAudio() : new Proxy({}, { get: () => () => {} });
const rigMod = await opt('./craft/wingrig.js');
say('Loading sculpted figureheads…'); await frame();
await loadBakes(SHIPS);

// ---------- ships (built once, cached; the menu preview ship becomes the player's)
const built = new Map();
function buildShip(id) {
  if (built.has(id)) return built.get(id);
  const def = SHIPS.find((s) => s.id === id);
  const ship = new Ship(def, scene, { windShading: false });
  const rig = rigMod ? new rigMod.WingRig(ship, THREE) : null;
  if (rig) {
    rig.update(0);
    rig.onEvent = (name, d) => {
      const mine = state === 'race' ? player?.rig === rig : preview?.rig === rig;
      if (!mine) return;
      if (name === 'joint') audio.jointClank(d.i);
      else if (name === 'sail') audio.sailSnap(d.strength ?? 0.8);
      else if (name === 'flap') audio.flap(d.strength ?? 0.7);
    };
  }
  const M = shipMetrics(ship, rig), stats = deriveStats(M);
  if (!Q.has('nomerge')) { const r = mergeStatic(ship.root); console.log('merged', id, r.before, '->', r.after); }
  const lod = Q.has('nomerge') ? { set() {} } : shipLOD(ship.root);
  if (lod.hi) console.log('lod', id, lod.hi | 0, '->', lod.lo | 0);
  const craft = new Craft({ ship, rig, terrain, wind, onEvent: (e, v) => onCraftEvent(e, v) });
  const entry = { def, ship, rig, M, stats, craft, lod };
  ship.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  built.set(id, entry);
  return entry;
}

// ---------- UI
const ui = document.getElementById('ui');
const hud = new HUD(ui);
let selected = Q.get('ship') || SHIPS[0].id;
const menu = new Menu(ui, SHIPS, { onSelect: (id) => selectShip(id), onStart: (mode, o) => startRun(mode, o), onHover: () => audio.ui('hover'), regions: REGIONS });
const results = document.createElement('div'); results.className = 'results hidden'; ui.appendChild(results);
const pauseEl = document.createElement('div'); pauseEl.className = 'pause hidden'; pauseEl.innerHTML = '<div><h2>Paused</h2><p><kbd>W</kbd> climb · <kbd>S</kbd> dive · <kbd>E</kbd> pump · <kbd>Space</kbd>/<kbd>Shift</kbd> flap · <kbd>A</kbd><kbd>D</kbd> steer</p><p>Esc to resume · <a href="#" id="to-menu">back to ship select</a></p></div>'; ui.appendChild(pauseEl);
pauseEl.querySelector('#to-menu').onclick = (e) => { e.preventDefault(); toMenu(); };

let state = 'menu', previewAz = 0.6, preview = null, dragging = false;
const MENU_SPOT = (() => { const c = courseAt(COURSE.length - 420); return { x: c.x - c.tz * 180, z: c.z + c.tx * 180 }; })();

async function selectShip(id) {
  audio.ui('select');
  selected = id; menu.select(id, null); menu.setBusy(true);
  await frame();
  if (preview) { preview.ship.root.visible = false; }
  const e = buildShip(id);
  preview = e; e.ship.root.visible = true;
  const y = terrain.heightAt(MENU_SPOT.x, MENU_SPOT.z) - e.M.keel + 0.5;
  e.ship.root.position.set(MENU_SPOT.x, y + e.M.L * 0.12, MENU_SPOT.z); e.ship.root.quaternion.identity();
  if (e.rig) e.rig.target = 1;
  menu.select(id, e); menu.setBusy(false);
}

// ---------- race state
let race = null, player = null, rivals = [], racers = [];
const keys = new Set();
const stick = { x: 0, y: 0 };
let invertY = false, camMode = 0, paused = false;

function startRun(mode = 'race', opts = {}) {
  if (mode === 'lone') return startLone(opts.region || 'dunes');
  if (mode === 'endless') return startEndless();
  return startRace(opts.laps || 1);
}

// Endless: a province that never ends, a sun that keeps going down, hazards streaming in ahead.
let endless = null;
function startEndless() {
  audio.start(); audio.ui('select');
  state = 'loading'; menu.show(false); loading.classList.remove('hidden');
  (async () => {
    say('Raising an endless desert…'); await frame();
    if (!endless) endless = { terrain: new EndlessTerrain(scene), hazards: null };
    terrain.mesh.visible = false; if (world.group) world.group.visible = false;
    const et = endless.terrain;
    et.rebuild(0, 0);
    if (!endless.hazards) endless.hazards = new EndlessHazards(scene, et);
    const me = buildShip(selected);
    for (const e of built.values()) e.ship.root.visible = e === me;
    player = me.craft;
    // the craft samples its own terrain: the endless height function
    player.terrain = { heightAt: endlessHeight, normalAt: et.mesh ? (x, z, out) => { const e2 = 3; const hx = (endlessHeight(x + e2, z) - endlessHeight(x - e2, z)) / 6, hz = (endlessHeight(x, z + e2) - endlessHeight(x, z - e2)) / 6; return out.set(-hx, 1, -hz).normalize(); } : et, rockAt: () => 0 };
    player.place(0, 0, 0);
    rivals = []; racers = [{ isPlayer: true, name: me.def.name, color: COLORS[0], craft: player, get pos() { return player.pos; } }];
    endless.hazards.items.length = 0; endless.hazards.next = 0;
    endless.hazards.spawnAlong(0, 0, 0, 0);
    race = {
      mode: 'endless', laps: 0, time: 0, countdown: 0.8, started: false, finished: false, finishTime: 0,
      gatesPassed: 0, nextGate: 0, boost: new BoostStacks(), missT: 0, order: [], sHint: -1,
      distance: 0, sunT: 0, sunset: qn('sunset', 420), score: 0, shards: 0,
      best: +(localStorage.getItem('sod-endless-best') || 0),
    };
    for (const g of gates.list) g.beam.visible = false;
    gates.group.visible = false;
    hud.show(true); results.classList.add('hidden'); hud.card.classList.add('hidden');
    state = 'race'; camSnap = true; lastCount = 4;
    makeSun(0.15);
    loading.classList.add('hidden');
  })();
}

function endlessTick(dt) {
  const hz = endless.hazards, T = endless.terrain;
  const hd = player.heading;
  race.distance += player.speed * dt / 1000;
  hz.lastY = player.pos.y;
  hz.spawnAlong(player.pos.x, player.pos.z, hd, race.distance * 1000);
  hz.update(player.pos.x, player.pos.z, hd, () => {
    race.gatesPassed++; audio.checkpoint(); player.gateBurst = 1;
  });
  const got = 0; void got;
  T.follow(player.pos);
  // the sun keeps going down; shards and speed are what keep you lit
  race.sunT = Math.min(1, race.distance / 12);
  makeSun(0.15 + race.sunT * 0.85);
  race.score = race.distance + race.gatesPassed * 0.35 + (race.boost.n || 0) * 0.05;
  race.stuckT = (player.speed < 10 && player.mode !== 'surf') || player.onWall ? (race.stuckT || 0) + dt : 0;
  if (race.stuckT > 6) { race.stuckT = 0; player.vel.set(0, 0, 0); player.place(player.pos.x, player.pos.z, player.heading); }
  if (race.sunT >= 1 && !race.finished) {
    race.finished = true;
    const best = Math.max(race.best || 0, race.score);
    try { localStorage.setItem('sod-endless-best', best.toFixed(2)); } catch {}
    race.best = best;
    audio.finish(1); hud.flash(`Sunset — ${race.distance.toFixed(1)} km`, 3.5);
    setTimeout(showEndlessResults, 1800);
  }
}

function showEndlessResults() {
  if (!race || race.mode !== 'endless') return;
  const best = Math.max(race.best || 0, race.score);
  results.innerHTML = `<div class="res-card"><h2>The sun is down</h2>
    <p class="note">${race.distance.toFixed(1)} km · ${race.gatesPassed} gates · score ${race.score.toFixed(1)}</p>
    <p class="note">best ${best.toFixed(1)}</p>
    <div class="res-btns"><button id="again">Race again ⏎</button><button id="menu">Change ship</button></div></div>`;
  results.classList.remove('hidden');
  results.querySelector('#again').onclick = () => startEndless();
  results.querySelector('#menu').onclick = () => toMenu();
  if (document.pointerLockElement) document.exitPointerLock();
}

// Lone: no gates, no rivals, a whole region to drift through while the sun goes down.
function startLone(regionId = 'dunes') {
  audio.start(); audio.ui('select');
  state = 'loading'; menu.show(false); loading.classList.remove('hidden');
  (async () => {
    say('To the open sand…'); await frame();
    const me = buildShip(selected);
    for (const e of built.values()) e.ship.root.visible = e === me;
    player = me.craft;
    const reg = REGIONS.find((r) => r.id === regionId) || REGIONS[0];
    let x, z, heading;
    if (reg.r) { x = reg.cx - (reg.r - 120); z = reg.cz; heading = Math.PI / 2; }
    else { const c = courseAt(COURSE.length - 420); x = c.x; z = c.z; heading = Math.atan2(c.tx, c.tz); }
    player.place(x, z, heading);
    rivals = []; racers = [{ isPlayer: true, name: me.def.name, color: COLORS[0], craft: player, get pos() { return player.pos; } }];
    race = {
      mode: 'lone', region: reg, laps: 0, time: 0, countdown: 0.8, started: false, finished: false, finishTime: 0,
      gatesPassed: 0, nextGate: 0, boost: new BoostStacks(), missT: 0, order: [], sHint: -1, distance: 0, sunT: 0,
      sunset: qn('sunset', 240), best: +(localStorage.getItem('sod-lone-best') || 0),
    };
    for (const g of gates.list) { g.beam.visible = false; }
    pickups.reset();
    hud.show(true); results.classList.add('hidden');
    hud.card.classList.add('hidden');
    state = 'race'; camSnap = true; lastCount = 4;
    makeSun(0);
    loading.classList.add('hidden');
  })();
}

// The sun sinks while you drift: lower light, longer shadows, warmer and dimmer haze.
let sunT = 0;
function makeSun(k) {
  sunT = Math.max(0, Math.min(1, k));
  const el = 0.55 - 0.62 * sunT;
  SUN_DIR.set(0.45, Math.max(-0.08, el), 0.35).normalize();
  U.sunDir.value.copy(SUN_DIR);
}

function startRace(laps = 1) {
  audio.start(); audio.ui('select');
  state = 'loading'; menu.show(false); loading.classList.remove('hidden');
  (async () => {
    const others = SHIPS.filter((s) => s.id !== selected);
    for (let i = 0; i < others.length; i++) { say(`Rigging rivals ${i + 1}/${others.length}: ${others[i].name}…`); await frame(); buildShip(others[i].id); }
    say('To the start line…'); await frame();
    setupRace(laps);
    loading.classList.add('hidden');
  })();
}

function setupRace(laps) {
  const me = buildShip(selected);
  for (const e of built.values()) e.ship.root.visible = true;
  player = me.craft;
  const L = COURSE.length;
  // grid: two staggered rows behind the start gate
  const slot = (k) => { const row = Math.floor(k / 2), side = k % 2 ? 1 : -1; return { s: L - 90 - row * 85, lane: side * (40 + (row % 2) * 12) }; };
  const ps = slot(0), pc = courseAt(ps.s);
  player.place(pc.x - pc.tz * ps.lane, pc.z + pc.tx * ps.lane, Math.atan2(pc.tx, pc.tz));
  player.boostStacks = 0;
  rivals = [];
  let k = 1;
  for (const e of built.values()) {
    if (e === me) continue;
    const r = new Rival({ lod: e.lod, ship: e.ship, rig: e.rig, craftStats: e.craft, terrain, storms, wind, skill: 0.55 + 0.45 * ((k * 37) % 7) / 6, color: COLORS[k], name: e.def.name });
    const sl = slot(k++); r.place(sl.s, sl.lane); r.lap = -1;
    rivals.push(r);
  }
  racers = [{ isPlayer: true, name: me.def.name, color: COLORS[0], craft: player, get pos() { return player.pos; } }, ...rivals.map((r) => ({ isPlayer: false, name: r.name, color: r.color, rival: r, get pos() { return r.pos; } }))];
  race = { laps, time: 0, countdown: 3.999, started: false, gatesPassed: 0, nextGate: 0, finished: false, finishTime: 0, boost: new BoostStacks(), lastGate: null, missT: 0, order: [], sHint: -1 };
  pickups.reset();
  setTimeout(() => hud.card.classList.add('hidden'), 14000);
  hud.show(true); results.classList.add('hidden');
  state = 'race'; camSnap = true;
  lastCount = 4;
}

function toMenu() {
  paused = false; pauseEl.classList.add('hidden'); results.classList.add('hidden'); hud.show(false);
  for (const e of built.values()) e.ship.root.visible = false;
  state = 'menu'; menu.show(true); selectShip(selected);
  if (document.pointerLockElement) document.exitPointerLock();
}

function onCraftEvent(e, v) {
  if (state !== 'race') return;
  if (e === 'takeoff') { audio.takeoff(); hud.flash('Wings out!', 1.2); }
  if (e === 'impact') { audio.impact(v); shake = Math.max(shake, v); }
  if (e === 'airborne') hud.flash('Airborne — hold Space to flap', 2);
}

// ---------- input
addEventListener('keydown', (e) => {
  if (e.repeat) { keys.add(e.code); return; }
  keys.add(e.code);
  audio.start();
  if (state === 'menu') {
    const i = SHIPS.findIndex((s) => s.id === selected);
    if (e.code === 'ArrowRight' || e.code === 'ArrowDown') selectShip(SHIPS[(i + 1) % SHIPS.length].id);
    if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') selectShip(SHIPS[(i + SHIPS.length - 1) % SHIPS.length].id);
    if (e.code === 'Enter') startRun(menu.mode, { laps: menu.laps, region: menu.regionSel.value });
    return;
  }
  if (state !== 'race') return;
  if (e.code === 'Escape' || e.code === 'KeyP') { paused = !paused; pauseEl.classList.toggle('hidden', !paused); }
  if (e.code === 'KeyH') hud.toggleCard();
  if (e.code === 'KeyM') audio.setMuted(!audio.muted);
  if (e.code === 'KeyC') camMode = (camMode + 1) % 3;
  if (e.code === 'KeyI') { invertY = !invertY; hud.flash(invertY ? 'Mouse Y inverted' : 'Mouse Y normal'); }
  if (e.code === 'KeyR') { if (race.mode === 'lone') startLone(race.region?.id || 'dunes'); else if (race.mode === 'endless') startEndless(); else resetToGate(); }
  if (e.code === 'KeyF' && race?.started) player.fold();
  if (e.code === 'Space' && race?.started && player.mode === 'surf') { if (!player.takeoff()) hud.flash(`Need ${Math.round(player.vTakeoff * 0.85 * 3.6)} km/h to take off — pump with W`, 1.6, 'warn'); }
  if (e.code === 'Enter' && race?.finished) startRace(race.laps);
});
addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('click', () => { audio.start(); if (state === 'race' && !document.pointerLockElement) canvas.requestPointerLock?.(); });
addEventListener('mousemove', (e) => {
  if (state === 'menu' && dragging) previewAz -= e.movementX * 0.006;
  if (document.pointerLockElement !== canvas) return;
  stick.x = Math.max(-1, Math.min(1, stick.x + e.movementX * 0.004));
  stick.y = Math.max(-1, Math.min(1, stick.y - e.movementY * 0.004 * (invertY ? -1 : 1)));
});
canvas.addEventListener('mousedown', () => { dragging = true; }); addEventListener('mouseup', () => { dragging = false; });

// W/Up climbs (and hops the hull off the sand), S/Down dives (and tucks down onto it), A/D steer,
// Space or Shift flaps and takes off, E pumps the sails.
function readInput(dt) {
  const k = (c) => keys.has(c);
  const up = k('KeyW') || k('ArrowUp') ? 1 : 0, down = k('KeyS') || k('ArrowDown') ? 1 : 0;
  let steer = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
  let flap = k('Space') || k('ShiftLeft') || k('ShiftRight') ? 1 : 0;
  let pump = k('KeyE') ? 1 : 0;
  // mouse stick self-centres
  stick.x *= Math.exp(-dt * 2.2); stick.y *= Math.exp(-dt * 2.2);
  if (Math.abs(stick.x) > 0.04) steer = steer || stick.x;
  let pitch = down - up; // positive pitch is nose down
  if (Math.abs(stick.y) > 0.04 && !up && !down) pitch = stick.y;
  const gp = navigator.getGamepads?.()[0];
  if (gp) {
    const dz = (v) => (Math.abs(v) < 0.15 ? 0 : v);
    steer = steer || dz(gp.axes[0]); pitch = pitch || -dz(gp.axes[1]);
    if (gp.buttons[0]?.pressed) { flap = 1; if (player.mode === 'surf' && race.started) player.takeoff(); }
    if (gp.buttons[7]?.value > 0.2) pump = Math.max(pump, gp.buttons[7].value);
    if (gp.buttons[6]?.value > 0.2) pump = Math.max(pump, gp.buttons[6].value);
    if (gp.buttons[1]?.pressed) player.fold();
  }
  const surf = player.mode === 'surf';
  if (surf && flap && race.started) player.takeoff();
  return surf
    ? { steer, pitch: 0, pump, jump: up, drop: down, brake: 0, flap: 0 }
    : { steer, pitch, pump: 0, jump: 0, drop: 0, brake: 0, flap };
}

// autopilot for capture/testing: ?autopilot=1 flies the player round the course
function autopilot() {
  const near = nearestOnCourse(player.pos.x, player.pos.z, race.sHint, 40);
  const ahead = courseAt(near.p.s + Math.max(110, player.speed * 2.2));
  const gt = gates.list[race.nextGate], gd = gt.pos.distanceTo(player.pos);
  const aim = gd < 500 && gd > 30 ? gt.pos : ahead;
  const want = Math.atan2(aim.x - player.pos.x, aim.z - player.pos.z);
  let dh = want - player.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
  const surf = player.mode === 'surf';
  if (surf) {
    if (player.speed > player.vTakeoff * 0.88 && CONTROL[near.p.seg][3] !== 'surf') player.takeoff();
    return { steer: Math.max(-1, Math.min(1, -dh * 2.5)), pitch: 0, pump: 1, jump: 0, drop: 0, brake: 0, flap: 0 };
  }
  const e = new THREE.Euler().setFromQuaternion(player.quat, 'YXZ');
  const bankT = Math.max(-0.9, Math.min(0.9, -dh * 2.2));
  const steer = Math.max(-1, Math.min(1, (bankT - e.z) * 2.2));
  let g = terrain.heightAt(player.pos.x, player.pos.z);
  for (let k = 40; k <= 240; k += 40) { const c = courseAt(near.p.s + k); g = Math.max(g, terrain.heightAt(c.x, c.z)); }
  const tY = gd < 400 ? Math.max(gt.pos.y, g + 25) : g + Math.max(35, ahead.alt);
  const climb = Math.min(player.speed < player.vCruise * 0.8 ? 0 : 1, (tY - player.pos.y) * 0.03 - player.vel.y * 0.08);
  const pitch = Math.max(-1, Math.min(1, -climb * 1.2 + Math.max(0, player.tel.aoa - 0.24) * 5));
  return { steer, pitch, pump: 0, jump: 0, drop: 0, brake: 0, flap: player.speed < player.vCruise * 1.1 || tY > player.pos.y + 10 ? 1 : 0 };
}

function resetToGate() {
  if (!race) return;
  if (race.mode === 'lone') {
    const reg = race.region || REGIONS[0];
    const x = reg.r ? reg.cx : player.pos.x, z = reg.r ? reg.cz + reg.r * 0.5 : player.pos.z;
    player.place(x, z, player.heading);
    player.vel.set(0, 0, 0);
    hud.flash('Back to the open sand', 1.2);
    camSnap = true;
    return;
  }
  const gi = race.gatesPassed > 0 ? (race.nextGate - 1 + gates.list.length) % gates.list.length : 0;
  const g = gates.list[gi];
  const c = courseAt(g.s + 40);
  player.place(c.x, c.z, Math.atan2(c.tx, c.tz));
  if (!g.surf) {
    player.pos.y = Math.max(g.pos.y, terrain.heightAt(c.x, c.z) + 40); player.mode = 'flight';
    if (player.rig) { player.rig.target = 1; player.rig.deploy = 1; }
    player.vel.set(c.tx, 0, c.tz).multiplyScalar(player.vCruise * 0.9);
  } else player.vel.set(c.tx, 0, c.tz).multiplyScalar(18);
  player.apply();
  hud.flash('Reset to last gate', 1.2);
  camSnap = true;
}

// ---------- collisions with landmark colliders
const _c = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();
function collide(craft) {
  const r = Math.max(4, craft.M.halfW * 0.7), L = craft.M.L;
  let hit = 0;
  for (const s of [-0.3, 0, 0.3]) {
    _c.set(0, 0, L * s).applyQuaternion(craft.quat).add(craft.pos);
    for (const col of world.collidersNear(_c.x, _c.z, 160)) {
      let rr, cp;
      if (col.type === 'sphere') { cp = _a.copy(col.c); rr = col.r; }
      else { _d.subVectors(col.b, col.a); const t = Math.max(0, Math.min(1, _b.subVectors(_c, col.a).dot(_d) / _d.lengthSq())); cp = _a.copy(col.a).addScaledVector(_d, t); rr = col.r; }
      const dv = _b.subVectors(_c, cp), dist = dv.length(), lim = rr + r;
      if (dist < lim && dist > 1e-3) {
        dv.divideScalar(dist);
        craft.pos.addScaledVector(dv, lim - dist);
        const vn = craft.vel.dot(dv);
        if (vn < 0) { craft.vel.addScaledVector(dv, -vn * 1.25); hit = Math.max(hit, -vn); }
      }
    }
  }
  if (hit > 6) { craft.vel.multiplyScalar(0.8); onCraftEvent('impact', Math.min(1, hit / 35)); }
}

// ---------- race tick
let lastCount = 4, shake = 0, camSnap = true;
const prevPos = new THREE.Vector3();
function raceTick(dt) {
  if (paused) return;
  race.time += race.started && !race.finished ? dt : 0;
  if (!race.started) {
    race.countdown -= dt;
    const c = Math.ceil(race.countdown);
    if (c !== lastCount && c > 0) { audio.countdown(c); lastCount = c; }
    hud.bigText(c > 0 ? String(c) : '');
    if (race.countdown <= 0) { race.started = true; audio.go(); hud.bigText('GO!'); setTimeout(() => hud.bigText(''), 800); }
  }
  // player
  const inp = race.started && !race.finished ? (Q.has('autopilot') ? autopilot() : readInput(dt)) : { steer: 0, pitch: 0, pump: 0, jump: 0, drop: 0, brake: 0, flap: 0 };
  Object.assign(player.input, inp);
  player.storm = storms.intensity(player.pos.x, player.pos.y, player.pos.z);
  updateTornado(player, dt);
  player.boostStacks = race.boost.n;
  prevPos.copy(player.pos);
  player.step(dt);
  collide(player);
  race.boost.step(dt);
  const got = pickups.collect(player.pos, player.M.halfW + 14);
  if (got) { race.boost.add(got); audio.pickup(race.boost.n); hud.stackTick(race.boost.n); }
  if (race.mode === 'endless') return endlessTick(dt);
  if (race.mode === 'lone') return loneTick(dt);
  // gates
  const g = gates.list[race.nextGate];
  let res = gates.crossed(g, prevPos, player.pos);
  if (res !== 'hit') {
    // gates guide the line, they don't fence it in: the one after next counts too if you skip ahead
    const g2 = gates.list[(race.nextGate + 1) % gates.list.length];
    if (gates.crossed(g2, prevPos, player.pos) === 'hit') { race.skipped = (race.skipped || 0) + 1; race.nextGate = (race.nextGate + 1) % gates.list.length; res = 'hit'; }
  }
  if (res === 'hit') {
    race.gateT = 0;
    race.gatesPassed++; race.nextGate = (race.nextGate + 1) % gates.list.length; audio.checkpoint();
    player.gateBurst = 1; // a shove of speed for clearing a gate cleanly
    const n = gates.list.length;
    if (race.gatesPassed === race.laps * n + 1) { race.finished = true; race.finishTime = race.time; audio.finish(placeOf(player)); hud.flash('FINISH!', 3); setTimeout(showResults, 2500); }
    else if (race.gatesPassed > 1 && (race.gatesPassed - 1) % n === 0) hud.flash(`Lap ${(race.gatesPassed - 1) / n + 1}`, 1.6);
  } else if (res === 'miss') { race.missT = 2.5; audio.wrongWay(); }
  race.missT -= dt;
  // stuck against a canyon wall or stalled out on the sand away from the course: put the racer back
  race.stuckT = (player.speed < 12 && player.mode !== 'surf') || player.onWall ? (race.stuckT || 0) + dt : 0;
  race.gateT = (race.gateT || 0) + (race.started ? dt : 0);
  if (race.started && !race.finished && (race.stuckT > 5 || race.gateT > 75)) { race.stuckT = 0; race.gateT = 0; resetToGate(); }
  // rivals: cloth on the two nearest
  const byDist = rivals.map((r) => [r, r.pos.distanceToSquared(camera.position)]).sort((a, b) => a[1] - b[1]);
  const pTotal = playerTotal();
  for (const [r, d2] of byDist) {
    const rub = Math.max(-0.08, Math.min(0.1, (pTotal - r.total) / 2500 * 0.08));
    r.step(dt, { started: race.started && !(r.finished), rubber: rub, cloth: d2 < 380 * 380 && byDist.indexOf(byDist.find((x) => x[0] === r)) < 2 && (frameNo + rivals.indexOf(r)) % 2 === 0 });
    r.ship.root.visible = d2 < 1500 * 1500;
    r.lod?.set(d2 > 240 * 240);
    if ((frameNo & 15) === 0) { const near = d2 < 260 * 260; if (r._cast !== near) { r._cast = near; r.ship.root.traverse((o) => { if (o.isMesh) o.castShadow = near; }); } }
    const n = pickups.collect(r.pos, r.M.halfW + 14, r.name); if (n) r.boost.add(n);
    if (!r.finished && r.total >= race.laps * COURSE.length) { r.finished = true; r.finishTime = race.time; }
    if (r.finished) r.speed *= 0.995;
  }
  // order
  race.order = racers.slice().sort((a, b) => scoreOf(b) - scoreOf(a));
}
// Tornado struggle: inside a funnel the ship is pulled in, spun and lifted. Thrust (pump, flap,
// boost) buys an exit; a stalled ship is dragged to the core and wrecked.
const _tc = new THREE.Vector3();
function updateTornado(c, dt) {
  const g = tornadoes.grip(c.pos.x, c.pos.y, c.pos.z);
  c.tornado = g;
  player.tornadoGrip = g;
  if (g <= 0.02) { c.gustAcc.set(0, 0, 0); race.tornadoSev = Math.max(0, (race.tornadoSev || 0) - dt * 0.8); return; }
  const near = tornadoes.nearest(c.pos.x, c.pos.z).cell;
  if (!near) return;
  _tc.set(near.x - c.pos.x, 0, near.z - c.pos.z);
  const d = Math.max(1, _tc.length());
  _tc.divideScalar(d);
  const spin = Math.sign(near.spin) || 1;
  // inward draw, tangential swirl and lift, all scaled by how deep in the ship is
  c.gustAcc.set(
    _tc.x * g * 44 + -_tc.z * spin * g * 26,
    g * 20,
    _tc.z * g * 44 + _tc.x * spin * g * 26,
  );
  const push = Math.min(1, (c.input.flap || 0) + (c.input.pump || 0) + (c.boostStacks > 0 ? 0.6 : 0));
  const fight = 0.1 + 0.55 * push + 0.25 * Math.min(1, c.speed / 80);
  race.tornadoSev = Math.min(1.6, (race.tornadoSev || 0) + dt * (1.15 * g - fight));
  shake = Math.max(shake, g * 0.9);
  if (race.tornadoSev >= 1) {
    race.tornadoSev = 0;
    hud.flash('TORNADO — wrecked', 2.4, 'warn');
    audio.impact(0.9);
    resetToGate();
  }
}
// Lone run: distance, a sun that sinks, and the option to keep drifting past the sunset.
function loneTick(dt) {
  if (race.finished) { race.finishTime = race.time; return; }
  race.distance += player.speed * dt / 1000;
  race.sunT = Math.min(1, race.time / race.sunset);
  makeSun(race.sunT);
  race.stuckT = (player.speed < 10 && player.mode !== 'surf') || player.onWall ? (race.stuckT || 0) + dt : 0;
  if (race.stuckT > 6) { race.stuckT = 0; resetToGate(); }
  if (race.sunT >= 1) {
    race.finished = true;
    const best = Math.max(race.best || 0, race.distance);
    try { localStorage.setItem('sod-lone-best', best.toFixed(1)); } catch {}
    race.best = best;
    audio.finish(1);
    hud.flash('Sunset — ' + race.distance.toFixed(1) + ' km', 3.5);
    setTimeout(showLoneResults, 2200);
  }
}

function showLoneResults() {
  if (!race || race.mode !== 'lone') return;
  const best = Math.max(race.best || 0, race.distance);
  results.innerHTML = `<div class="res-card"><h2>The sun is down</h2>
    <p class="note">${race.distance.toFixed(1)} km through ${race.region?.name || 'the desert'} in ${fmtTime(race.time)}</p>
    <p class="note">best drift ${best.toFixed(1)} km</p>
    <div class="res-btns"><button id="again">Drift again ⏎</button><button id="menu">Change ship or region</button></div></div>`;
  results.classList.remove('hidden');
  results.querySelector('#again').onclick = () => startLone(race.region?.id || 'dunes');
  results.querySelector('#menu').onclick = () => toMenu();
  if (document.pointerLockElement) document.exitPointerLock();
}

function playerTotal() {
  const n = gates.list.length, L = COURSE.length;
  const near = nearestOnCourse(player.pos.x, player.pos.z, race.sHint, 50); race.sHint = near.i;
  if (race.gatesPassed === 0) return near.p.s - (near.p.s > L / 2 ? L : 0);
  const k = race.gatesPassed - 1, gs = gates.list[k % n].s, base = Math.floor(k / n) * L + gs;
  let ds = near.p.s - gs; if (ds < -L / 2) ds += L; if (ds > L / 2) ds -= L;
  return base + Math.max(0, Math.min(L / n * 1.2, ds));
}
function scoreOf(r) {
  if (r.isPlayer) return race.finished ? 1e9 - race.finishTime : playerTotal();
  return r.rival.finished ? 1e9 - r.rival.finishTime : r.rival.total;
}
function placeOf(p) { return race.order.findIndex((r) => (p === player ? r.isPlayer : r.rival === p)) + 1 || 1; }

function showResults() {
  if (!race) return;
  const rows = racers.map((r) => {
    let t;
    if (r.isPlayer) t = race.finishTime;
    else if (r.rival.finished) t = r.rival.finishTime;
    else t = race.time + (race.laps * COURSE.length - r.rival.total) / Math.max(30, r.rival.speed);
    return { ...r, t, est: !r.isPlayer && !r.rival.finished };
  }).sort((a, b) => a.t - b.t);
  results.innerHTML = `<div class="res-card"><h2>Race results</h2><ol>${rows.map((r) => `<li class="${r.isPlayer ? 'me' : ''}"><i style="background:${r.color}"></i><b>${r.name}</b><span>${fmtTime(r.t)}${r.est ? ' *' : ''}</span></li>`).join('')}</ol><p class="note">* projected from current pace</p><div class="res-btns"><button id="again">Race again ⏎</button><button id="menu">Change ship</button></div></div>`;
  results.classList.remove('hidden');
  results.querySelector('#again').onclick = () => startRace(race.laps);
  results.querySelector('#menu').onclick = () => toMenu();
  if (document.pointerLockElement) document.exitPointerLock();
}

// ---------- camera
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function updateCamera(dt) {
  const c = player, L = c.M.L;
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(c.quat);
  const vdir = c.vel.lengthSq() > 25 ? c.vel.clone().normalize() : fwd.clone();
  const dir = fwd.clone().lerp(vdir, 0.5); dir.y *= 0.5; dir.normalize();
  const push = 1 + Math.min(0.35, c.speed / 420);
  const dist = ([1.15, 1.9, 1.3][camMode] * L + 26) * push, height = ([0.32, 0.5, 0.15][camMode] * L + 9) * (1 + (push - 1) * 0.6);
  const side = camMode === 2 ? new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(L * 1.1) : new THREE.Vector3();
  const want = c.pos.clone().addScaledVector(dir, -dist).add(side); want.y += height;
  const ground = terrain.heightAt(want.x, want.z) + 4; if (want.y < ground) want.y = ground;
  const look = c.pos.clone().addScaledVector(fwd, L * 0.45); look.y += L * 0.08;
  const k = camSnap ? 1 : 1 - Math.exp(-dt * 4.5);
  camPos.lerp(want, k); camLook.lerp(look, camSnap ? 1 : 1 - Math.exp(-dt * 8)); camSnap = false;
  camera.position.copy(camPos);
  const st = c.storm, sh = shake * 1.6 + st * 0.6 + c.boostLevel * 0.15;
  camera.position.x += (Math.random() - 0.5) * sh; camera.position.y += (Math.random() - 0.5) * sh;
  shake *= Math.exp(-dt * 5);
  camera.lookAt(camLook);
  const roll = new THREE.Euler().setFromQuaternion(c.quat, 'YXZ').z;
  camera.rotateZ(-roll * 0.25);
  const fov = 58 + Math.min(30, c.speed * 0.17) + c.boostLevel * 3;
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }
}

function menuCamera(dt) {
  if (!preview) return;
  previewAz += dt * 0.12;
  const p = preview.ship.root.position, L = preview.M.L, sz = preview.M.size, d = Math.max(sz.x, sz.y, sz.z) * 1.7 + 30;
  camera.position.set(p.x + Math.sin(previewAz) * d, p.y + d * 0.22, p.z + Math.cos(previewAz) * d);
  const cy = (preview.M.box.min.y + preview.M.box.max.y) / 2;
  camera.lookAt(p.x - Math.cos(previewAz) * d * 0.12, p.y + cy, p.z + Math.sin(previewAz) * d * 0.12);
  if (camera.fov !== 42) { camera.fov = 42; camera.updateProjectionMatrix(); }
  // the preview ship rides the breeze: rig animation plus cloth in the real wind
  const e = preview;
  if (e.rig) { e.rig.setControl({ roll: 0, pitch: 0, flap: (Math.sin(performance.now() / 2600) > 0.6) ? 0.7 : 0 }); e.rig.update(dt); }
  const out = [0, 0, 0]; wind.sample(p.x, p.y, p.z, out);
  const inv = e.ship.root.quaternion.clone().invert(), a = new THREE.Vector3(...out).applyQuaternion(inv), gv = new THREE.Vector3(0, -9.81, 0).applyQuaternion(inv);
  for (const m of e.ship.kit.membranes) { m.sampleAir((q, r) => { r[0] = a.x; r[1] = a.y; r[2] = a.z; return r; }); m.computeAero(dt, performance.now() / 1000, e.ship.com); m.step(dt, 3, 3, [gv.x, gv.y, gv.z]); }
  e.ship.sync();
}

// ---------- atmosphere per frame
const stormCol = new THREE.Color(PALETTE.storm), duskCol = new THREE.Color(0x53303a), _col = new THREE.Color();
let stormCam = 0;
const atmo = {}; let atmoRegion = REGIONS[0];
// the sky, haze and lights follow whichever region the camera is flying through, then the storm on top
function updateAtmos(dt) {
  const s = storms.intensity(camera.position.x, camera.position.y, camera.position.z);
  stormCam += (s - stormCam) * Math.min(1, dt * 1.5);
  const st = stormCam;
  atmosphereAt(camera.position.x, camera.position.z, atmo);
  atmoRegion = regionAt(camera.position.x, camera.position.z);
  const F = atmo.fog, L = atmo.light, S = atmo.sky;
  scene.fog.near = F.density + st * st * 0.022;
  scene.fog.far = F.scale + st * 600;
  const dusk = race && race.mode === 'lone' ? (race.sunT || 0) : 0;
  _col.copy(S.haze).lerp(duskCol, dusk * 0.5).lerp(stormCol, Math.min(1, st * 1.2));
  scene.fog.color.copy(_col); U.fogColor.value.copy(_col);
  U.storm.value = st;
  const su = sky.material.uniforms;
  su.zenith.value.copy(S.zenith); su.horizon.value.copy(S.horizon);
  su.uSunCol.value.copy(S.hazeSun);
  lights.sun.intensity = L.sun * (1 - st * 0.7) * (1 - 0.7 * (race && race.mode === 'lone' ? (race.sunT || 0) : 0));
  lights.sun.color.copy(L.sunCol);
  lights.hemi.intensity = L.hemi * (1 - st * 0.3);
  lights.hemi.color.copy(L.hemiSky); lights.hemi.groundColor.copy(L.hemiGround);
  lights.bounce.intensity = L.bounce;
  const w = [0, 0, 0]; wind.sample(camera.position.x, camera.position.y, camera.position.z, w);
  sand.mat.uniforms.uCol.value.copy(_col).multiplyScalar(0.95);
  sand.update(dt, camera.position, w, Math.min(1, st * 1.3), terrain.heightAt(camera.position.x, camera.position.z));
  return st;
}

// ---------- main loop
let acc = 0, last = performance.now(), frameNo = 0, fpsT = 0, fpsN = 0, fps = 60, dprT = 0;
const perf = { fps: 0, sim: 0, render: 0 }; window.__perf = perf;
const fpsEl = Q.has('fps') ? Object.assign(document.createElement('div'), { className: 'fps' }) : null; if (fpsEl) ui.appendChild(fpsEl);
function loop(now) {
  requestAnimationFrame(loop);
  const dtR = Q.has('capture') ? 1 / (+Q.get('capture') || 30) : Math.min(0.1, (now - last) / 1000); last = now; frameNo++;
  const t0 = performance.now();
  U.time.value += dtR;
  wind.step(dtR); storms.step(dtR, (x, z) => terrain.heightAt(x, z)); tornadoes.step(dtR, (x, z) => terrain.heightAt(x, z));
  pickups.update(dtR, U.time.value);
  world.step(dtR, (x, y, z, o) => wind.sample(x, y, z, o), camera.position);
  regions.update(dtR, U.time.value, (x, y, z, o) => wind.sample(x, y, z, o), camera.position);
  if (state === 'race' && race) {
    acc += dtR;
    let n = 0;
    while (acc >= DT && n < 3) { raceTick(DT); acc -= DT; n++; }
    if (n === 3) acc = 0;
    updateCamera(dtR);
    gates.cam = camera.position; if (race.mode === 'race') gates.highlight(race.nextGate, U.time.value);
    const st = updateAtmos(dtR);
    spray.update(dtR, player, terrain);
    streaks.update(dtR, player.speed, player.vCruise);
    const hd = player.heading, fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(player.quat);
    const lone = race.mode === 'lone';
    const g = gates.list[lone ? 0 : race.nextGate];
    const surf = player.mode === 'surf' || (player.mode === 'launch' && player.contact > 0);
    let prompt = '';
    if (race.started && player.mode === 'surf') prompt = player.speed > player.vTakeoff * 0.85 ? '<kbd>Space</kbd> TAKE OFF' : player.speed < 8 ? '<kbd>W</kbd> pump the sails to get moving' : '';
    let warn = '';
    if (player.tel.stall > 0.4) warn = 'STALL — nose down';
    else if (st > 0.35) warn = 'SANDSTORM — turbulence';
    else if ((player.tornado || 0) > 0.12) warn = 'TORNADO — throttle out';
    else if (race.missT > 0) warn = 'MISSED GATE — turn back';
    else if (!lone && race.started && fwd.x * g.normal.x + fwd.z * g.normal.z < -0.3 && player.pos.distanceTo(g.pos) < 900) warn = 'WRONG WAY';
    hud.update({
      racers, player, gates, nextGate: race.nextGate, storms, time: race.time, lap: Math.max(0, Math.floor((race.gatesPassed - 1) / gates.list.length)), laps: race.laps,
      lone, endless: race.mode === 'endless', score: race.score || 0, best: race.best || 0, gates: race.gatesPassed || 0,
      regionName: race.region?.name || '', distance: race.distance || 0, sunset: race.sunset || 240, sunLeft: Math.max(0, (race.sunset || 240) - (race.time || 0)),
      position: placeOf(player), heading: hd, compass: THREE.MathUtils.radToDeg(Math.atan2(fwd.x, -fwd.z)), gateBearing: THREE.MathUtils.radToDeg(Math.atan2(g.pos.x - player.pos.x, -(g.pos.z - player.pos.z))),
      region: atmoRegion.name,
      draught: player.tornado || 0, draughtSev: race.tornadoSev || 0,
      speed: player.speed, agl: player.tel.agl, stacks: race.boost.n, decay: race.boost.decay, mode: surf ? 'SAND-SURF' : player.mode === 'launch' ? 'TAKE-OFF' : 'FLIGHT', prompt, warn, stall: player.tel.stall, order: race.order, dt: dtR,
    });
    audio.update(dtR, { speed: player.speed, airspeed: player.speed, surfing: surf && player.contact > 0, grounded: player.contact > 0, altitude: player.tel.agl, storm: st, boost: player.boostLevel, stacks: race.boost.n, stall: player.tel.stall, wingDeploy: player.rig ? player.rig.deploy : 0, sailLoad: player.tel.sailLoad, paused });
    lights.follow(player.pos);
  } else {
    streaks.update(dtR, 0, player?.vCruise || 60);
    menuCamera(dtR);
    updateAtmos(dtR);
    if (preview) lights.follow(preview.ship.root.position);
    audio.update(dtR, { speed: 6, airspeed: 6, surfing: false, grounded: true, altitude: 0, storm: 0, boost: 0, stacks: 0, stall: 0, wingDeploy: 1, sailLoad: 0.2, paused: false });
  }
  if (window.__freeCam) { const f = window.__freeCam; camera.position.set(f[0], f[1], f[2]); camera.lookAt(f[3], f[4], f[5]); if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); } }
  if ((frameNo & 7) === 0) { world.cull(camera.position); regions.cull(camera.position); }
  terrain.follow(camera);
  sky.position.copy(camera.position);
  const t1 = performance.now();
  renderer.render(scene, camera);
  const t2 = performance.now();
  perf.sim = perf.sim * 0.9 + (t1 - t0) * 0.1; perf.render = perf.render * 0.9 + (t2 - t1) * 0.1;
  fpsT += dtR; fpsN++;
  if (fpsT > 1) { fps = fpsN / fpsT; perf.fps = fps; fpsT = 0; fpsN = 0; if (fpsEl) fpsEl.textContent = `${fps.toFixed(0)} fps · sim ${perf.sim.toFixed(1)} ms · dpr ${dpr.toFixed(2)}`; }
  // adaptive resolution keeps the frame rate up on weaker GPUs
  dprT += dtR;
  if (dprT > 2 && !Q.has('dpr')) { dprT = 0; if (fps < 50 && dpr > 0.6) { dpr = Math.max(0.6, dpr - 0.15); renderer.setPixelRatio(dpr); resize(); } else if (fps > 58 && dpr < maxDPR) { dpr = Math.min(maxDPR, dpr + 0.1); renderer.setPixelRatio(dpr); resize(); } }
}

// ---------- boot
function simulate(sec) {
  const t0 = performance.now();
  for (let t = 0; t < sec; t += DT) { wind.step(DT); storms.step(DT, (x, z) => terrain.heightAt(x, z)); tornadoes.step(DT, (x, z) => terrain.heightAt(x, z)); raceTick(DT); }
  camSnap = true;
  return performance.now() - t0;
}
window.__game = { simulate, get state() { return state; }, get player() { return player; }, regions, REGIONS, TORNADO_FIELD, tornadoes, startEndless, get endless() { return endless; }, get race() { return race; }, get rivals() { return rivals; }, camera, scene, renderer, terrain, storms, gates, pickups, startRace, selectShip, keys, stick, perf };
await selectShip(selected);
loading.classList.add('hidden');
menu.show(true);
requestAnimationFrame(loop);
if (Q.get('mode') === 'endless') startEndless();
else if (Q.get('mode') === 'lone') startLone(Q.get('region') || 'dunes');
else if (Q.has('autostart')) startRace(qn('laps', 1));
window.__ready = true;
