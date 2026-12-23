// Runs inside the game page (see controls.mjs). Drives the real input path — keyboard events,
// the mouse stick and a fake gamepad — and checks that "right" turns the ship right as seen from
// the chase camera, in surf and in flight, and that surfing reaches take-off speed quickly.
(async () => {
  const fails = [], log = [];
  for (let i = 0; i < 600 && window.__game?.state !== 'race'; i++) await new Promise((r) => setTimeout(r, 100));
  const g = window.__game, p = g.player;
  const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code }));
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  let pad = null;
  navigator.getGamepads = () => [pad];
  const canvas = document.querySelector('canvas');
  Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => (mouse ? canvas : null) });
  let mouse = false;
  const sources = {
    key: (dir) => { const c = dir > 0 ? 'KeyD' : 'KeyA'; return { on: () => key('keydown', c), off: () => key('keyup', c) }; },
    arrow: (dir) => { const c = dir > 0 ? 'ArrowRight' : 'ArrowLeft'; return { on: () => key('keydown', c), off: () => key('keyup', c) }; },
    gamepad: (dir) => ({ on: () => { pad = { axes: [dir, 0], buttons: [] }; }, off: () => { pad = null; } }),
    mouse: (dir) => ({ on: () => { mouse = true; dispatchEvent(new MouseEvent('mousemove', { movementX: dir * 400 })); }, off: () => { mouse = false; g.stick.x = 0; g.stick.y = 0; } }),
  };
  // horizontal travel direction projected on the camera's screen-right axis (the test checks its change)
  const screenX = (cr) => { const v = p.vel, l = Math.hypot(v.x, v.z) || 1; return (v.x * cr[0] + v.z * cr[2]) / l; };
  const camRight = () => { const e = g.camera.matrixWorld.elements; const l = Math.hypot(e[0], e[2]) || 1; return [e[0] / l, 0, e[2] / l]; };
  const level = () => {
    const h = p.heading, sp = Math.max(p.speed, p.vCruise);
    p.quat.setFromAxisAngle(p.vel.clone().set(0, 1, 0), h); p.omega.set(0, 0, 0);
    p.vel.set(Math.sin(h) * sp, 0, Math.cos(h) * sp);
    p.pos.y = Math.max(p.pos.y, g.terrain.heightAt(p.pos.x, p.pos.z) + 150);
  };
  const bankOf = () => new (g.camera.rotation.constructor)().setFromQuaternion(p.quat, 'YXZ').z;
  const start = (label) => {
    if (label === 'flight') { level(); g.simulate(0.3); }
    else { p.place(surfAt[0], surfAt[1], surfAt[2]); g.simulate(0.5); const h = p.heading; p.vel.set(Math.sin(h) * 30, 0, Math.cos(h) * 30); g.simulate(0.2); }
  };
  // one run from a fresh start: heading change and change in screen-space travel direction
  const run = async (label, src, dir, hold) => {
    start(label);
    await frame();
    const cr = camRight(), h0 = p.heading, sx0 = screenX(cr);
    const s = src && sources[src](dir);
    s?.on();
    for (let t = 0; t < hold; t += 0.1) { if (src === 'mouse') dispatchEvent(new MouseEvent('mousemove', { movementX: dir * 40 })); g.simulate(0.1); }
    s?.off();
    return [Math.atan2(Math.sin(p.heading - h0), Math.cos(p.heading - h0)), screenX(cr) - sx0];
  };
  const turnTest = async (label, src, dir, hold) => {
    // compare against the same run with no input, so wind or trim drift can't pass or fail the test
    const [bh, bx] = await run(label, null, 0, hold);
    const [rh, rx] = await run(label, src, dir, hold);
    const dh = rh - bh, sx = rx - bx;
    log.push(`${label} ${src} ${dir > 0 ? 'right' : 'left'}: heading ${(dh * 57.3).toFixed(0)}° screenX ${sx.toFixed(2)} bank ${(bankOf() * 57.3).toFixed(0)}° alt ${p.tel.agl.toFixed(0)} m`);
    // the ship's heading (atan2(x, z)) decreases when it turns toward the camera's right
    if (Math.sign(sx) !== Math.sign(dir) || Math.sign(-dh) !== Math.sign(dir) || Math.abs(dh) < 0.05) fails.push(`${label}: ${src} ${dir > 0 ? 'right' : 'left'} turned the wrong way (heading ${(dh * 57.3).toFixed(1)}°, screenX ${sx.toFixed(2)})`);
    g.simulate(src === 'mouse' ? 2 : 0.6);
  };
  g.simulate(4.2);
  // surf: pump on E to speed, and time it
  const surfAt = [p.pos.x, p.pos.z, p.heading];
  key('keydown', 'KeyE');
  let tTake = null;
  for (let t = 0; t < 10 && tTake === null; t += 0.1) { g.simulate(0.1); if (p.speed > p.vTakeoff * 0.85) tTake = t + 0.1; }
  log.push(`surf: take-off speed ${p.vTakeoff.toFixed(1)} m/s reached in ${tTake?.toFixed(1)} s on E`);
  if (tTake === null || tTake > 5) fails.push(`surf: take-off speed not reached within 5 s on E (${tTake})`);
  for (const src of ['key', 'arrow', 'gamepad', 'mouse']) for (const dir of [1, -1]) await turnTest('surf', src, dir, 0.8);

  // W hops the hull off the sand, S tucks it down
  {
    p.place(surfAt[0], surfAt[1], surfAt[2]); g.simulate(0.6);
    p.vel.set(Math.sin(p.heading) * 34, 0, Math.cos(p.heading) * 34); g.simulate(0.1);
    const air0 = p.tel.agl; key('keydown', 'KeyW'); g.simulate(0.35); key('keyup', 'KeyW');
    const airHopped = p.tel.agl, vy = p.vel.y;
    g.simulate(1.2);
    log.push(`surf hop: W lifted ${(airHopped - air0).toFixed(1)} m, vy ${vy.toFixed(1)} m/s`);
    if (airHopped - air0 < 1 || vy <= 0.5) fails.push(`surf: W did not hop the hull (${(airHopped - air0).toFixed(2)} m, vy ${vy.toFixed(1)})`);
    p.place(surfAt[0], surfAt[1], surfAt[2]); g.simulate(0.6);
    p.vel.set(Math.sin(p.heading) * 34, 0, Math.cos(p.heading) * 34); g.simulate(0.1);
    const a0 = p.tel.agl; key('keydown', 'KeyS'); g.simulate(0.6); key('keyup', 'KeyS');
    const a1 = p.tel.agl;
    log.push(`surf tuck: S held the hull at ${a1.toFixed(1)} m (was ${a0.toFixed(1)})`);
    if (a1 > a0 + 1.5) fails.push(`surf: S lifted the hull instead of tucking it (${a0.toFixed(1)} -> ${a1.toFixed(1)})`);
  }

  // flight: take off on Space, climb out, then test the same inputs
  key('keydown', 'Space'); p.takeoff();
  for (let t = 0; t < 8 && p.mode !== 'flight'; t += 0.25) g.simulate(0.25);
  key('keyup', 'KeyE'); g.simulate(3); key('keyup', 'Space'); g.simulate(1.5);
  log.push(`flight: mode ${p.mode}, ${p.tel.agl.toFixed(0)} m above ground`);
  if (p.mode !== 'flight') fails.push(`flight: never got airborne (mode ${p.mode})`);
  else {
    for (const src of ['key', 'gamepad', 'mouse']) for (const dir of [1, -1]) await turnTest('flight', src, dir, 1.4);

    // W climbs, S dives — the mapping Khai asked for. Measured against a no-input run so a glide
    // that is already sinking can't decide the result.
    const altRun = async (code) => {
      level(); g.simulate(0.3);
      const a0 = p.tel.agl;
      if (code) key('keydown', code);
      g.simulate(2.6);
      if (code) key('keyup', code);
      return { da: p.tel.agl - a0, vy: p.vel.y };
    };
    // W must climb and S must sink, compared with each other as well as with the glide: some hulls
    // carry so much lift at cruise that the no-input glide is already zooming upward.
    const base = await altRun(null);
    const results = {};
    for (const code of ['KeyW', 'KeyS']) results[code] = await altRun(code);
    for (const code of ['KeyW', 'KeyS']) {
      const r = results[code], da = r.da - base.da;
      log.push(`flight ${code}: altitude ${da > 0 ? '+' : ''}${da.toFixed(1)} m vs glide, vy ${r.vy.toFixed(1)} (glide ${base.vy.toFixed(1)})`);
    }
    if (results.KeyW.vy < 2) fails.push(`flight: W did not climb (vy ${results.KeyW.vy.toFixed(1)} m/s)`);
    if (results.KeyS.vy > -2) fails.push(`flight: S did not dive (vy ${results.KeyS.vy.toFixed(1)} m/s)`);
    if (results.KeyW.vy - results.KeyS.vy < 10) fails.push(`flight: W and S barely differ (${(results.KeyW.vy - results.KeyS.vy).toFixed(1)} m/s)`);
    // Shift must flap like Space
    const shift = await altRun('ShiftLeft');
    const dShift = shift.da - base.da;
    log.push(`flight Shift: altitude ${dShift > 0 ? '+' : ''}${dShift.toFixed(1)} m vs glide while flapping`);
    if (dShift < 3) fails.push(`flight: Shift did not flap (${dShift.toFixed(1)} m vs glide)`);
  }
  return { fails, log };
})().catch((e) => ({ fails: [`error: ${e?.stack || e}`], log: [] })).then((r) => { window.__controlsResult = { ship: new URLSearchParams(location.search).get('ship'), ...r }; });
