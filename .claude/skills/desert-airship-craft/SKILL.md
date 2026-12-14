---
name: desert-airship-craft
description: Turn desert-airship concept art (sky-galleons, sand-skiffs, junk and lateen sky-ships, batten-fin clippers, manta and bird barges, dragon and shark-prow raiders) into offline WebGL2 / Three.js browser models whose sails, wings and fins are pushed around by a live wind field. Covers the reference-to-model procedure, part and rigging conventions, materials and weathering, the wind / lift-drag / cloth / hull-response system, airflow visualisation, controls, headless validation and known pitfalls. Use it whenever someone wants to model, rig, compare against a reference, or simulate wind on airships, sky-ships, wing-sails or battened membranes in the browser.
---

# Desert Airship Craft

Build airships that read like the concept art at a glance and then *behave* like canvas, timber and
rope in moving air: sails belly and luff, battens bend, pennants stream, the hull heels and sways
when a gust lands. Everything runs offline in the browser from a static folder.

The skill ships a working engine, an app shell, a ship template and QA scripts. Do not rewrite the
engine per ship; write ship files. Every rule below came from building the seven reference ships in
`references/` (see `references/reference-breakdowns.md`), and the pitfalls section lists what
actually went wrong.

```
desert-airship-craft/
  SKILL.md                         this procedure
  references/
    reference-breakdowns.md        silhouette reads + build notes for the 7 reference ships
    aerodynamics-and-rigging.md    the maths: wind field, lift/drag, Verlet cloth, hull springs
  templates/
    engine/                        wind.js membrane.js sails.js kit.js hullbody.js ship.js flow.js textures.js
                                   (needs vendor/three/addons: OrbitControls, RoundedBoxGeometry, GTAO, bloom, output)
    app/                           index.html style.css main.js ships/index.js ships/_template.js
  scripts/
    scaffold.mjs                   copy app + engine into a folder and vendor Three.js
    serve.mjs                      zero-dependency static server, 127.0.0.1 only
    check.mjs                      static gate: offline URLs, DOM sinks, determinism, ship fields
    capture.mjs                    headless Chrome renders (wind off / on / --stress) + runtime QA gate
    fps.mjs                        real (visible) Chrome window frame-rate + physics-cost gate
```

## Hard rules

1. **Offline at runtime.** Three.js is vendored into `vendor/three/` and mapped with an import map.
   No CDN, no web fonts, no remote textures. Textures are painted into canvases at load
   (`engine/textures.js`). `check.mjs` and `capture.mjs` both fail on off-host requests.
2. **One frame, one unit.** Y up, +Z is the bow, +X is starboard, metres. Ship files never rotate the
   root to "fix" a facing; set the camera `view` instead.
3. **Deterministic.** No `Math.random`, `Date.now` or wall-clock time in `engine/` or `ships/`. Use
   `rng(seed)` and simulation time. Headless renders must be repeatable.
4. **No raw HTML sinks.** UI is built with `createElement` / `textContent` only.
5. **Air acts on surfaces, not on the hull directly.** Every sail, wing, fin and pennant is a
   `Membrane`; the hull only moves because those surfaces push it.

## Procedure: reference image to browser model

Work through the steps in order. Each step ends in something you can check.

### 1. Read the reference and write the silhouette read

Open the image and fill in the header comment of `templates/app/ships/_template.js` *before any
geometry*:

- **Hull**: overall length, fattest beam, sheer line (where is it tall, where is it low), prow
  shape (canopy, beak, jaw, spike, hook), and stern shape.
- **Lifting surfaces**: count them. For each one, decide its type (table below), what it is
  attached to, which way it rakes, and roughly how big it is compared with the hull. Concept
  artists exaggerate sails, so measure them against the hull in the image and don't shrink them.
- **Accents**: portholes, figurehead, oars, cannons, lanterns, pennants, insignia. Write the
  palette down as hex.
- **Camera**: which side of the ship faces the viewer, whether the bow points left or right, and
  whether we look up or down at it. This becomes `view`.

Scale: pick the hull length first (most references read as 20–45 m) and measure everything else in
"hull lengths" off the image.

| What you see | Builder | Grid meaning | Typical pins |
| --- | --- | --- | --- |
| Fore-and-aft sail on a mast: lug, gaff, lateen, jib, triangle | `quadSail` | u = luff→leech, v = foot→head | `luff: 1`, plus `head: 1` if there is a yard |
| Junk or batwing sail with full-width battens | `quadSail` + `battens: n` | batten rows are constant v | `luff: 1`, `battenK 0.45–0.6` |
| Fan / bat-wing fin with ribs from one hub (Dauntless) | `fanFin` | u = radial, v = angle | hub pinned; batten rows stiff |
| Wing with a leading-edge spar and chord ribs (manta) | `wing` | u = chord, v = span | root chord pinned, leading edge `flex` toward the tip |
| Crescent or curved-mast sail | `customSail` with your own `(u, v) => [x,y,z]` | as quadSail | as quadSail |
| Streamer, flag, feather | `k.pennant` | u = length | u = 0 pinned |
| Truly rigid plate: armour fin, oar blade, tail spike | `k.panel` (not a membrane) | — | — |

### 2. Scaffold (once per project)

```bash
node .claude/skills/desert-airship-craft/scripts/scaffold.mjs airships   # app + engine + vendored three
node .claude/skills/desert-airship-craft/scripts/serve.mjs . 5317        # http://127.0.0.1:5317/airships/
```

Keep the reference images in a folder the server can reach (for example `references/` next to the
app) so the HUD can show them beside the model.

### 3. Hull: loft from stations

`k.hull({ stations, mat, deckMat })` lofts a Catmull-Rom hull through cross-sections ordered from the
stern (−z) to the bow (+z). Each station is `{ z, hw, top, bot, vee, wall }`:

- `hw` is the half-beam, `top` the gunwale height, `bot` the keel.
- `vee` sets the section shape: below 1 is boxy or bulbous, 1 is elliptical, above 1 is a V keel.
- `wall` below 1 gives flat sides.
- Use 5–7 stations, ending in `hw ≈ 0.15–0.4` at both ends so the hull closes.
- A raised stern or bow is a `top` change, not an extra mesh.
- Use `closeTop: true` for a closed fuselage or dome (the manta's tapestry dome).
- To get a two-tone hull, loft a second hull just outside the first with a different material and
  `obstacle: false` (the dragon's red belly, the shark's iron underbody).

`hull()` also builds the trim that makes a hull read as finished instead of as a primitive:

- `rail: mat, railHeight` adds a gunwale cap, instanced stanchions and a top rail.
- `keel: mat` runs a keel along the bottom.
- `wales: [{ s, r, mat }]` adds mouldings that follow the hull surface.
- `rivets: { s: [...], spacing, r, mat }` adds instanced rivet rows.

`s` is the section fraction: 0 is the starboard gunwale, 0.5 the keel and 1 the port gunwale. The
returned handle has `at(t, s)` and `normalAt(t, s)` for placing anything on the surface, such as
portholes, eyes, teeth and gill plates. `k.strakeOn` and `k.rivetsOn` work on any hull or loft.

**Organic parts are lofts, never raw spheres.** Use `k.loft({ stations, position, rot, pivot })` (a
closed hull) for skulls, jaws, beaks, heads, nacelles, pods and domes. Curve a beak downward by
lowering `top` and `bot` station by station. `rot` turns the part about `pivot`, which defaults to
the first station's centre, so a lower jaw hinges at its back end. Teeth go on the loft edge with
`loft.at(t, s)`; for a closed loft, `s = 0.25` is the underside and `0.75` the top.

**Architecture is never a bare box or cylinder.** Use these helpers instead:

| Instead of | Use |
| --- | --- |
| box deckhouse or stern castle | `k.cabin({ profile: [[z, y], ...], width, mat, trim })`: a side-elevation outline (curved roofs, raked ends) extruded across the beam with 3-segment bevels and plank UVs |
| windows as flat squares | `k.pane(pos, normal, w, h, glow, frameMat)`: a glowing pane with an extruded frame and mullions |
| cylinder mast | `k.mast(a, b, r0, r1, mat, { hoops, hoopMat, cap, top })`: a tapered spar with iron hoops, a lathe cap and an optional fighting top |
| cylinder stack, barrel, hub or breech | `k.lathe(profile, a, b, mat)` and `k.barrel(pos, r, h, mat, hoopMat)` |
| sphere lamp | `k.lantern(pos, mat, color)`; `k.lanterns(a, b, n)` strings real lanterns |
| painted-on straps | `k.bandOn(H, t, r, mat)`: a transverse strap that follows the hull section |

Then add the rest of the superstructure with `box` (rounded bevels by default), `tube` (strakes,
tusks, prows, horns), `spar`, `cone`, `teeth`, `panel` (extruded plates, fins and crest blades),
`porthole` and `ratlines`. Use `k.both((s) => ...)` for anything mirrored port and starboard.
Ships read as finished when they also carry deck clutter: barrels, crates and coiled line.

### 4. Surfaces, spars and rigging (part and rigging rules)

- **Every membrane hangs from something solid.** Its pinned edge (anchor 1) has to sit on a mast, yard,
  boom, hub or hull spar. Draw that spar either as a static `k.spar` (masts) or with
  `sparMat` / `sparsOn`, where it rides on the cloth particles and bends with them (battens, ribs,
  wing leading edges). A sail that floats free of its spar is a defect.
- **Anchor stiffness is the rig.** The anchor `k(u, v)` pulls each particle back toward its rest pose
  on every substep:
  - `1` means pinned.
  - `0.4–0.6` is a batten or rib: stiff, but it still bends visibly.
  - `0.005–0.02` is free canvas, holding just enough shape not to collapse when the air is still.
  - On wings, the leading edge goes from `1` at the root to `flex` (0.25–0.35) at the tip, which is
    what makes a wing visibly flex under load.
- **Slack makes belly.** `slack` (1.02–1.035) makes the cloth slightly longer than its frame, so it
  can billow instead of having to stretch. `camber` pre-bellies the rest shape along `bellyDir`, so
  a sail still reads as cloth when the wind is off.
- **Ragged edges and holes come from one mask function.** Pass the same `tatter({...})` mask to the
  membrane and to its cloth (the builders do this for you). The texture's alpha test cuts the exact
  outline, and aerodynamics only counts the covered fraction of each cell. The mask options:
  - `leech` for a torn trailing edge
  - `crescent` for a scooped junk leech
  - `scallop` + `battens` for bat-wing edges between ribs
  - `holes` for shot-through canvas
- **Brace sails to show their face.** `quadSail({ brace })` swings a sail about its own luff, the
  mast it hangs on, like bracing a yard. Concept art almost always shows sails partly face-on;
  a centre-plane sail seen from three-quarters reads as a sliver.
- **Hang lug and lateen sails beside the mast.** When the luff isn't on the mast, offset the
  corners about 0.5 m to one side, or the mast pokes through the belly in dark stripes.
- **Grid resolution.** Use 8–14 cells on each side. Big sails get more, pennants get `nu 10, nv 2`. Keep
  the whole ship under roughly 2,500 particles.
- **Ropes are tension-aware.** `k.rope(a, b)` takes local points or `{ m, i, j }` membrane
  particles. A rope is drawn straight when its anchors pull it to its rest length and sags into a
  parabola when they move closer. Run stays from mastheads to the bow and stern, and run sheets to
  the sail clews and peaks; these are what make wind load readable.
- **Order inside `build`.** Build the hull, then rigid parts, then membranes, then pennants, then ropes.
  Ropes can only anchor to membranes that already exist.
- **Do not intersect.** Sail feet sit above deck furniture, tacks start above the gunwale, and
  ventral sails clear the keel. Sweep the wind from 0 to 35 m/s and turn the direction all the way
  round (step 7) to check for clipping.

### 5. Materials and weathering

| Surface | Helper | Calibration |
| --- | --- | --- |
| Timber hull, deck, spars | `k.wood(hex, { seed, planks, tar })` | colour, normal (plank grooves, grain, treenails) and roughness maps from one layout; metalness ≈ 0, no clearcoat |
| Sail canvas | `k.cloth({ color, seams, seamAxis, stains, stencil, patches, stripes, mask, translucency })` | roughness 0.88, double-sided, shadowSide double, alphaTest 0.5, plus thin-sheet translucency (0.45): light hitting the far face is transmitted, tinted by the cloth, so backlit sails glow and battens and stencils show as shadows. Don't fake it with emissive. |
| Iron and armour plate | `k.metal(hex, { plates: true, rust })` | plate seams and rivet bumps in the normal map, blotchy roughness; metalness 0.45–0.75 |
| Brass and bronze | `k.brass(hex)` | roughness 0.42, metalness 0.9, grit normal |
| Paint, bone, cordage | `k.matte(hex, rough)` / `k.cordage()` | roughness ≥ 0.55 (cordage 0.9), grit normal |
| Glass canopy | `k.glass(hex)` | physical clearcoat, opacity 0.55, env 1.6 |
| Ports, lanterns, eyes | `k.glow(hex)` / `k.porthole(..., { light })` | emissive only; at most 4 real point lights per ship |

- **Weathering is baked into vertex colours in object space** (`weather()` in `kit.js`). Dust collects
  on up-facing surfaces and grime on down-facing ones and toward the keel. Because it is anchored to
  the geometry, it never swims when the hull rolls. Tune it with `weatherOpts: { dust, grime }`.
- **Insignia are canvas stencils** (`stencil: (g, w, h) => {...}`), painted into the sail texture:
  sigils, skulls, crests, tapestry bands.

### 6. Look-dev and render (set in `main.js`; keep it)

Never judge a model under flat lighting. The app shell renders with:

- **Tone mapping**: ACES filmic at exposure 0.9 (`?tone=agx` switches to AgX, Blender's default,
  which reads washed out against a sand palette).
- **Sky**: a procedural sky dome (zenith to horizon to sand, plus a sun disc and glow). The same
  shader is baked to a PMREM `scene.environment` for image-based lighting at an intensity of 0.75.
- **Shadows**: a 4096² PCF-soft sun shadow map that follows the ship.
- **Post**: GTAO contact occlusion (radius 1.8 m), an UnrealBloom pass that only catches emissive
  ports and lanterns (threshold 0.95, strength 0.32), and exponential haze (`?haze=`). `?fx=0`
  turns the post stack off on weak GPUs.
- **Camera**: a 32° FOV `view` camera that matches the reference, plus a Turntable toggle.

All of it is vendored under `vendor/three/addons/`, mapped in the import map as `three/addons/`.

### 7. Wind, aerodynamics and hull response (the air system)

The full maths is in `references/aerodynamics-and-rigging.md`. `engine/ship.js` runs this order every
60 Hz tick (do not reorder it):

1. **Wind field** (`WindField.sample`). The air at any point is the sum of:
   - the mean wind (speed and the compass direction it blows *from*)
   - frozen turbulence carried along with the mean wind (gustiness)
   - travelling gust fronts (`burst()`)
   - the user's air-blower jet (a cone along the view ray)
2. **Apparent wind per particle.** The wind at the particle's world position, minus the hull's point
   velocity (v + ω × r), rotated into the ship frame.
3. **Lift and drag per cell.** `q = ½ρ|V|²A`. Lift acts perpendicular to the flow, on the downwind
   side of the cell normal; drag acts along the flow. The flat-plate curves are
   `C_L = 1.25 sin 2α` and `C_D = 0.05 + 1.25 sin²α`. Near zero incidence a travelling luff wave
   (`AERO.luff`) runs from the luff to the leech, which is the flutter you see.
4. **Hull integrates.** It sums the force and the torque about the centre of mass from every
   membrane, then integrates position and pitch/yaw/roll against buoyancy and trim springs.
   `HullBody.calibrate()` sets those springs from the ship's own sail area and centre-of-effort
   height, so every ship heels about 7–15° at 15 m/s without hand-tuning.
4b. **Sail-to-sail wind shading.** Every sail casts a widening Gaussian wake downwind (along the
   apparent wind at the CoM). The wake's radius is about √area, its strength scales with how
   face-on the sail is to the wind, and the slowdown is capped at 75%. It slows the air reaching
   particles of every other membrane, so a sail behind another carries less load and flutters
   more. Toggle it with "Wind shading" or `?shade=0`; telemetry shows the deepest shadow.
5. **Cloth integrates.** Verlet, 4 substeps × 4 constraint iterations, using structural, shear and bend
   links, with gravity in the ship's local frame. NaNs are reset and counted.
6. **Sync.** Cloth meshes, spars riding on the cloth (instanced), and ropes update.

**Airflow visualisation** (`FlowViz`): about 2,000 streak particles are advected by the same
`WindField`, pushed around the hull ellipsoids, turned along sail planes and slowed in the lee. Each
draws a fading trail, coloured sand at low speed and cyan-white at high speed. Above 10 m/s the
visible count falls to about 10/speed (never below 30%) and alpha to about 14/speed, so a gale
doesn't turn into rain. Optional lift (cyan)
and drag (amber) arrows sit at each surface's centre of effort.

**Controls** (in the app shell):
- Wind on/off, speed (0–35 m/s), direction (from 0–359°, with a compass), and gustiness.
- Gust burst button.
- Air blower: a toggle, or hold Shift and drag across the ship.
- Airflow and lift/drag toggles, Reset ship, Ref view.
- Ship roster, live telemetry, and the reference image (click to enlarge).

### 8. Validate (do not skip)

Run every gate after each ship change:

```bash
node .claude/skills/desert-airship-craft/scripts/check.mjs airships
node .claude/skills/desert-airship-craft/scripts/capture.mjs --base http://127.0.0.1:5317/airships/ \
     --out renders --ships dauntless,trident --leak
```

`capture.mjs` loads `?ship=<id>&manual=1&warm=N`, which runs N fixed ticks with no animation loop,
then captures `<id>-wind-off.png` and `<id>-wind-on.png` and writes `qa-report.json`. It fails on any
of the following:

- a JS exception or console error
- an HTTP status of 400 or above
- any request to a host other than the server's
- `clothNaN > 0`
- with `--leak`, any growth in geometries or textures after cycling through every ship 6 times

Then measure frame rate in a real, visible Chrome window (headless numbers are meaningless):

```bash
node .claude/skills/desert-airship-craft/scripts/fps.mjs --ships dauntless,trident --min 60
```

It reports the average frame rate, the worst frame and the physics cost per step. Hold 60 fps or
better with wind, airflow and post-processing on. Add `--stress` to `capture.mjs` to run 35 m/s with
full gusts, then a 180° reversal plus a gust front, for 600 ticks; `clothNaN` must stay 0.

Then check by eye, with the reference open beside each render:

- [ ] **Backlight.** Orbit to look toward the sun (`__view({ az: -128, el: 6 })`). The sails should
      glow, and their battens, stencils and patches should show as shadows inside the cloth.
- [ ] **Silhouette.** At the `view` camera, squint at the reference and the render together. Sail
      count, rake and proportions should match, and the prow should be recognisable.
- [ ] **Wind off.** Sails hang with a slight belly and no flutter. Pennants droop. The ship is level
      (heel and drift at 0).
- [ ] **Wind on (16 m/s).** Sails visibly belly downwind (billow 0.3–1.2 m), pennants stream
      downwind, the hull heels away from the wind (7–15°), and windward ropes go straight while
      leeward ones sag.
- [ ] **Monotonic response.** Raising the wind from 0 to 20 m/s increases lift, drag, billow and heel
      (`__setWind`, `__tick`, then `__hub.telemetry()`).
- [ ] **Shock test.** At 35 m/s, reverse the wind 180° and tick 600 more steps: `clothNaN` must
      stay 0.
- [ ] **Blower and gust.** A burst or a blower drag produces a visible local flex and a transient
      heel, then the ship settles back.
- [ ] **Airflow.** Streaks bend around the hull and turn along the sails, and change direction when
      the wind direction changes.

QA hooks on `window`:
- `__ready`, `__tick(n)`, `__setWind({ enabled, speed, fromDeg, gust })`, `__setShip(id)`
- `__burst(s)`, `__blow({ origin, dir, speed } | null)`, `__view({ az, el, dist })`
- `__leakCheck(cycles)`, `__hub.telemetry()`

URL parameters:
- `ship`, `wind`, `speed`, `from`, `gust`
- `flow`, `forces`, `hud=0`
- `manual=1`, `warm=N`

### 9. Quality loop: iterate until it holds up next to the reference

The bar is a polished Blender or Meshy-style asset. Repeat this loop per ship until a fresh pair of
eyes would accept the render beside the concept:

1. Capture `<id>-wind-off.png` at the `view` camera and open it next to the reference.
2. Write down the gaps, worst first:
   - silhouette (sail sizes, rake, prow outline)
   - primitive tells (raw spheres or cylinders standing in for organic parts, sharp untextured
     boxes, parts floating off the hull)
   - missing secondary detail (rails, rivets, wales, ratlines, deck clutter, trim colours)
   - materials (flat colour with no normal or roughness variation)
   - framing (cropped sails, a hull that's too small in frame)
3. Fix the top three, re-capture, and compare again. Feed any rule that would have prevented a gap
   back into this skill.

Typical moves that closed the gap on the reference ships:
- Replacing sphere heads with lofted skulls and hinged jaws (shark, dragon, manta).
- Giving junk sails a `crescent` leech with battens that run past the cloth (Ash Dhow).
- Dropping sail tacks to the deck and spreading the clews aft (dragon).
- Adding rails, keels, wales and rivet rows through `hull()` options.
- Adding instanced detail instead of more draw calls.

## Pitfalls (each one happened)

- **Washed-out render.** With AgX and dense haze, the sand, sky and canvas all collapse to beige.
  Use ACES at exposure 0.9, a stronger zenith blue, and haze around 0.00065.
- **Jaw swung away from the head.** Rotating a loft about the world origin moves it metres away.
  Rotate about a `pivot` at the hinge, which is the `loft()` default.
- **Primitive tells.** A sphere head, a box cabin or a cone fin reads as a placeholder from any
  distance. Loft it, round it (`box` bevels by default), or extrude a shaped `panel`.

- **Blocky holes.** Cutting cloth cells by their centre sample turns round holes into squares. Keep
  any cell that is partly covered, let the texture's alpha test cut the outline, and weight the
  aerodynamics by coverage. `membrane.js` already does this.
- **Black meshes.** A `vertexColors` material on geometry that has no colour attribute renders black.
  `kit.mesh()` auto-weathers missing colours; if you build meshes by hand, call `weather()` on them.
- **Facing the wrong way.** Don't rotate the ship to match the reference. Bow-left is `az ≈ 90`,
  bow-right is `az ≈ -90`, and raising `el` shows the deck and wing planforms.
- **Wings read as ladders.** Too many ribs, or a chord that is too thin, makes a wing look like a
  ladder from the reference angle. Use 5–6 ribs and a chord of at least a third of the span.
- **Sails too small and too high.** Concept sails reach down to the deck and far aft. Measure them
  against the hull and drop the tack to just above the gunwale, but clear of any deck furniture.
- **Sails that never move.** A sail pinned on every edge can't billow without stretching. Leave the
  leech and part of the foot free, add `slack`, and lower `interiorK`.
- **Sails that melt.** Too much interior freedom combined with gravity makes a calm sail sag into a
  bag. Keep `interiorK` at 0.005 or more, keep `camber` in the rest shape, and keep membrane
  `gravity` at 3 m/s² for sails (pennants use 7).
- **Wild heel numbers.** Hand-tuned hull springs either explode or barely move. Always use
  `calibrate()`, and scale with `calibration: { heelRad, drift }` per ship if needed.
- **400 ms hitch on the first view.** New ships compile their shader programs on first sight. Call
  `renderer.compile(scene, camera)` right after loading a ship (the shell does this).
- **`Math.hypot` in hot loops.** It is several times slower than `Math.sqrt(x*x + y*y + z*z)` in
  V8, and the cloth solver halved its cost when it was swapped out. Precompute inverse masses, and
  solve bend links once per substep rather than once per iteration.
- **Mast through the sail.** A lug sail hung in the mast's plane shows the mast as dark stripes
  wherever the belly falls behind it. Offset the sail to one side.
- **Allocations in hot loops.** `pointVelocity` and `windAt` run for every particle on every frame,
  so reuse vectors. A single `new Vector3` per particle costs visible frame time with 7 ships'
  worth of sails.
- **Pennants frozen in their rest pose.** Pennants need real gravity (7) and a high `flutter`, or they
  stay rigid in still air.
- **Headless WebGL.** Use `--headless=new` with `--enable-unsafe-swiftshader`. Render with
  `manual=1&warm=N`, not with sleeps; the RAF loop is throttled when the page is hidden.
- **The "rain" look.** If the flow streaks are too dense or too long, they read as rain. Keep about
  1,500 particles, 9-point trails sampled every 3 ticks, and alpha ≤ 0.6 that fades along the trail.
- **Overlapping HUD.** At 1440 px the roster and the hint panel collided. The roster is left-anchored
  below 1500 px wide and the hint sits bottom-right.

## Extending

- **New ship.** Copy `ships/_template.js`, fill in the silhouette read, add it to `ships/index.js`,
  run `check` then `capture`, and compare the result with the reference.
- **New surface type.** Write a shape function and use `customSail`. Only add a builder to
  `sails.js` once two ships need it.
- **Engine changes.** Edit `templates/engine/` in the skill, re-sync the app's `engine/` from it
  (`check.mjs` warns about drift), and re-run captures for every ship.
