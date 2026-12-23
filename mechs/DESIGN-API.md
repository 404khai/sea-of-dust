# Mech design API

A design is one ES module in `mechs/designs/` exporting a default object. `main.js` builds it once,
then calls `update()` every tick and `setPose()` when the dock changes state. Designs never touch
lighting, camera, post or UI — that is look-dev, and it is shared so every machine is judged under
the same sun.

```js
export default {
  id: 'kebab-case',          // URL key: mechs/?mech=<id>
  code: 'SX-04',             // painted unit number shown in the roster
  name: 'Display Name',
  role: 'One-line role',
  hue: '32',                 // roster thumb tint (HSL hue degrees)
  view:    { az: -46, el: 7, fov: 24, target: [0, 3.4, 0.5] },   // hero 3/4: az/el degrees, metres
  closeup: { az: -72, el: 4, fov: 20, target: [0.4, 4.8, 0.4] },  // the detail shot
  build() {
    const root = new THREE.Group();
    // ... assembly ...
    return {
      root,                     // the whole machine, origin on the ground between the feet
      update(dt, t, poseName),  // animate; t is seconds of sim time (deterministic)
      setPose(name),            // 'idle' | 'patrol' | 'work' | 'overdrive' (see state table below)
      telemetry(),              // { footSlip, groundErr, legReach, pistonOverlap, ... } numbers
      poses: ['idle', 'patrol', 'work', 'overdrive'],
      shake: () => 0,           // 0..1 camera jolt, drives a distance-attenuated tremor
    };
  },
};
```

## Conventions (do not break these)

* **Frame**: Y up, +Z is forward (the machine faces +Z), +X is the machine's left, metres, ground at
  y = 0. Never rotate `root` to "fix" a facing — set `view.az` instead.
* **Determinism**: no `Math.random`, `Date.now` or wall-clock time. Use `M.rng(seed)` and the `t`
  argument. Headless captures must be byte-identical between runs.
* **Offline**: no CDN, no external textures, no raw HTML sinks (no `innerHTML`). All textures are
  painted into canvases at load.
* **Rest pose**: the machine stands on both feet with `view.target` around chest height. Anything
  animated must settle back to the rest pose for `idle`.

## Kit quick reference (`mechs/engine/kit.js`, `import * as K`)

| Builder | Use |
| --- | --- |
| `K.box(w, h, d, { mat, pos, rot, bevel })` | bevelled block; **never** a razor-edged BoxGeometry |
| `K.plate(w, h, t, { mat, pos, rot })` | thin bevelled slab |
| `K.cutPlate(outline, t, { mat, pos, rot, bevel })` | extruded polygon plate — the workhorse for armour silhouettes (`outline` is `[[x,y],...]`) |
| `K.cyl(rTop, rBot, h, { mat, pos, rot, seg, chamfer })` | chamfered lathe cylinder |
| `K.lathe(points, { mat })`, `K.disc(r, t, ...)`, `K.torus(r, tube, ...)` | turned parts |
| `K.loftBody(stations, { mat, segU })` | swept superellipse volume (torsos, pods); stations `{ y, hw, hd, n, z }` |
| `K.girthBand(stations, y0, y1, { mat, lift, thick })` | lapped armour band wrapped around a loft |
| `K.boltRow(a, b, n, size, mat, normal)` / `K.boltRing(center, r, n, size, mat, normal)` | instanced fasteners |
| `K.slewRing(r, h, {...})`, `K.yoke({...})`, `K.trunnion({...})`, `K.clevis({...})` | real mounts (Law 2.2) |
| `K.actuator({ a, b, bodyR, rodR, bodyLen, mat, rodMat, capMat })` | hydraulic cylinder that aims itself; call `handle.update()` after moving `a`/`b` |
| `K.hose(points, r, mat)`, `K.spring(a, b, ...)`, `K.chain(a, b, n, r, mat)` | cable, coil spring, chain |
| `K.truss(a, b, { width, depth, mat })` | lattice girder |
| `K.louver(w, h, d, { mat, frameMat })`, `K.gratePanel(w, h, { mat })` | vented panels |
| `K.decal(w, h, tex, { pos, rot })` | stencil/decal plane (build the texture with `M.stencil` / `M.hazardTexture`) |
| `K.tarp(w, h, { mat })` | sagging canvas |

## Materials (`import * as M`)

Every material runs the same weathering shader (per-vertex cavity/curvature + object-space dust), so
use these classes and let the shader do the dirt:

| Class | Call | Calibrated floors |
| --- | --- | --- |
| painted enamel | `M.enamel(hex, { seed, chips, rust, rough })` | roughness 0.62–0.72, metalness ≤ 0.20, no clearcoat |
| enamel, new phase | `M.variant(mat, seed)` | clone with offset maps so plates never tile identically |
| structural steel | `M.steel(hex, { rough })` | roughness ≥ 0.50 |
| brass / bronze | `M.brass(hex)` | roughness 0.38–0.48, metalness 0.80–0.92 |
| piston rod | `M.chrome()` | roughness 0.14–0.24, metalness ≥ 0.92 |
| rubber | `M.rubber()` | roughness ≥ 0.85, metalness ≤ 0.06 |
| matte (bone, canvas) | `M.matte(hex, rough)` | roughness ≥ 0.62 |
| glass | `M.glass(hex)` | |
| emissive | `M.glow(hex, intensity)` | keep under the bloom threshold (~1.3) |
| decal | `M.decalMat(tex)` via `K.decal` | roughness ≥ 0.72, metalness ≤ 0.08 |

`M.palette` holds the Sea of Dust colours: ochre `0xb17c46`, oxide `0x8a3a26`, slate `0x4a5058`,
primer `0x5b6167`, bone `0xd6c6a2`, steel `0x3d4248`, brass `0xb08b45`.

## Rigging (`mechs/engine/rig.js`)

* `new LegRig({ hip: [x,y,z], l1, l2, side, pole: [0,0,1], ankleH })` — hip → thigh → knee → shin →
  ankle → foot chain. Hang limb meshes inside `.thigh` / `.shin` along −Y, then call
  `leg.solve(footTargetLocal, footYaw)` each frame. `leg.reach` reports how close to full extension
  the leg is (must stay under 1.0).
* `new FootPlant({ home, cycle, duty, stepH, stride, phase })` — the zero-slip stance machine.
  `plant.update(t, forwardUnit, speed, dt)` returns the foot target. It holds a world anchor for the
  whole stance phase and drags it backwards through body space as the machine advances, so a planted
  foot cannot slide.
* `new ChassisSpring()` — spring-damped vertical drop + pitch on footfall; `spring.kick(amount)` on
  landing, `spring.jolt` feeds `shake()`.
* `twoBoneIK(root, target, l1, l2, pole)` for arms and single legs.

## Pose states

Four states, same set on every machine, so the roster can be compared like for like:

| Pose | Meaning |
| --- | --- |
| `idle` | standing, weight settled, small breathing sway, head scanning |
| `patrol` | walking its circuit at 1.1–1.4 m/s, feet planting |
| `work` | crouched, tool/boom lowered, low stance |
| `overdrive` | braced or sprinting, maximum extension |

## What the gates check (`mechs/tools/capture.mjs`, `qa.mjs`)

`footSlip ≤ 0.0006`, `groundErr ≤ 0.001`, leg extension `legReach ≤ 1.0`, piston overlap ≥ 2.0
barrel radii, zero JS errors, zero off-host requests, zero 404s, and no geometry/texture growth over
six rebuild cycles. Every machine must also keep its articulated parts off each other across the full
pose sweep (`qa.mjs --poses 40`).
