# Sea of Dust — Dune Regatta

A browser race built on the airship wind tunnel in `../airships/`. Pick one of the seven sculpted
ships, sand-surf off the start line, deploy the articulated wings and race six AI rivals through
canyons, arches, a buried skeleton and temple ruins while sandstorms roll across the map.

Run it offline (no build step, no CDN): `node game/serve.mjs` then open `http://localhost:5320/game/`.

## Controls
| | Sand | Air |
|---|---|---|
| A / D, mouse X | carve | bank (coordinated turn) |
| W / ↑ | hop the hull off the sand | climb |
| S / ↓ | tuck down onto the sand | dive |
| E | pump the sails (accelerate) | — |
| Space or Shift | take off (above take-off speed) | hold to flap (pumping thrust) |
| F | — | fold wings and land |

R resets to the last gate (in Lone it restarts the drift), C cycles cameras, M mutes, I inverts mouse Y,
H hides the controls card, Esc pauses. Click the canvas to capture the mouse. Gamepad: left stick, A flap/take off, RT pump, LT brake, B fold.

## Modes
- **Race** — the gates, the timer and six rivals. Gates guide the line rather than fencing it in: skipping
  one and taking the next still counts, it just costs you the speed burst.
- **Lone** — no gates and no rivals. Pick a region to start in and drift while the sun goes down; the HUD
  counts the kilometres and your distance record is kept in `localStorage`.

## Regions
The map is one heightfield wearing four faces, blended by a mask texture: the desert, the **Sunken City**
(a terraced basin with colonnades, glowing crystal gardens and waterfalls), the **Green Hollow** rainforest,
and the **White Waste** ice field. Each has its own ground shader, sky, haze and light. The south-west
quadrant holds the tornado field. `game/dev/regions.html?region=<id>` is the bench for them.

In a tornado the hull is grabbed, spun and lifted and the controls go slack; the TORNADO bar fills while
you fight it, and pumping, flapping or a stack of shards is what carries you out. Stay in and it wrecks
you back to the last gate.

## How it works
- `world/terrain.js` — 1024² heightfield over 6.1 km: barchan dunes, terraced mesas and canyons carved
  along the course spline. A camera-centred warped grid (1.5 m → 45 m spacing) is displaced on the GPU.
  The sand shader adds two scales of wind ripples, sun glints, slope/lee colouring, stratified red rock
  and drifting sand sheets; `world/atmosphere.js` patches three's fog chunks with an analytic height fog.
- `craft/craft.js` — the player's rigid body. Surf: hull contact springs, low longitudinal / high lateral
  sand friction (carving keeps most of the speed), sail pull, W pumps, downhill dunes add speed. Flight: every membrane's `computeAero` in the per-particle apparent wind gives
  lift, drag and stall; the lift is scaled per ship so its hull mass flies at its cruise speed.
- `craft/wingrig.js` — articulated wings (shoulder, elbow, wrist, finger ribs, hydraulic brace) written
  into the membrane rest shapes each frame; sails furl and set.
- `world/storms.js` — drifting storm cells: vortex + 3D turbulence in the wind field, heavy fog, particles.
- `ai.js` — rivals follow the course with a speed/energy model and run cloth when near the camera.
- `audio.js` — procedural WebAudio (wind, sand hiss, storm, flaps, sail snaps, chimes, fanfare).
- `dev/*.html` — test benches for terrain, landmarks, the wing rig and the audio engine.
- `test/controls.mjs` — regression test: headless Chrome drives keyboard, arrows, mouse and a fake gamepad for
  every ship and asserts right input turns right (as seen from the chase camera) in surf and flight, and that
  surfing reaches take-off speed within 5 s. Run `node game/test/controls.mjs [shipId ...]` (`CHROME=` to override).

URL flags: `?ship=<id>` preselect, `?autostart=1`, `?laps=N`, `?fps=1` overlay, `?dpr=1` fixed resolution,
`?autopilot=1` the player flies itself (testing / captures).
