---
name: desert-airship-craft
description: Turn desert-airship concept art (sky-galleons, sand-skiffs, junk and lateen sky-ships, batten-fin clippers, manta and bird barges, dragon and shark-prow raiders) into offline WebGL2 / Three.js browser models whose sails, wings and fins are pushed around by a live wind field. Covers the reference-to-model procedure, part and rigging conventions, materials and weathering, the wind / lift-drag / cloth / hull-response system, airflow visualisation, controls, headless validation and known pitfalls. Use it whenever someone wants to model, rig, compare against a reference, or simulate wind on airships, sky-ships, wing-sails or battened membranes in the browser.
---

# Desert Airship Craft (v2)

Build airships that read like the concept art at a glance and then *behave* like canvas, timber and
rope in moving air: sails belly and luff, battens bend, pennants stream, the hull heels and sways
when a gust lands. Everything runs offline in the browser from a static folder.

**v2** absorbed the gate discipline of `mechanical-3d-craft` (Matt Barty, MIT) — a pose-swept
clipping gate, numeric telemetry assertions, per-surface material calibration floors, a multi-view
proportion lock, a named presentation state set with contact sheets, and per-ship cost budgets. The
changelog at the end of this file lists every change and what did *not* transfer. The vendored
reference copy lives at `.claude/skills/mechanical-3d-craft/`.

The skill ships a working engine, an app shell, a ship template and QA scripts. Do not rewrite the
engine per ship; write ship files. Every rule below came from building the seven reference ships in
`references/` (see `references/reference-breakdowns.md`), and the pitfalls section lists what
actually went wrong.

```
desert-airship-craft/
  SKILL.md                         this procedure
  references/
    api-cheatsheet.md              every builder's signature: ship fields, kit, sails, SDF sculpt
    reference-breakdowns.md        silhouette reads + build notes for the 7 reference ships
    aerodynamics-and-rigging.md    the maths: wind field, lift/drag, Verlet cloth, hull springs
  templates/
    engine/                        wind.js membrane.js sails.js kit.js hullbody.js ship.js flow.js
                                   textures.js sculpt.js bakes.js post.js
                                   (needs vendor/three/addons: OrbitControls, RoundedBoxGeometry, GTAO,
                                   bloom, output, ShaderPass)
    app/                           index.html style.css main.js gallery.html gallery/ ships/index.js ships/_template.js ships/baked/
  scripts/
    scaffold.mjs                   copy app + engine into a folder and vendor Three.js
    serve.mjs                      zero-dependency static server, 127.0.0.1 only
    check.mjs                      static gate: offline URLs, DOM sinks, determinism, ship fields
    capture.mjs                    headless Chrome renders (wind off / on / --stress / --hero) + runtime QA gate
    fps.mjs                        real (visible) Chrome window frame-rate + physics-cost gate
    bake.mjs                       bake every ship's SDF sculpts to ships/baked/*.bin (--check for CI)
    silhouettes.mjs                silhouette fidelity: best-fit camera search, reference IoU + overlay (report-only unless --min)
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
6. **Numeric gates, not opinions.** Every number the QA report writes is an assertion with a bound
   (see [Assertions](#assertions-the-numbers-in-qa-reportjson-that-must-be-true)). A ship is not done
   because a render looks right; it is done when the assertions pass *and* the contact sheet reads.
7. **Nothing may clip.** A part that only reaches another part in a gust is a defect, not a detail.
   The pose-swept clip gate is the only proof, and it runs on every ship.
8. **Painted surfaces are matte.** Enamel and tarred timber carry no clearcoat and stay inside the
   calibration floors (step 6). Plastic sheen is the single fastest way to lose the reference read.
9. **Never sign off from one frame.** A ship ships with a contact sheet: four wind states, three
   azimuths, plus the reference plate. Round 8 shipped shredded leeches that only a different angle
   revealed.

## Procedure at a glance

Read this list first, then the step that matches what you are doing. Run the gates (next section
after the procedure) after every change, not only at the end.

1. **Read the reference** and write the silhouette read into the ship file's header (step 1).
2. **Scaffold** the app once and serve it on its own `PORT` (step 2).
3. **Hull** from stations, built out of lapped planks, with trim and deck clutter (step 3).
4. **Sculpt** heads, jaws, beaks and prows as SDFs and bake them (step 4).
5. **Sails, wings and rigging** as membranes hung from solid spars, plus ropes (step 5).
6. **Materials and weathering** from the kit helpers, never flat colour (step 6).
7. **Look-dev** is fixed in `main.js`; judge only under it (step 7).
8. **Air system**: leave the engine order alone; tune per ship with `calibration` (step 8).
9. **Hero framing and gallery**: the gallery card is the hero render (step 9).
10. **Quality loop**: compare with the reference at hero and close-up framing, fix the worst three
    gaps, repeat (step 10). Then check the pitfalls for the part you touched.

## Procedure: reference image to browser model

Work through the steps in order. Each step ends in something you can check.

### 1. Read the reference and lock the proportions (three views)

Lock the numbers before any geometry. A reference gives you one view; a hull is judged from at least
three, so write all three into the ship header before you build.

Scaffold first (step 2), then open the image and fill in the header comment of your app's
`ships/myship.js` (scaffold copies it from `ships/_template.js`, which it also keeps for the next
ship) *before any geometry*. Rename the file and its `id` to your ship. Keep
[references/api-cheatsheet.md](references/api-cheatsheet.md) open while you build: it lists every
builder's signature, so you never need to read the engine source.

- **Hull**: overall length, fattest beam, sheer line (where is it tall, where is it low), prow
  shape (canopy, beak, jaw, spike, hook), and stern shape.
- **Lifting surfaces**: count them. For each one, decide its type (table below), what it is
  attached to, which way it rakes, and roughly how big it is compared with the hull. Concept
  artists exaggerate sails, so measure them against the hull in the image and don't shrink them.
- **Accents**: portholes, figurehead, oars, cannons, lanterns, pennants, insignia. Write the
  palette down as hex.
- **Camera**: which side of the ship faces the viewer, whether the bow points left or right, and
  whether we look up or down at it. This becomes `view`.

**Three-view lock.** For the reference view plus its two triad partners (`az + 90`, `az - 90`; bow-left
is `az ≈ 90`, bow-right `≈ -90`), write what each view *proves*: beam and tumblehome from the front,
mast rake and sail overlap from the side, how far the prow reads past the stern from the quarter. If
you cannot state what a view proves, the model will not read from it either.

**Proportion table.** Measure in hull lengths and keep the table in the ship header; after
`silhouettes.mjs` runs, correct *the number that moved*, never the camera.

| Quantity | Symbol | Reference band | Notes |
| --- | --- | --- | --- |
| hull length | `L` | 20–45 m | pick this first, everything else derives |
| beam ÷ length | `B/L` | 0.16–0.30 | > 0.30 reads as a barge, < 0.14 as a canoe |
| depth ÷ length | `D/L` | 0.07–0.16 | keel to gunwale |
| sail area ÷ hull frontal area | `A/f` | 4–14 | concepts exaggerate; measure, do not guess |
| tallest mast ÷ length | `H/L` | 0.55–0.95 | the mast is usually the tallest thing |
| mast rake | ° | 2–12 aft | a dead-vertical mast reads as a toy |
| superstructure height ÷ length | — | ≤ 0.22 | a castle taller than this hides the deck line |
| wing/fin span ÷ length | `S/L` | 0.9–2.2 | the manta's single wing is at the top of this |

**Asymmetry inventory.** List every feature that sits off-centre or on one side only (offset stern
castle, one outrigger fin, an unbalanced sail plan) and why the silhouette needs it. `k.both()` is for
rigging and fittings, never for a whole superstructure: a hull mirrored end to end loses the read
that makes a sky-galleon legible.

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
node .claude/skills/desert-airship-craft/scripts/scaffold.mjs airships   # app + engine + vendored three + gallery.html
PORT=5317 node .claude/skills/desert-airship-craft/scripts/serve.mjs .   # http://127.0.0.1:5317/airships/
```

- **Scaffold needs three.js once.** It runs `npm pack three@0.187.0` to vendor three.js. That needs
  the network or a warm npm cache (`npm_config_offline=true` forces the cache). After that the app
  is fully offline.
- **One port per app, always set.** `capture.mjs`, `fps.mjs` and `silhouettes.mjs` take `--base` or
  read `PORT` (the variable `serve.mjs` reads), and default to 5317. If another app already serves
  5317, export a different `PORT` for both the server and the gates. Otherwise the gates silently
  test the other app.

Keep the reference images in a folder the server can reach (for example `references/` next to the
app) so the HUD can show them beside the model.

### 3. Hull: loft from stations, then build it out of planks

`k.hull({ stations, mat, deckMat })` lofts a Catmull-Rom hull through cross-sections ordered from the
stern (−z) to the bow (+z). Each station is `{ z, hw, top, bot, vee, wall, tumble }`:

- `hw` is the half-beam, `top` the gunwale height, `bot` the keel.
- `vee` sets the section shape: below 1 is boxy or bulbous, 1 is elliptical, above 1 is a V keel.
- `wall` below 1 gives flat sides.
- `tumble` pulls the topsides inward above the widest point (tumblehome), 0.08–0.14 on most hulls.
- `sheer: n` or `[stern, bow]` lifts the gunwale toward the ends; every real hull has one.
- `seams: spacing` (metres) and `seamDepth` cut regular panel seams across the hull: pushed inward
  along the surface normal and darkened, so a smooth closed body (the manta's dome) reads as
  panelwork instead of a shaded balloon. The deck is UV-scaled four times wider than the planks so
  boards read at walking distance.
- Use 5–7 stations, ending in `hw ≈ 0.15–0.4` at both ends so the hull closes.
- Use `closeTop: true` for a closed fuselage or dome (the manta's tapestry dome).
- To get a two-tone hull, loft a second hull just outside the first with a different material and
  `obstacle: false` (the dragon's red belly, the shark's iron underbody). Offset it by `hw + 0.04–0.05`
  with `lap` ≥ 0.07 so the laps interpenetrate; at `hw + 0.1` the skin floats about 3 cm off and fails
  `--attach`. A hull with no `deckMat` is fine as an outer skin.

**A hull must never read as one flat-shaded surface.** Pass `strakes: n` (5–8 planks per side) and the
hull is built as overlapping planks instead of one sheet:

- each strake is its own band with a lapped lower edge standing `lap` (0.06–0.09 m) proud, so every
  seam carries a shadow line at any viewing distance;
- each strake maps onto *its own row* of the wood texture (own hue, staggered butt joints) and gets a
  per-plank vertex tint, so no two planks match;
- `crown` (0.03–0.05 m) rounds each plank across its width so it lights up in the middle and falls
  off at the seams;
- doubling the hull (belly, waterline band) uses `strakes` too, and `k.rivetsOn` / `k.strakeOn` still
  sample the true surface (they are lifted by `lap` automatically).

Finished armour uses `k.platesOn(H, { t0, t1, s0, s1, cols, rows, lift, thick, mat, rivetMat })`:
overlapping curved plates that conform to the hull, each lapped over the next and optionally
riveted. That is the difference between a corsair and a model with a decal on it. On a straked hull
keep `lift` at or below `lap` (0.02–0.04 for `lap` 0.07–0.12) so the plates touch the strakes: at
`lift: 0.05` (the *sculpt* plating value) a whole belt floated 2.9 cm off and failed `--attach`.

`hull()` also builds the trim that makes a hull read as finished instead of as a primitive:

- `rail: mat, railHeight` adds a gunwale cap, instanced stanchions and a top rail.
- `keel: mat` runs a keel along the bottom.
- `wales: [{ s, r, mat }]` adds mouldings that follow the hull surface.
- `rivets: { s: [...], spacing, r, mat }` adds instanced rivet rows.

`s` is the section fraction: 0 is the starboard gunwale, 0.5 the keel and 1 the port gunwale. The
returned handle has `at(t, s)` and `normalAt(t, s)` for placing anything on the surface, such as
portholes, eyes, teeth and gill plates. `k.strakeOn`, `k.rivetsOn` and `k.studs` (instanced bolt
heads at arbitrary points) work on any hull or loft.

**Organic and carved parts are sculpted, not lofted** (step 4): heads, jaws, beaks, figureheads,
prows, crests and scrollwork. Lofts are for volumes of revolution with a simple section: pods, domes,
dragon necks, boot caps.

**Fins, oars and blades are solid airfoils.** Use `k.fin({ root, tip, dir, chord, thick, camber,
sweep, bend, twist, tipRound })`: an NACA-style tapered, cambered, swept, twisted blade. A flat
extruded `panel` reads as a cardboard slab from every angle and is only acceptable for flat plates
(signboards, plate armour).

**Architecture is never a bare box or cylinder.** Use these helpers instead:

| Instead of | Use |
| --- | --- |
| box deckhouse or stern castle | `k.cabin({ profile: [[z, y], ...], width, mat, trim })`: a side-elevation outline (curved roofs, raked ends) extruded across the beam with 3-segment bevels and plank UVs |
| windows as flat squares | `k.pane(pos, normal, w, h, glow, frameMat)`: a glowing pane with an extruded frame and mullions |
| cylinder mast | `k.mast(a, b, r0, r1, mat, { hoops, hoopMat, cap, top })`: a tapered spar with iron hoops, a lathe cap and an optional fighting top |
| cylinder stack, barrel, hub or breech | `k.lathe(profile, a, b, mat)` and `k.barrel(pos, r, h, mat, hoopMat)` |
| sphere lamp | `k.lantern(pos, mat, color)`; `k.lanterns(a, b, n)` strings real lanterns |
| painted-on straps | `k.bandOn(H, t, r, mat)`: a transverse strap that follows the hull section |

**Deck clutter carries most of the "expensive asset" feeling at reference framing.** Every ship gets
cargo and hardware, placed on the hull surface rather than at typed coordinates:

| Prop | Builder |
| --- | --- |
| Cargo crate | `k.crate(pos, [w,h,d], mat, bandMat, rot)`: bevelled body, iron corner straps, a lid with a raised lip |
| Hawser coil | `k.coil(pos, r, mat, turns)`: stacked tori with a tail, sitting on the deck |
| Deck gun / harpoon mount | `k.cannon(pos, dir, mat, brassMat, scale)`: banded carriage, swivel yoke, tapered barrel with muzzle rings |
| Planking, grating, hatch | `k.box` with a shaped `panel` surround |

Place them with the hull handle (`H.at(t, s)`), so they follow the sheer and the deck camber:
`k.crate([p.x, p.y + w * 0.5, p.z], ...)`.

Then add the rest of the superstructure with `box` (rounded bevels by default), `tube` (strakes,
tusks, horns), `spar`, `cone`, `teeth`, `porthole` and `ratlines`. Use `k.both((s) => ...)` for
anything mirrored port and starboard. Ships read as finished when they also carry deck clutter:
barrels, crates and coiled line.

### 4. Sculpted parts: signed-distance modelling, baked to geometry

For anything organic or carved (beast skulls and jaws, beaks, figureheads, prows, scrollwork, crests)
build a signed-distance function in the ship file and let the engine mesh it. This is what turned the
round-2 shark and dragon heads from lofted tubes into plated, sculpted skulls.

- `def.sculpts = { name: () => ({ sdf, bounds, cell }) }`. The factory is self-contained (it may not
  close over anything else) and returns the shape plus its bounding box and grid cell size
  (0.04–0.09 m: 0.045 for a prow, 0.075–0.085 for a skull).
- Primitives and operators live in `engine/sculpt.js`: `sphere`, `ellipsoid`, `cone(a, b, ra, rb)`,
  `box`, `strand(points, radii)` (horns, tusks, spikes, necks), `volute` (spiral scrolls), `union`,
  `unionAll`, `subtract`, `intersect`, `mirrorX`, `displace`, `shell`, `recolor`, `paint`, `rotate`
  (pose a jaw about its hinge), `hammered`, `ridges`, and `plating` (overlapping armour plates on a
  cylindrical body, `round: true` for scalloped feather/scale edges, `jitter: 0.4–0.6` to vary
  each plate's length and stagger its rows so the grid breaks into an overlapping shingle, and
  `rim: 0.02` for a raised, lighter lip on every plate edge that catches the key light).
- Every primitive takes an albedo (`0x4a4846`); blends mix it, so one mesh carries iron, bone, horn
  and red trim at once. `subtract` with a near-black cutter gives dark socket and mouth interiors.
- `mesh()` is a narrow-band surface-nets mesher: it samples a coarse grid, refines only near the
  surface, snaps vertices onto the zero set along the SDF gradient, and bakes gradient normals,
  albedo and cavity occlusion (dark in crevices) into vertex data. No textures, no UVs needed.
- In `build`: `k.sculpt('skull', k.sculptMat(0.5, 0.55))` places it (white material, vertex colours,
  so weathering multiplies on top). `this.sculpts.skull().sdf` is available in `build` for probing:
  `S.probe(sdf, from, dir)` returns the hit point and outward normal, which is how teeth are placed
  on the jaw rims and bolts on plate corners without hand-typed coordinates.
- **Bake, don't mesh at runtime.** `node .claude/skills/desert-airship-craft/scripts/bake.mjs airships` writes
  `ships/baked/<id>.<name>.bin` (quantised positions, i8 normals, u8 albedo, small header with the
  source hash). `engine/bakes.js` loads them before the first ship builds; a stale or missing bake
  falls back to meshing live with a console warning. `bake.mjs --check` fails CI on a stale bake.
  Keep cells as coarse as the silhouette allows: ~1 MB per part is normal, and the bake is committed.
**Close-up quality is its own pass.** A shape that reads at reference distance still shows its
construction in a 1440² hero shot, so budget a close-up round per ship:
- Mesh it fine enough (0.042–0.06 m cells) and give it `smooth: 1`. One Taubin pass removes the welded
  "sausage segment" look that narrow-band meshing leaves on blended unions.
- Teeth: never `cone`/`teeth` in a mouth you can see. Root curved, tapered enamel `tendril`s (below)
  in sockets cut by the sculpt, or at rim points found by `probe()`. `k.fangs` (low-poly, matte, torus
  gums) is only for teeth too small to read; at hero scale its gums read as red hooks.
- Eyes: `k.organicEye(pos, normal, r, { iris, slit, lidMat, glow, sink })`: a wet clearcoat globe, a
  vertex-coloured iris dome with a pupil, and lids. On a living head, sculpt the lids into the SDF
  and pass `lidMat: false`; on an armoured skull, seat the eye on the axis of a hollowed socket boss
  so the bezel is the lid. Keep `glow` at or below 0.6. `k.eyeball` (an emissive iris disc) is for
  mechanical lenses only.
- **Nothing in a mouth may hide the teeth.** Hardware in a mouth (the shark's twin cannon) sits low,
  on the tongue, and stops just short of the front fangs, so it shows between them, not in front of
  them. Make the upper row larger than the lower (shark: len 1.4–1.95, r 0.27–0.33, against
  0.85–1.3 and 0.19–0.24 below); the upper row is the one a viewer reads first.
- **Teeth are enamel, not plastic.** Use `k.enamelMat()` (vertex colours, wet clearcoat, a warm
  sheen, a little back-scatter) with `tendril(..., { gradient: [root, mid, tip], colorStain })`.
  Shark: `[0xa88a58, 0xdccaa2, 0x8e9a9c]`, which runs from warm ivory at the root to a grey
  "translucent" tip. A near-white gradient blows out to flat white in the sun, so keep the mid
  tone at or below `0xdccaa2`. Any gum collar should be a low, wide swelling (t 0.045, blend 0.2,
  dark gum colour), or a row of them reads as a red rope.
- **Feathers are vane and quill.** `k.feather(points, { width, mat, quillMat, splits })` builds a
  tapered rachis with two drooping vanes whose barbs sweep toward the tip. It adds barb striping
  in vertex colour and a few splits in the vane edge. The vane material needs
  `{ vertexColors: true, side: THREE.DoubleSide }`. Flat `fin` ribbons read as leaves.
- **Scales are shingled, not pyramids or a lattice.** For reptile or fish scales, `plating({ round:
  true, flat: 0.28 })` plateaus each scale and rounds its free edge; keep `lift` ≤ 0.05 and `rim` ≤
  0.006. For feathers on a head, use `S.featherScales` (irregular overlapping teardrops; see the
  pitfalls): `plating` lays them on a visible grid.
- **Keratin is its own sculpt and material.** A bill, horn or claw that shares the head's matte
  sculpt material reads as unglazed clay. Split it into its own sculpt (`beak`) and give it
  `k.hornMat()`: vertex colours, a thin clearcoat (0.45, roughness 0.32) and a fine grit normal.
  - In the SDF, paint a dark-horn gradient toward the tip.
  - Add faint growth lines parallel to the base: a sin displacement of about 0.0025 m with a
    0.17 m period and a modulated amplitude. Make them wavy by warping the phase with low-frequency
    sin terms in x and y, and fade them to nothing toward the worn tip. Regular, even lines read
    as stitched seams.
  - Keep the line period at least 5 cells wide. A 0.075 m period on a 0.03 m grid aliases into a
    knitted, cable-like pattern.
- Tooth sockets are cut into the sculpt, not faked with a gum tube. Have the factory probe its own
  rim (`S.probe`), cut a gum-dark pit at each point, union a gum collar (a torus field) around it
  with a 0.12 blend so it reads as a swollen gum rather than an O-ring, and return those points
  as `sockets` with the SDF. `build()` then reads `this.sculpts.jaw().sockets` and sinks each fang
  0.12 m into its pit. Sculpt and teeth share one list of points, so they can never drift apart.
- Anatomy pass on a creature head:
  - Grade the scales: blend a fine `featherScales` layer near the face into a coarse one on the
    crown with a smoothstep on z.
  - Fade the plating to zero at the eye ring and at the base of the bill (cere).
  - Add a brow ridge (a `strand`) over each eye socket.
  - Give the bill a culmen ridge, slit nostrils through the cere, and a dark gape line.
  - Place the gape by probing the head surface from the side, not by guessing coordinates.
- Hardware: `studs()` and `rivetsOn()` jitter size and tilt per instance; identical hemispheres in a
  perfect grid read as a texture, not as bolts.
- Nostrils, jaw hinges, brow ridges and scale rings are SDF `subtract`/`union` calls (spheres, cones),
  not separate meshes; they inherit the plating and occlusion for free.

- Budget: a sculpt is 20k–70k vertices. Keep 1–2 per ship (skull + jaw, head, prow). Long thin
  features (a swan neck, a spiral curl, a tusk) show the grid as facets at any cell size; fix it with
  `smooth: n` in the spec (a Taubin pass over the welded mesh, then a re-snap and a normal rebuild)
  rather than by halving the cell, which quadruples the evals.

### 5. Surfaces, spars and rigging (part and rigging rules)

**Fittings are named joints with an engagement number (v2).** Not two primitives that happen to
overlap — a pair with a stated clearance, which is exactly what the clip gate then checks:

| Joint | Engagement |
| --- | --- |
| gooseneck (boom to mast) | jaw opening **≥ 1.25 × spar Ø**, pin through both cheeks |
| mast partner / collar at a deck | collar ID **≤ 1.06 × spar Ø** |
| masthead cap or crane | cap depth ≥ 1.0 × spar Ø, pinned |
| deadeye + lanyard | lanyard passes both deadeyes, ≥ 3 turns |
| pintle / gudgeon (rudder) | pin engagement **≥ 1.5 × pin Ø** |
| bowsprit gammoning | ≥ 4 turns, binding spar to stem |

A spar that passes through a deck with no partner reads as a stick pushed through cardboard.

**Detail ladder (v2).** Every ship states what reads at three distances — card (900 px), hero (1440²),
close-up (1200×900 at `dist ≈ 14`): silhouette feature, mid detail, micro detail. Sculpts are budgeted
by cell size; rigging, trim and deck clutter are budgeted the same way, and the close-up pass is applied
to **at least one rig fitting**, not only to a head.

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
  - `shred: { n, depth, gap, taper, ragged }` for shredded leech strips (the Wyrm Corsair's black
    sails). Each rip is a wedge whose gap widens toward the edge, so the leech hangs in tongues.
    `gap: 0.8` with `taper: 0.7` narrows each tongue to a point, and `ragged: 0.2` frays the tongue
    edges at a fine scale. Keep `leech` low (≤0.05) on a shredded sail: its notches are stepped
    per band and read as rectangular bites next to the tongues.
- **Tears must fray.** `sailCloth` draws loose threads crossing every tear edge: short strokes on a
  separate layer just outside the mask, and they are the only pixels that keep alpha outside it, and a stitched repair is a `patches` entry
  (`{ u, v, w, h, color, blend, rot }`). Each patch is drawn as sewn cloth, not a decal: a skewed,
  slightly rotated quad of its own weathered cloth, tinted toward the sail by `blend` (default 0.3),
  with weave, mottle, grime toward its hem, a raised-layer shadow, a double row of stitches and
  tacked corners. Keep patch colours muted (mustard 0xa88a3c, not 0xc49a3a). A flat saturated fill
  reads as a UI rectangle at any distance. A hole with a clean edge reads as a
  punched hole.
- **Canvas is sewn, not a decal.** `sailCloth` paints panel tone variation, double-stitched seams,
  sewn hems on every surviving edge, triangular corner reinforcement patches with stitching, reef
  points, mottling, drip streaks under seams and battens, sun-fade toward the head, and a frayed,
  darkened band inside every tear (a two-pass distance transform on the mask, not a blur). On dark
  canvas (luminance < 0.35) the default ink and stitch go *darker* (near-black), which disappears, so
  pass a light thread yourself (`stitch: 'rgba(200,188,165,0.45)'`) or it reads as a flat black cutout.
  For near-black cloth use `0x141512` with `fade: 0`: `0x2b2e28` reads grey-beige under the current
  look-dev, because the default `fade` (0.12) bleaches the head. Patches on tar-black cloth read as
  framed rectangles: give them `blend` ≥ 0.6 or leave them off.
  `boltRope: ['foot', 'luff', ...]` runs a real rope along those edges, riding the cloth particles.
- **Check that the alpha actually cuts.** Geometry keeps every partly covered cell, so if the
  texture alpha stops cutting, a torn sail still looks torn, but only at cell resolution, in
  rectangular bites. Round 8 shipped exactly that regression and nobody saw it until round 10:
  every shredded leech had turned into blocks. After any change to `sailCloth`, look at a hero
  shot of a shredded sail and confirm the tongues taper to points.
- **Running rigging ends in blocks.** `k.rope(a, b, { block })` defaults to `'auto'`: a line with
  exactly one end on a membrane (a sheet, a halyard, a clew line) gets an instanced rigging block
  near each end, oriented along the line and moving with the cloth. Pass `block: false` for
  standing rigging and lacing, or `true` to force blocks. All the ship's blocks share a single
  draw call.
- **Bowsprit, not a needle.** `k.bowsprit(base, tip, { r0, r1, mat, bandMat, jib, striker, stem })`
  builds a tapered spar with iron bands, a cap, a jib-boom run out above it, a dolphin striker
  below, a martingale, taut back ropes and an optional bobstay to `stem`. It returns the jib-boom
  end; lead the forestay to it. At reference distance a lone thin spar disappears, and this
  assembly is what reads as a bowsprit.
- **A helm only where the hero shot sees it.** `k.helm(pos, { axis, r, spokes, mat, trim, post })`
  builds a merged wheel (rim, inner ring, hub, and turned spokes that run past the rim as handles)
  on a binnacle post. Set `pos` (the hub) at deck height + `post` + 0.07. Fit it only if it reads
  at the hero framing:
  - On a stern castle, put it on the poop roof (the shark), not on the main deck in front of the
    cabin, where the cabin hides it.
  - Where a sail hides it at the hero framing (the Wyrm), or the ship is too small in frame to
    resolve it (the Dhow), or the hero crop cuts the stern off (the Trident), leave it off: an
    unseen wheel costs draw calls and adds nothing.
- **Cheated concept views.** Concept art often shows both fans and both wings face-on at once,
  which no real camera can see. Quad sails take `brace`; fans and wings don't. Instead, rotate a
  `fanFin`'s `lead`/`trail` vectors toward the camera (rake), and lift wing tips (dihedral) until
  the far wing shows its face. Check the near wing too: too much dihedral turns it edge-on. Judge
  by the IoU overlay *and* by eye.
- **Brace sails to show their face.** `quadSail({ brace })` swings a sail about its own luff, the
  mast it hangs on, like bracing a yard. Concept art almost always shows sails partly face-on;
  a centre-plane sail seen from three-quarters reads as a sliver.
- **Hang lug and lateen sails beside the mast.** When the luff isn't on the mast, offset the
  corners about 0.5 m to one side, or the mast pokes through the belly in dark stripes.
- **Grid resolution.** Use 8–14 cells on each side. Big sails get more, pennants get `nu 10, nv 2`. Keep
  the whole ship under roughly 2,500 particles.
- **Ropes are tension-aware and braided.** `k.rope(a, b)` takes local points or `{ m, i, j }` membrane
  particles and draws three strands helixing around the chord (adjust `radius`, `strands`). A rope is
  straight when its anchors pull it to its rest length and sags into a catenary when they move closer;
  the twist pitch is about one turn per 0.55 m, so it reads as line at any distance. Run stays from mastheads to the bow and stern, and run sheets to
  the sail clews and peaks; these are what make wind load readable.
- **Order inside `build`.** Build the hull, then rigid parts, then membranes, then pennants, then ropes.
  Ropes can only anchor to membranes that already exist.
- **Do not intersect.** Sail feet sit above deck furniture, tacks start above the gunwale, and
  ventral sails clear the keel. Sweep the wind from 0 to 35 m/s and turn the direction all the way
  round (step 8) to check for clipping.

### 6. Materials and weathering

| Surface | Helper | Calibration |
| --- | --- | --- |
| Timber hull, deck, spars | `k.wood(hex, { seed, planks, tar })` | 1024² albedo (grain following the plank, flat-sawn arcs, knots with rings, treenail nails beside butt joints, tar seams with a bleached lip, sun-bleached plank tops), plus normal and roughness maps from the same layout; metalness ≈ 0, no clearcoat |
| Sail canvas | `k.cloth({ color, seams, seamAxis, stains, stencil, patches, stripes, mask, translucency, sheen })` | roughness 0.88, double-sided, shadowSide double, alphaTest 0.5, plus thin-sheet translucency (0.45): light hitting the far face is transmitted, tinted by the cloth, so backlit sails glow and battens and stencils show as shadows. Don't fake it with emissive. Keep `translucency` at 0.2–0.3 on dark cloth and about 0.28–0.35 on pale canvas with an albedo no brighter than about 0xdcd3c0 (0xe9e3d4+ canvas at the 0.45 default bloomed into glowing white sheets in the low-sun hero); paint stencils on light cloth in a muted ink, not near-white, or they glow like a neon sign. Cloth is a `MeshPhysicalMaterial` with `sheen` and a 0.85 strength weave normal, so billow reads through shading and a calm sail still shows weave. |
| Iron and armour plate | `k.metal(hex, { plates: true, rust })` | 1024² albedo with per-plate tone, rust blooms, scratches, worn seam lips and highlighted rivets, plus plate seams and rivet bumps in the normal map and blotchy roughness; metalness 0.45–0.75 |
| Brass and bronze | `k.brass(hex)` | roughness 0.42, metalness 0.9, grit normal |
| Paint, bone, cordage | `k.matte(hex, rough)` / `k.cordage()` | roughness ≥ 0.55 (cordage 0.9), grit normal |
| Glass canopy | `k.glass(hex)` | physical clearcoat, opacity 0.55, env 1.6 |
| Glazed ports | `k.porthole(pos, n, r, color, { rim, glass: true })` | dark backing plus a shared physical pane (clearcoat, opacity 0.62) and a highlight streak in a brass frame. A flat dark disc reads as a hole; the pane catches the sky |
| Ports, lanterns, eyes | `k.glow(hex, intensity)` / `k.porthole(..., { light, glass, glow })` / `k.lantern(pos, mat, color, s, hook, glow)` | emissive only; at most 4 real point lights per ship. Keep glows **under the bloom threshold** (0.95). Use a deep amber (0xc8721e) at `glow` 1.2–1.4 behind `glass: true`, so each light reads as a warm glint. A pale 0xffc455 at 2.2+ saturates to a white disc and blooms into a blown-out blob. |
| Whiskers, tendrils, fangs | `k.tendril(points, r0, r1, mat, { taper, colorStain })` | a tapered curved tube; `colorStain` darkens the root (enamel staining where a fang meets the gum) |

- **Jitter every material.** `k.wood`, `k.metal`, `k.brass` and `k.matte` apply a seeded value
  (±15%) and saturation jitter per call, so two ships, or a hull and its fittings, never share an exact
  albedo. A palette where every accent is fully saturated reads as a toy; let the jitter desaturate the
  brightest accents. Pass `vary: false` when a material must match exactly (a painted stripe).
- **No two planks may share a grain.** `hull({ strakes })` gives each strake its own texture row, a
  random UV phase (`R() * 9`) and a 35% chance of swapping the UV axes, so the albedo, normal and
  roughness stripe never repeats down the hull. If you still see a repeating band, the UV offset is
  constant somewhere: offset per strake, not per hull.
**Calibration floors (v2).** Every surface class has a hard range. A value outside it is a defect,
not a taste call; `check.mjs` warns when a helper ships outside its class.

| Class | roughness | metalness | envMapIntensity | Notes |
| --- | --- | --- | --- | --- |
| Painted hull plating / trim enamel | **≥ 0.62** | **≤ 0.20** | **≤ 0.45** | zero clearcoat; the most common airship surface |
| Tarred or soaked timber, spars | **≥ 0.72** | ≤ 0.06 | ≤ 0.55 | wet timber reads darker, not glossier |
| Iron and armour plate (structural) | **≥ 0.50** | 0.45–0.75 | **≤ 0.55** | `k.metal` ships at env 0.9 → clamp it |
| Brass / bronze bearings | 0.38–0.48 | 0.80–0.92 | ≤ 1.05 | |
| Polished or wiped chrome/brass rods | **0.14–0.24** | **≥ 0.92** | ~1.05 | keep rods and pistons cleaner than the grime around them |
| Stencils, insignia, painted decals | **≥ 0.72** | **≤ 0.08** | — | `k.matte` at 0.55 is below the floor |
| Rope, cordage, leather, gaskets | **≥ 0.85** | **≤ 0.06** | — | |
| Sail canvas | 0.88–0.92 | 0 | ≤ 0.60 | |
| Glass, glazed ports | — | 0 | **≤ 1.6** | the pane at 2.6 is what produced the toy glint |

No material may exceed `envMapIntensity 1.6` without a written justification in the ship file.

- **Surface variety comes from four layers, in this order.** (1) The albedo carries value variation: per-plank and per-plate tone, grain direction, knots, rust, scratches. (2) Vertex colours carry object-space weathering (dust up, grime down). (3) The normal and roughness maps carry the micro relief that catches the sun. (4) The cavity bake and the contact-shadow pass carry the crevice darkening. A surface with only one or two of these reads as plastic.
  **Grime must raise roughness as well as darken albedo.** Caked mud that keeps full specular is the
  "flat AO" failure: pass `rough` up by 0.1–0.15 wherever `weather()` writes heavy grime, and let the
  rust drips sit on the paint, not glow through it.
- **Bake cavity, don't fake it.** Sculpted parts bake their own cavity occlusion into vertex colours (`mesh({ ao })`); hulls get it from `seams` (dark, pushed-in panel lines), `strakes` (lapped plank edges) and the contact-shadow pass. Apply grime where curvature is concave and edge wear where it is convex; a hand-drawn grime gradient on a smooth surface always reads as airbrushing.
- **Weathering is baked into vertex colours in object space** (`weather()` in `kit.js`). Dust collects
  on up-facing surfaces and grime on down-facing ones and toward the keel. Because it is anchored to
  the geometry, it never swims when the hull rolls. Tune it with `weatherOpts: { dust, grime, salt, rust, grit }`: `salt` bleaches upward faces
  (sun-bleached planks, salt bloom), `rust` bleeds dark streaks down from fittings, and `grit` silts
  surfaces near the gunwale.
- **Insignia are canvas stencils** (`stencil: (g, w, h) => {...}`), painted into the sail texture:
  sigils, skulls, crests, tapestry bands.

### 7. Look-dev and render (set in `main.js`; keep it)

Never judge a model under flat lighting. The app shell renders with:

- **Tone mapping**: ACES filmic at exposure 0.9 (`?tone=agx` switches to AgX, Blender's default,
  which reads washed out against a sand palette).
- **Sky**: a procedural sky dome (zenith to horizon to sand, plus a sun disc and glow). The same
  shader is baked to a PMREM `scene.environment` for image-based lighting at an intensity of 0.75.
- **Lighting ratio**: a warm key at 5.2 with the hemisphere at 0.16 and a cool fill at 0.22 gives a
  product-shot contrast; ambient lifted higher flattens everything back into haze. A warm rim (1.15)
  and a cool kick from behind the camera pick out edges against the dune.
- **Haze**: keep `0.00032` or less. At 0.00065 the dune, sky and canvas all drift toward the same
  beige and nothing reads at close range.
- **Shadows**: a 4096² PCF-soft sun shadow map that follows the ship, plus the cool fill. Dark hulls
  (the Trident, the Wyrm Corsair) go to a flat silhouette without a fill light.
- **Post**: GTAO contact occlusion (radius 1.8 m), a screen-space **contact-shadow pass** that ray
  marches the GTAO depth buffer toward the sun over ~1.2 m (it catches plank laps, rivets and plate
  edges the 4k shadow map is too coarse for; it fades out on faces the sun doesn't light, so emissive
  ports and lanterns never dim; `?contact=0` turns it off), an optional subtle **depth of field**
  (`?dof=1`, off by default; reuses the same depth buffer, focused on the orbit target), an
  UnrealBloom pass that only catches emissive ports and lanterns (threshold 0.95, strength 0.32), and
  exponential haze (`?haze=`). `?fx=0` turns the post stack off on weak GPUs.
- **Camera**: a 32° FOV `view` camera that matches the reference, plus a Turntable toggle.

All of it is vendored under `vendor/three/addons/`, mapped in the import map as `three/addons/`.

### 8. Wind, aerodynamics and hull response (the air system)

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

### 9. Presentation states, the gallery, and the contact sheet

```bash
node .claude/skills/desert-airship-craft/scripts/capture.mjs --base http://127.0.0.1:$PORT/airships/ --hero --ships dauntless,shark --out renders/hero
```

A ship whose identifying feature sits at the edge of its bounding box (a prow beyond long stern spars,
or a sail plan wider than the hull) can set `hero: { k, shift }` on its definition. `k` replaces the
1.32× framing distance (1.5–1.75 shows the whole ship; big fins or wings need the upper end), and
`shift` moves the target in metres. The hero runs with airflow streaks off (`flow=0`): at 1440² the
streaks read as rain on the gallery card. The gallery card *is* the hero render, so a cropped prow is a gallery defect.
`hero.az` / `hero.el` (degrees) replace the default broadside camera. A long, thin ship seen
broadside fills about 40% of a square card; a three-quarter view (Raider: `az: 45, el: 14, k: 1.25`)
foreshortens the length and fills ~80%. Match the reference crop, then check the identifying feature
(bow lantern, prow) is still inside the frame.

`--hero` adds a 1440² 3/4 close-up per ship. `__hero()` starts from the ship's own reference framing
(its `view.az`/`view.el`) lifted six degrees and framed on the ship's bounding box at 1.32× its largest
dimension, so a hero shot compares fairly against the reference rather than against a made-up angle. Keep a hero set in every round's renders: it is the only view that shows faceting,
flat teeth, tiled UVs and identical bolts, and it is where quality regressions appear first.

**Four named presentation states (v2).** A ship is presented in exactly these, and each gets its own
render into `renders/<id>/<state>.png`:

| State | Wind | What it must show |
| --- | --- | --- |
| `stowed` | 0 m/s | sails furled or slack, everything at rest, hull hanging level |
| `idle` | 4 m/s | sails just filling, pennants lifting, ropes taut but not drumhead |
| `patrol` | 14 m/s | the reference read: sails bellyed, battens bending, heel a few degrees |
| `overdrive` | 30 m/s + gust front | maximum billow, heel at the limit, ropes singing |

Two derived deliverables come out of those renders: a **1:1 roster portrait** and a **16:9 card**, both
cropped from the same in-engine render at the same `view`, with **zero baked UI chrome, text, labels or
watermark inside the image** (`hud=0` is mandatory, not a habit). The card silhouette must match the
in-engine silhouette at that state: run `silhouettes.mjs` render-vs-render (card crop vs live capture)
and require IoU ≥ 0.97 — that catches a stale card, which is otherwise invisible. HUD geometry must not
resize or reflow when the wind state changes.

**Contact sheet, before sign-off (v2 law).** Never declare a ship complete from a static read of the
code or a single hero frame. Capture 4 states × 3 azimuths (`view.az − 45`, `view.az`, `view.az + 45`)
at 900², assemble them beside the reference plate, and look at the sheet for: floor or hull clip, bad
framing, blown-out backlight, plastic sheen, tiled UVs, identical bolts, HUD overlap. Use
`capture.mjs --jobs sheet.json` — one job array, one `--out`. Evidence this is not optional: round 8
shipped blocky shredded leeches that nobody saw until round 10, because the gate only ever looked at
one framing.

**Gallery page (deliverable).** `airships/gallery.html` is the hand-off page, and scaffold copies a ready template of it. Set a
one-line `note` on each ship definition, and drop `gallery/<id>.png` files in. The page is one card per entry in `SHIPS`, with the reference image
on the left, `gallery/<id>.png` (the hero render resized to 900 px) on the right, the archetype, a
one-line note, and a link to `./?ship=<id>`. It imports `ships/index.js`, so it **needs the same
import map as `index.html`**. Without it the module fails silently and the page renders as empty
background. Set `window.__ready` only after every `<img>` has decoded, and don't use `loading=lazy`,
or headless screenshots come out blank. Refresh `gallery/*.png` from the round's `--hero` renders
(`sips -Z 900`), then screenshot the page in headless Chrome at 1440 wide and look at it:

```bash
for s in dauntless shark; do sips -Z 900 renders/hero/$s-hero.png --out airships/gallery/$s.png; done
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars \
  --user-data-dir=$(mktemp -d) --window-size=1440,2050 --virtual-time-budget=8000 \
  --screenshot=$PWD/renders/gallery.png http://127.0.0.1:$PORT/airships/gallery.html
```

(On Linux use `google-chrome`; raise the window height by ~290 px per extra ship.)

### 10. Quality loop: iterate until it holds up next to the reference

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

A round's history of moves that closed the gap on the reference ships is in
[references/reference-breakdowns.md](references/reference-breakdowns.md); read the section for the
archetype you are building before starting its quality loop.

## Gates (run after every change)

| Gate | Command | Must show |
| --- | --- | --- |
| Bakes fresh | `bake.mjs airships --check` | every sculpt `ok` |
| Static | `check.mjs airships` | clean: offline URLs, no DOM sinks, deterministic, template drift |
| Runtime | `capture.mjs --stress --attach` (2–3 ships per call) | 0 errors, 0 off-host requests, `clothNaN` 0, `detached=0`, every assertion in [Assertions](#assertions-the-numbers-in-qa-reportjson-that-must-be-true) true |
| Clip | `clip.mjs --ships a,b` (40 poses) | `newContacts=0` on every ship |
| Contact sheet | `capture.mjs --jobs sheet.json` | 4 states × 3 azimuths read at a glance, no floor clip, no blown backlight |
| Leaks | `capture.mjs --ships <one> --leak` | geometries and textures equal after 6 cycles |
| Frame rate | `fps.mjs --ships a,b,c` | ≥ 60 fps (or the display cap) and physics ≤ ~3 ms/step |
| Silhouette | `silhouettes.mjs` | IoU not below the previous round (relative) |
| By eye | hero and close-up renders next to the reference | the checklist at the end of this section |

All scripts live in `.claude/skills/desert-airship-craft/scripts/` and take `--base` or `PORT`.

### Runtime gate (`capture.mjs`)

```bash
node .claude/skills/desert-airship-craft/scripts/bake.mjs airships --check   # every sculpt baked and fresh
node .claude/skills/desert-airship-craft/scripts/check.mjs airships
node .claude/skills/desert-airship-craft/scripts/capture.mjs --base http://127.0.0.1:$PORT/airships/ \
     --out renders --ships dauntless,trident --stress --attach --leak
```

The `-stress` heel reads −40.1° on every ship. That is the hull body's roll limit at 35 m/s with a
180° reversal, and it is expected: the stress gate checks NaN, errors and leaks, not attitude.

`capture.mjs` loads `?ship=<id>&manual=1&warm=N`, which runs N fixed ticks with no animation loop,
then captures `<id>-wind-off.png` and `<id>-wind-on.png` and writes `qa-report.json`. It fails on any
of the following:

- a JS exception or console error
- an HTTP status of 400 or above
- any request to a host other than the server's
- `clothNaN > 0`
- with `--leak`, any growth in geometries or textures after cycling through every ship 6 times
- with `--attach`, any detached part (below)

### Detached-part gate (`--attach`, `engine/attach.js`)

On each wind-off job the page loads with
`&attach=1`, which makes the kit record the ship-file line that built every mesh, and then runs
`window.__detached({ tol: 0.02 })`. That call builds a contact graph over every static mesh. A part
touches another when one of its vertices lies within 2 cm of the other's triangles, or when one of
its edges pierces the other's triangles (a post sunk into a deck). Each instance of an
InstancedMesh counts as its own part (sail spars, studs, battens). Membranes count too, so a sail
lashed to its spar is joined to it. The call then reports every connected group that is not joined
to the main body:

```
detached 2 part(s) gap≈0.17m at [1.65,5.3,5.2] size [0.06,0.4,0.71] PlaneGeometry/ExtrudeGeometry raider.js:80:47
detached 0 part(s) gap≈0.325m at [0,1.6,20.5] size [0,0,0] rope end trident.js:128:7
```

Rope ends made fast to a fixed point must land within 12 cm of the body. Ratline rungs, which hang
on their shrouds, are exempt. Rigging blocks are free by construction. Mark anything that is
deliberately loose with `mesh.userData.free = true`. A lantern hung on a rope is one example; justify
each one in the ship file. The gate must report `detached=0` on every ship.

Before this gate existed, the round-13 audit found about 170 floating groups across the seven ships
(see reference-breakdowns).

### Clipping gate (`clip.mjs`, v2)

`--attach` proves a part is joined; it does not prove the part stays out of another part once the air
moves. `scripts/clip.mjs` sweeps **40 poses** — wind speed ∈ {0, 8, 16, 24, 35} m/s × direction from
{0, 45, 90, 135, 180, 225, 270, 315}, plus a gust-front reversal at 35 m/s — and at each pose asks the
page for the touching-part graph (`window.__contacts`, which reuses `engine/attach.js`'s triangle grid
with `tol: 0.02`). It diffs that graph against the rest pose, allows anything within `--hop 2` edges of
the rest graph (a batten that already rests on its sail may keep touching it), and reports everything
else as a clip:

```bash
node .claude/skills/desert-airship-craft/scripts/clip.mjs --base http://127.0.0.1:$PORT/airships/ \
     --ships manta,dauntless --out renders        # --quick for a 12-pose smoke run
```

It writes `renders/clip-check.json` with `{ poses, ships: [{ ship, restPairs, newContacts }] }` and
exits non-zero on any `newContacts`. A part that genuinely only touches in extremis (a pennant lying on
an envelope) is marked `mesh.userData.contactFree = true` and justified in the ship file, exactly like
`userData.free` for the attach gate. A sail through a spar is the most likely green-CI defect in a
cloth pipeline, and the by-eye sweep in step 5 is a design hint, not a gate.

### Assertions: the numbers in `qa-report.json` that must be true

`capture.mjs` fails on these (16 m/s reference wind unless stated), it does not merely print them:

| Assertion | Bound | Why |
| --- | --- | --- |
| `jsErrors`, `networkErrors` | 0 | |
| `clothNaN` | 0 | a NaN vertex poisons the whole simulation |
| `detached` | 0 | see the attach gate |
| `newContacts` | 0 | see the clip gate |
| `heelDeg` | ∈ [3, 22] at 15 m/s | below 3 the hull reads rigid; above 22 it reads unseaworthy |
| `heelDeg` at 0 m/s | < 0.5 | a dead-calm hull must hang level |
| `billowM` | ∈ [0.15, 1.6] at 16 m/s | sail belly has a readable band |
| `liftN`, `dragN`, `billowM`, rope tension | monotone over {0, 5, 10, 16, 25, 35} m/s | force must respond to wind |
| shading / `shadeMax` | ≤ 0.75 | keeps cloth from blooming out |
| `tickMs` | ≤ 3.0 | the physics budget |

**Placement helpers that make the gate pass by construction (use them instead of hand-tuned
coordinates):**

- `k.onSurface(p, dir, max)` returns the point on the static surface along `dir` from `p`. Root fins,
  spars, ropes and tendrils on it: `k.spar(k.onSurface([s * 2.6, -0.6, 10], [-s, 0, 0], 2), tip, ...)`.
- `k.seat(k.record(() => { ...build a fitting... }), dir)` drops a fitting along `dir` onto structure,
  or backs it out if it is buried. `record` collects the meshes built inside the callback. Seating
  ignores other loose fittings, so a barrel never perches on a crate.
- `seat` searches only `max` = 0.8 m along `dir`: a prop that starts higher stays in the air and
  fails `--attach`. A `barrel`'s `pos` is its base; a `crate`'s `pos` is its centre (so lift a crate
  by half its height). `crate`'s `rot` is an Euler array or a number (yaw).
- `crate`, `coil`, `barrel` and `cannon` seat down. `porthole` and `pane` seat along −normal.
  `lantern` hangs from whatever is overhead, else from a bracket in toward the centreline, else it
  stands on what is below. `pennant` raises a flag staff down to its masthead. `mast` and `spar` run
  their foot onto the surface they stand on. `fanFin` adds static batten roots back to the pivot.
  Fixed rope ends are carried on to the nearest surface (up to 0.8 m away). Rivets and plate studs
  are ray-cast onto the built shell rather than the analytic surface.
- All of these run after `def.build`, through `k.settle()` (called by `Ship`), so a fitting can be
  placed before the hull it rests on is built. Queries march through a triangle grid of the static
  parts, which costs about 10–270 ms per ship. Brute-force `Raycaster` calls over the sculpts cost
  9 s on the dragon, and the leak cycle went from 40 s to 3 min.

### Frame rate (`fps.mjs`)

Measure frame rate in a real, visible Chrome window (headless numbers are meaningless):

```bash
node .claude/skills/desert-airship-craft/scripts/fps.mjs --base http://127.0.0.1:$PORT/airships/ --ships dauntless,trident --min 60
```

It reports the average frame rate, the worst frame, the physics cost per step, and — for any frame
over 25 ms — `[gap, sim, render]` so long frames can be attributed. A large gap with small sim and
render is GC, the compositor or a GPU upload, not your code; a large sim is the cloth solver; a large
render is draw calls, shadow-map size or post passes. Hold 60 fps or better with wind, airflow and
post-processing on. Physics budget: keep every ship under ~3 ms per physics step. Membrane cost
scales with grid cells × substeps, so a set of eight `fanFin` oars at 10×10 cost the shark 7.2 ms;
cutting them to `nv: 7, nu: 7` brought it to 2.4 ms with no visible loss. If a ship still needs
fine grids, set `halfRate: true` on its definition (membranes solve on alternate ticks at 2× dt) and
re-run `--stress` to prove it stays at 0 NaN. Add `--stress` to `capture.mjs` to run 35 m/s with
full gusts, then a 180° reversal plus a gust front, for 600 ticks; `clothNaN` must stay 0.

**Device drops.** On a flaky machine, run the gates in chunks that each finish in under ~40 s:
two or three ships per `capture.mjs --stress --attach` call, `--leak` on its own chunk, and `fps.mjs` two or
three ships at a time. Push the branch before you start gating, so a drop costs nothing. If `fps.mjs`
hangs with no output, the dev server has died: check that port 5317 answers before you retry.

On battery, macOS caps the display at 60 Hz, so ships measure 59.8–60.1; `fps.mjs` allows 0.5 fps
under `--min` for that, so a ship that still fails at `--min 60` is really below the cap; compare against `main` on the same run (a `git worktree` served under the same
port) before treating that as a regression.

### Silhouette fidelity (`silhouettes.mjs`)

Shape mismatch is the thing critique, not colour. Measure it:

```bash
node .claude/skills/desert-airship-craft/scripts/silhouettes.mjs --base http://127.0.0.1:$PORT/airships/ --ships shark,ashdhow --out renders/iou
```

For each ship it loads `?silhouette=1` (a flat black, **double-sided** ship on an alpha background,
with no ground, sky, fog or post. A one-sided override culls every sail seen from its back face, and
the Dauntless lost its whole dorsal fin that way until round 10),
renders the alpha silhouette, thresholds the reference against the colours found on its own border (so
white paper, caption bands, painted skies and corner emblems drop out), keeps the largest connected
component, crops both images to their bounding boxes, and searches the ship's `view.az` ±60° in 15°
steps across seven elevations (−16° to 44°) for the camera that fits best. It prints IoU per ship,
writes `<ship>-iou.png` (red = render only, blue = reference only, dark = overlap) and
`silhouette-iou.json`. Without `--min` it only reports. Pass `--min` (a floor you measured earlier)
to make it a gate. Two consequences of the grid:
- It starts from `view.az`, so changing `view.az` alone can move the score. Compare rounds with the
  same `view`.
- When the best fit sits on the edge of the grid (el −16° or 44°, or ±60°), the true optimum is
  outside it, and the number is a lower bound. The script appends `(edge: lower bound)` to that line.

How to read the numbers:
- **0.90 is only reachable against an orthographic, clean-background reference.** Illustrated concept
  art uses a strong perspective with exaggerated foreshortening and sail area, so a real 3D render of
  the same ship plateaus around 0.50–0.60 whatever the camera. Use IoU as a **relative** gate: it must
  not drop between rounds, and a proportion change that raises it is usually the right change.
- A reference smaller than ~400 px, or with a busy background (a banner, a dark ship on a dark sky),
  gives an unreliable mask; check the overlay before trusting the number.
- The overlay tells you *which* way to move: red-only lobes mean the model is too large or too far
  outboard there, blue-only lobes mean missing mass (a sail that should be wider, a hull that should be
  deeper). Change one proportion at a time and re-run; each run costs a few seconds.
- A soft drop shadow under the ship in the reference counts as ship: it shows as a blue lobe below the
  hull and caps IoU. Ignore that lobe instead of deepening the hull to fill it.

### By eye

Then check by eye, with the reference open beside each render:

- [ ] **Backlight.** Orbit to look toward the sun (`__view({ az: -128, el: 6 })`). The sails should
      glow, and their battens, stencils and patches should show as shadows inside the cloth.
- [ ] **Close-ups.** Frame any part with `__view({ az, el, dist, target: [x, y, z] })` (`target` is in
      ship metres; without it every close-up frames the hull centre). Batch views with
      `capture.mjs --jobs jobs.json --out <dir>`, where each job is
      `{ "name", "query", "size": [w, h], "eval" }`:
      `[{ "name": "prow", "query": "ship=wyrm&manual=1&wind=0&warm=200&flow=0&hud=0", "size": [1200, 900], "eval": "__view({ az: 70, el: 12, dist: 14, target: [0, 2, 16] })" },
        { "name": "backlight", "query": "ship=wyrm&manual=1&warm=200&flow=0&hud=0", "size": [1440, 900], "eval": "__view({ az: -128, el: 6 })" }]`.
      The read tool caches images by path: write re-renders to a new `--out` before looking.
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
- `__burst(s)`, `__blow({ origin, dir, speed } | null)`, `__view({ az, el, dist, target })`
- `__leakCheck(cycles)`, `__hub.telemetry()`

URL parameters:
- `ship`, `wind`, `speed`, `from`, `gust`
- `flow`, `forces`, `hud=0`
- `manual=1`, `warm=N`
- Defaults: the app opens with wind **on** at 14 m/s; pass `wind=0` for wind-off renders (the capture
  jobs do). `contact=0`, `fx=0` and `shade=0` drop the contact pass, all post and wind shading, which
  is how you bisect a render artefact.

## Pitfalls (each one happened)

Grouped by where they bite. Each entry is the symptom first, then the fix.

### Look-dev and render

- **Washed-out render.** With AgX and dense haze, the sand, sky and canvas all collapse to beige.
  Use ACES at exposure 0.9, a stronger zenith blue, and haze at or below 0.00032 (the `main.js`
  default; `?haze=` overrides it).
- **A dark ship that reads as a hole.** A hull painted near-black against a bright dune needs a fill
  light and lighter materials, not a brighter albedo hack; raise the metal's base colour and add a
  fill from the shadow side.
- **Contact shadows on glowing parts.** A naive SSAO-style contact pass darkens emissive ports and
  lanterns until they read as dim discs. Gate the darkening on the sun dot the surface normal.
- **The "rain" look.** If the flow streaks are too dense or too long, they read as rain. Keep about
  1,500 particles, 9-point trails sampled every 3 ticks, and alpha ≤ 0.6 that fades along the trail.
- **Overlapping HUD.** At 1440 px the roster and the hint panel collided. The roster is left-anchored
  below 1500 px wide and the hint sits bottom-right.

### Hull, structure and deck

- **Primitive tells.** A sphere head, a box cabin or a cone fin reads as a placeholder from any
  distance. Loft it, round it (`box` bevels by default), or extrude a shaped `panel`.
- **A hull that reads as one extrusion.** Even a correct loft looks like a shaded tube without
  plank construction. Give every hull `strakes`, `lap`, `crown`, a `sheer` and `tumble`, and vary the
  plank tint; without those, no amount of texture hides it.
- **Extruded-looking hulls.** A dark hull with 6 strakes and a flat rail reads as one extrusion at
  gallery scale. Raise the ends (`sheer: [stern, bow]` plus taller end stations), add strakes and lap
  (9 / 0.16) and a third wale, and run a spiked rail: raked stanchions off `H.at(t, gunwale)` that
  carry on past the rail as thorns, with the rail threaded through each stanchion's mid point so it
  climbs with the sheer and touches every post.
- **Stubby pods for a long, low reference.** Hull stations that end bluntly at ±2 m of the deck make
  pods. A long, spiky sketch needs stations drawn out to a point (`hw` 0.1 at the stem and the tail),
  `sheer` sweeping the ends up, `tumble` 0.15–0.2 so the topsides lean in, and superstructure as
  raked, low `cabin` profiles (sloped front and back, 1–1.2 m tall, stepped) instead of boxes.
- **Flat extruded fins.** A `panel` oar or fore-fin is visibly a slab. Use `k.fin` (tapered, cambered,
  bent, twisted) and give the oar a rowlock collar.
- **Plastic tube ribs.** Pale straight tubes across a deck read as PVC, not bone or timber. Thin them
  (0.08), darken them, and add joints (small spheres) and a pointed end; and make sure the roughness is
  high enough that they don't catch a specular streak.
- **Corduroy decks.** Deck UVs derived from the hull's plank spacing tile the plank texture dozens of
  times across the beam, so a deck reads as ribbed fabric. Scale deck UVs about four times coarser
  than the hull's.
- **Clutter behind the bulwark.** Deck props placed at the gunwale section (`s ≈ 0.05`) sink below the
  rail and disappear. Sample the deck top (`H.at(t, 0.0).y`) and slide the prop inboard about a third
  of the half-beam, or it will never be seen at reference framing.
- **Facing the wrong way.** Don't rotate the ship to match the reference. Bow-left is `az ≈ 90`,
  bow-right is `az ≈ -90`, and raising `el` shows the deck and wing planforms. Run `silhouettes.mjs`
  once, set `view.az`/`el` to its best fit, and only then tune `hero: { k, shift }`: moving `view.az`
  later re-crops the hero.

### Sculpts and creatures

- **Jaw swung away from the head.** Rotating a loft about the world origin moves it metres away.
  Rotate about a `pivot` at the hinge, which is the `loft()` default.
- **Sculpt seams and lumps.** A hard `union` (k = 0) of two ellipsoids leaves a crease that reads as
  a modelling error; use k = 0.3–1.2 for organic blends, and only 0.05–0.2 where a plate edge or a
  bone joint should stay crisp. Metal wants `plating` + `hammered`; skin wants neither.
- **Sculpt material renders black.** The sculpt material needs `vertexColors: true` on white
  (`k.sculptMat()`); a tinted or textured material drops the baked albedo and occlusion.
- **Live meshing at startup.** Meshing an SDF in the browser costs 1–3 s per part. Bake it with
  `.claude/skills/desert-airship-craft/scripts/bake.mjs` and commit `ships/baked/`; a missing bake
  must only be a fallback.
- **Faceted thin sculpts.** Surface nets need cells smaller than the thinnest feature; a 0.3 m curl
  at 0.045 m cells shows every step. Use `smooth` (Taubin) and a slightly fatter tube radius.
- **Faceting under a hero lens.** 0.085 m cells are fine at reference distance and obviously stepped at
  1440². Bake close-up parts at 0.042–0.06 m and add `smooth: 1`.
- **Quilted-pillow armour.** Soft `plating` seams with full lift and a low-frequency `hammered`
  (amp 0.025) inflate every plate into an upholstered cushion. Riveted sheet armour is
  `plating({ hard: true, lift ≈ 0.05, groove 0.03, gw 0.07, rim 0.008 })` (nearly flat plates with a
  chamfered, rolled proud edge that steps over the next one), a fine `hammered(0.006, 9)`,
  `S.wornMetal` (patina in the grooves, bright scratches on the edges), and rows of small rivets
  (r ≈ 0.055, 4 along each proud edge, 3 down each seam). A few big gold studs read as buttons.
- **Scales that read as pyramids.** `S.plating` with `lift` ≥ 0.05 and `flat` ≤ 0.3 gives faceted
  pyramids at close range. For feathered or scaled skin, use `lift` 0.016–0.03, `groove` ≤ 0.011,
  `flat` 0.55, `rim` 0 and `smooth: 2`. For feathers on a head, use `S.featherScales` instead (next item).
- **Woven-basket feathers.** `plating({ round: true })` on a head lays scales on a regular (z, arc)
  lattice, which reads as a woven basket or quilt. Use `S.featherScales({ size, lift, center, radius,
  origin, seed, dir })`: each scale is its own teardrop of random size, tilt, aspect and lift, larger
  than its jittered cell so neighbours overlap, rising from a buried root to a lifted free edge; the
  max over neighbours shingles them along the surface. Blend a coarse layer (crown, nape) into a
  fine one (face), and paint each scale darker at the root and lighter at the tip from the same
  displacement value (`S.paint(f, (p) => 0.6 * (1 + plumage(p) / lift), dark)`), or the overlap only
  shows as thin cracks.
- **Feathers as ribbons.** `k.feather` at width 0.5+ in saturated colours reads as party streamers.
  Use width 0.2–0.35 with `taper: 1.4` (a lanceolate vane, widest a fifth of the way up and drawn out
  to a fine tip) in dusty olive, straw and oxblood.
- **Cone teeth.** Uniform white cones in a row read as a papercraft shark. Curved fangs with a gum
  line, varied length and a slight inward roll are the difference between a prop and an asset.
- **A mouth as a dark plate.** A jaw painted black inside reads as a hole. Build a cavity: a lofted
  mouth volume, a tongue, a continuous gum ridge (a tube through the rim points), a throat that recedes
  into shadow, and a worked fang row on top of it. Also avoid a near-black liner and a dark disc for
  the throat: that combination reads as a flat black rectangle behind the teeth. Use wet dark-red
  flesh (`vertexColors`, DoubleSide) with a z-falloff baked into vertex colours, squared on the liner
  so the gloom closes in fast. Lay ribbed palate rugae on the roof: tubes through
  `k.surfaceHit(..., [0, 1, 0])` points, filtered to `object === lining`. Finish with a hollow
  tapering gullet lathe ringed with cartilage tori, fading to about 3% brightness.
- **Toy-light eyes.** A bright disc in a socket, or an emissive iris ring at glow > 1, reads as a lamp or an LED. Use
  `k.organicEye(pos, normal, r, { iris, slit, lidMat, glow ≤ 0.6, sink })`: a wet clearcoat globe,
  a vertex-coloured iris dome and shell-cap lids. On a skull with a sculpted socket boss, hollow the
  boss end with a sphere subtract, put the eye centre on the boss axis and pass `lidMat: false` so
  the bezel is the lid; free-standing lid caps on a side-facing eye read as a hat brim.
- **Deep sockets swallow the eye.** A subtracted socket is mostly in shadow; put the glow *outside*
  the deepest point and keep the outer rim proud of it.
- **Ring-stack eyelids.** Shell caps plus tori read as cartoon lids. Sculpt the lids into the head
  SDF: a thin `S.shell` of a sphere round the eyeball, intersected above (upper, hooded) and below
  (lower) an almond opening and with the eye's forward half-space, smooth-unioned (k ≈ 0.14) into
  the cheek; then `organicEye(..., { lidMat: false, sink: 0.35 })` with the globe centre on the
  shell centre. Paint a dark lid margin and the bare facial skin as one soft-edged ellipsoid patch
  (`(1 − e) · 3`, mottled), never a band clipped by a `y >` test (it bleeds as a smear).

### Sails, wings and cloth

- **Sails too small and too high.** Concept sails reach down to the deck and far aft. Measure them
  against the hull and drop the tack to just above the gunwale, but clear of any deck furniture.
- **Sails that never move.** A sail pinned on every edge can't billow without stretching. Leave the
  leech and part of the foot free, add `slack`, and lower `interiorK`.
- **Sails that melt.** Too much interior freedom combined with gravity makes a calm sail sag into a
  bag. Keep `interiorK` at 0.005 or more, keep `camber` in the rest shape, and keep membrane
  `gravity` at 3 m/s² for sails (pennants use 7).
- **Mast through the sail.** A lug sail hung in the mast's plane shows the mast as dark stripes
  wherever the belly falls behind it. Offset the sail to one side.
- **Blocky holes.** Cutting cloth cells by their centre sample turns round holes into squares. Keep
  any cell that is partly covered, let the texture's alpha test cut the outline, and weight the
  aerodynamics by coverage. `membrane.js` already does this.
- **Wings read as ladders.** Too many ribs, or a chord that is too thin, makes a wing look like a
  ladder from the reference angle. Use 5–6 ribs and a chord of at least a third of the span.
- **A fin that never meets air.** A fin built as a rigid solid is only right when it is armour. Anything
  that catches wind (oars, pectoral fins, steering vanes) belongs in the membrane system: `wing` or
  `fanFin` with a leading-edge spar, ribs fanning aft, a scalloped trailing edge and camber — so it
  flexes and pushes the hull like every other surface.
- **Pennants frozen in their rest pose.** Pennants need real gravity (7) and a high `flutter`, or they
  stay rigid in still air.
- **Plush envelopes.** A dome of one-tone cloth reads as a cushion, and a deep sag between ribs reads
  as inflated pillows. Keep the cloth matte (roughness ≈ 0.86) with a thin, tight lacquer
  (`clearcoat ≈ 0.22`, `clearcoatRoughness ≈ 0.12`) so the sheen only shows in the highlights; set
  translucency ≈ 0.05 and `shadowSide: BackSide`; make the ribs brass or lacquered bone; displace
  the shell only slightly between ribs (sag ≈ 0.045·sin(πu) plus tension wrinkles
  `0.012·sin(φ·16 ± u·6)·√sin(πu)`), at `ring`/`segs` 120/200 so the wrinkles don't facet. Print a
  woven pattern on it (twill, panel stripes, borders of stepped diamonds). Never hang cloth pennants
  on a closed envelope: with no wind they lie on it and z-fight into dark streaks.
- **Prints that vanish on a hull.** The hull's plank UVs squeeze a cloth stencil into a sliver and
  the cloth texture clamps (it does not repeat), so a tapestry print on a `closeTop` dome never
  shows. Rewrite the dome's UVs: u = length fraction in [0, 1], v = the mirrored section angle
  `(atan2(y − cy, |x|) + π/2) / π`, so borders run along both flanks.
- **Polka-dot skull insignia.** A skull built from filled circles reads as a cartoon mask at hero
  scale. Paint it on an OffscreenCanvas layer: ragged base coat, directional brush strokes, ragged
  dark sockets and a nasal notch, a broken tooth row, chips cut with `destination-out`, hairline
  cracks, then a sun-fade gradient before compositing into the sail texture.

### Materials, glass and glow

- **Flat AO.** Baking dust and grime per vertex is free, but crevice darkening also has to reach the
  albedo: raise the mottle and the per-plank/plate tint variation, and give props their own stronger
  dust (`weather(g, { dust: 0.6 })`) so crates sit in the sand they are standing on.
- **Black meshes.** A `vertexColors` material on geometry that has no colour attribute renders black.
  `kit.mesh()` auto-weathers missing colours; if you build meshes by hand, call `weather()` on them.
- **Black rivets.** `k.metal()` sets `vertexColors: true`; on a mesh without a colour attribute
  (studs, lids, any primitive) every vertex reads black. Use `k.brass(color)` or `k.matte` there.
- **Ghosted parts through a sail.** GTAO's depth/normal prepass renders the scene with a single
  `MeshNormalMaterial` override, which is single-sided: every sail seen from its back face is
  missing from it, and the occlusion of whatever sits behind (ports, rivets, a pod) is drawn onto
  the cloth. `main.js` sets `gtao.normalMaterial.side = DoubleSide`; keep it. To isolate such
  artefacts, render the same view with `?contact=0` and then `?fx=0`.
- **Glowing sail glyphs.** Light ink on a translucent sail transmits more backlight than the cloth
  around it, so a near-white glyph glows like a sign. Paint glyphs in a mid-tone ink (Saw-Jaw:
  rgba(158,136,108,0.86) on red), not cream.
- **Plastic membranes.** A saturated colour at low mottle reads as plastic: give fin and oar canvas
  `stains` ≈ 0.6, `mottle` ≈ 0.34, `fade` ≈ 0.4, `streaks` ≈ 0.9, `wear` 3, translucency ≈ 0.2,
  a desaturated base, and matte (not glossy, not wood-grained) ribs.
- **Stick clusters.** Many dark battens running past a scooped leech, plus near-black rigging,
  read as a bundle of sticks at gallery scale. Use 3–4 battens, `sparR` ≈ 0.085 in a mid-grey
  wood, and greyed, thinner lines (`k.rope(a, b, { color: 0x4e463e, radius: 0.032 })`).
- **Translucent panes leak.** `MeshPhysicalMaterial` with `transmission > 0` allocates a transmission
  render target per material, and the leak gate (`--leak`) fails with one extra texture. Use one
  shared pane material with `transparent` + `clearcoat` and no transmission, or accept the target and
  budget it.
- **Porthole glints.** A full-strength glowing highlight pill on every glazed port reads as a toy
  glint; the pane's clearcoat already catches the sky. Keep the catch-light small and dim (now the
  default), and pass `glow ≤ 0.6` for lamplit glass. Glowing coloured ports (teal) read as LEDs:
  use brass bodies and dim amber glass.

### Physics, performance and tooling

- **Wild heel numbers.** Hand-tuned hull springs either explode or barely move. Always use
  `calibrate()`, and scale with `calibration: { heelRad, drift }` per ship if needed.
- **400 ms hitch on the first view.** New ships compile their shader programs on first sight. Call
  `renderer.compile(scene, camera)` right after loading a ship (the shell does this).
- **`Math.hypot` in hot loops.** It is several times slower than `Math.sqrt(x*x + y*y + z*z)` in
  V8, and the cloth solver halved its cost when it was swapped out. Precompute inverse masses, and
  solve bend links once per substep rather than once per iteration.
- **Allocations in hot loops.** `pointVelocity` and `windAt` run for every particle on every frame,
  so reuse vectors. A single `new Vector3` per particle costs visible frame time with 7 ships'
  worth of sails.
- **Headless WebGL.** Use `--headless=new` with `--enable-unsafe-swiftshader`. Render with
  `manual=1&warm=N`, not with sleeps; the RAF loop is throttled when the page is hidden.
- **A gate that cannot pass.** Measure before you promise: a bbox-normalised IoU between a 3D render
  and an illustrated reference plateaus well below 1. Treat such a metric as relative (must not drop)
  and keep the human "does it read" check as the real acceptance.

## Testing the skill itself

Every few rounds, have a fresh agent with no project context build one ship from scratch, in a
scratch folder, from this file alone. Pin the test to a committed skill revision, not a working tree
someone is editing. Round 12's test built a passing Dauntless with no NaN, no leaks and 0.39 IoU in
about an hour. It found 17 gaps, which are fixed here: missing `--base`/`PORT`, a silhouette
default that could never pass, a renamed template, an undocumented network step, no gallery
template, rain in hero shots, a haze contradiction, a duplicated pitfall, and no API reference.

Round 16 repeated it on the Wyrm Corsair, pinned to the restructured skill. The agent built a
recognisable ship (sculpted skull and jaw, shredded sails, armour belt) in about 19 minutes with
every gate passing and IoU 0.559. It needed engine source for 9 of 22 gaps, all fixed here: `crate`
`rot` and `mast` `cap` types (both now also accept the obvious guess), the `sheer` order, a
contradictory clutter pitfall, `seat` reach, `platesOn` lift and belly-hull offsets, undocumented
sculpt displacement fields and rotate sign, stale dark-cloth and stitch-ink advice, sculpt weathering
on dark iron, standing-rigging slack, `fps.mjs` failing at exactly the 60 Hz cap, undocumented
`--jobs`/`__view` targets, reference shadows in IoU, no edge warning, view/hero ordering, `bake --help`
running a bake, patches on black cloth, and no gallery screenshot recipe. The lesson: a fresh agent
trusts the cheat sheet over prose, so every signature there needs types and defaults.

## Extending

- **New ship.** Copy `ships/_template.js` (scaffold keeps it), fill in the silhouette read, add it to `ships/index.js`,
  run `check` then `capture`, and compare the result with the reference.
- **New sculpt primitive.** Put the maths in `engine/sculpt.js` (pure, no three.js) so `bake.mjs` and
  the browser share it, bump `SCULPT_VERSION`, re-bake, and add a line to step 3b.
- **New post pass.** Add it to `engine/post.js` with an `update(camera, ...)` hook and a URL flag, then
  wire it in the app shell beside the contact and DOF passes; re-run `fps.mjs` before keeping it on.
- **New surface type.** Write a shape function and use `customSail`. Only add a builder to
  `sails.js` once two ships need it.
- **Engine changes.** Edit `templates/engine/` in the skill, re-sync the app's `engine/` from it
  (`check.mjs` warns about drift), and re-run captures for every ship.

## v2 changelog: what was imported, and what was not

v2 is a deliberate import from `mechanical-3d-craft` v1.0 (Matt Barty, MIT — vendored verbatim at
`.claude/skills/mechanical-3d-craft/`). The full axis-by-axis audit is in
[references/v2-import-audit.md](references/v2-import-audit.md). In short:

**The gap this skill actually had.** It shipped *more* gate infrastructure than the mech skill and
*fewer assertions inside it*: four of the seven gate rows were self-reported or human-judged, nothing
asserted an interpenetration test at all, and the material table gave roughness for exactly one class.
The mech skill's discipline — every claim has a number, every number has a bound, every bound is
checked by a script — is what v2 copies.

| Imported | Where it landed |
| --- | --- |
| Pose-swept clipping gate (mech Law 2.3, adapted from a BVH sweep to a 40-pose contact-graph diff) | `scripts/clip.mjs`, gate table, new "Clipping gate" section |
| Numeric telemetry assertions (Law 7.2) | `capture.mjs` `ASSERT`, "Assertions" table, `--ladder` monotonicity run |
| Per-surface material calibration floors (Law 3.2) | step 6, nine classes incl. chrome rods, decals, rubber |
| Multi-view proportion lock + asymmetry inventory (Law 1.1) | step 1, with a proportion table in hull lengths |
| Named presentation state set, 1:1 / 16:9 contract, zero baked UI chrome (Law 1.4, Law 6) | step 9 |
| Contact sheets and "never sign off from one frame" (Law 7.1) | step 9 + gates table |
| Named rig joints with engagement numbers (Law 2.2) | step 5 joint table |
| Detail ladder and per-ship cost budget (Law 2.4/3) | step 5, `qa-report.json` |
| "Grime must raise roughness" (Law 3.3) | step 6 |

**What did not transfer, and why** — honest list:

- **Nano Banana 3 concept studies** (Law 1.1): no asset-generation budget here. The substitute is the
  three-view written lock plus `silhouettes.mjs`'s best-fit camera search, which measures the same
  thing (does this silhouette read against the reference) without a generator.
- **Baked 2048² UV1 cavity/curvature/grime atlas** (Law 3.1): needs a DCC or a Cycles bake. This
  pipeline has neither. Hulls already get cavity from `seams`/`strakes` and the contact-shadow pass;
  sculpts bake AO into vertex colours. A true second UV channel would be a Blender step, so v2
  deliberately keeps the cheaper three approximations.
- **40-pose BVH mesh-pair sweep** (Law 2.3): brute-force triangle intersection is not affordable in
  the browser every round. The contact graph in `engine/attach.js` is O(parts) with a spatial grid and
  runs in 10–270 ms/ship, which is what makes 40 poses viable.
- **Foley `.ogg` banks through a shared `AudioBus`** (Law 5.2): no audio asset pipeline (and the
  airship app is silent by design). Only the mute discipline is worth keeping if audio ever lands.
- **Zero-slip locomotion IK with foot plants** (Law 4.1): airships do not walk. The transferable half —
  anchors updated in world space so nothing "swims" — is already how `weather()` and rope ends work.
- **Day/TV/FLIR optics and the 288 px dock** (Law 6): presentation-specific to the mech lookdev studio;
  the invariant it teaches (controls never reflow between modes) is folded into step 9.
- **Draco / 32 MiB caps** (Law 2.4): this pipeline bakes locally and stores `.bin` sculpts, so the
  problem does not arise.

**Provenance.** `mechanical-3d-craft` is MIT licensed, copyright © 2026 Matt Barty; the vendored copy
keeps its `LICENSE` and its `SKILL.md` is unmodified. Source:
https://github.com/mattbarty/mechanical-3d-craft
