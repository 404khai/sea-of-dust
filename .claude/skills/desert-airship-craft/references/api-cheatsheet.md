# API cheat sheet

These signatures come straight from `templates/engine/`. Read this file before you write a ship, so
you don't have to open the engine. Positions are `[x, y, z]` in metres, with +z toward the bow, +y up
and +x to starboard. A `mat` is a material from `k.wood/metal/brass/matte/...`.

## Ship definition (`ships/<id>.js`, default export)

| field | meaning |
|---|---|
| `id`, `name`, `archetype`, `credit`, `reference` | identity; `reference` is a URL relative to the app (`../references/x.jpeg`) |
| `note` | one line for the gallery card (optional; falls back to `credit`) |
| `length` | hull length (m), used to calibrate the hull body |
| `com` | centre of mass `[x, y, z]` |
| `altitude` | y offset of the whole ship (default 0) |
| `view` | `{ az, el, dist, target }`: the reference camera; the silhouette search and `__hero` start here |
| `hero` | `{ k = 1.32, shift = [0,0,0] }`: hero framing distance factor and target shift (1.5–1.75 shows a whole ship with big fins) |
| `calibration` | overrides for `HullBody.calibrate`: `{ heelRad = 0.13, pitchRad, yawRad, drift, periodRot, periodPos, zeta, refSpeed }` |
| `halfRate` | `true` solves membranes on alternate ticks at 2× dt (heavy grids only) |
| `sculpts` | `{ name: () => ({ sdf, bounds: [[x0,y0,z0],[x1,y1,z1]], cell, smooth, ...extra }) }`; extra fields (e.g. `sockets`) are readable from `build` via `this.sculpts.name()` |
| `build(k, THREE)` | builds everything with the kit `k` |

## Materials

- `k.wood(base, { seed, planks, tar })`, `k.metal(base, { plates, cells, rust, roughness, metalness, weather })`, `k.brass(color)`
- `k.matte(color, roughness = 0.85, extra = {})`: `extra` is passed to `MeshStandardMaterial` (for example `{ side: THREE.DoubleSide, vertexColors: true }`)
- `k.glow(color, intensity)`, `k.glass(color)`, `k.cordage(color)`
- `k.cloth(opts)`: see `sailCloth` below; normally built for you by the sail builders from `cloth: {...}`
- `k.sculptMat(roughness, metalness, extra)`, `k.hornMat({ roughness, clearcoat, clearcoatRoughness })`, `k.enamelMat({ roughness, clearcoat, clearcoatRoughness, translucency })`

## Hull and structure

- `k.hull({ stations: [{ z, hw, top, bot, vee?, wall? }], mat, deckMat, plank, strakes, lap, crown, tumble, sheer: [stern, bow], rail, railHeight, keel, wales: [{ s, r, mat, t0, t1 }], rivets: { s: [...], spacing, r, mat }, seams, seamDepth, offset, closeTop, obstacle, weatherOpts, seed })` returns `H` with `H.at(t, s)` and `H.normalAt(t, s)`. Here `t` runs 0 (stern) → 1 (bow) and `s` runs around the section (0 = starboard rail, 0.5 = keel, 1 = port rail).
- `k.loft(opts)` is `hull` with a closed top and no aero obstacle (pods, floats, fairings).
- `k.strakeOn(H, s, r, mat, { t0, t1, lift })`, `k.platesOn(H, { t0, t1, s0, s1, cols, rows, lift, thick, mat, rivetMat })` (`lift` ≤ the hull's `lap`, about 0.02–0.04, or the belt floats and fails `--attach`), `k.rivetsOn(H, s, spacing, r, mat)`, `k.railOn(H, mat, height)`, `k.bandOn(H, t, r, mat, s0, s1)`
- `k.cabin({ profile: [[z, y], ...], width, x, mat, trim, bevel, roof })`, `k.pane(pos, normal, w, h, glow, frameMat)`, `k.porthole(pos, normal, r, color, { rim, light, glass })`
- `k.spar(a, b, r0, r1, mat)`, `k.tube(points, r, mat, { segs, radial })`, `k.mast(a, b, r0, r1, mat, { hoops = 4, hoopMat, cap: mat | true (true = the mast's mat), top: { at, r, h, mat } })`, `k.lathe(profile[[r, t]], a, b, mat)`
- `k.box(size, pos, mat, rot, bevel)`, `k.sphere(r, pos, mat, scale)`, `k.cone(r, h, base, dir, mat)`, `k.panel(points2D, depth, mat, { origin, xAxis, yAxis })`
- `k.fin({ root, tip, dir, chord: [root, tip] | (v) => c, thick, camber, sweep, bend, twist, tipRound, nu, nv, mat })`: a rigid lofted airfoil blade.
- `k.both((s) => ...)` runs once for starboard (`s = 1`) and once for port (`s = -1`).

## Detail

- `k.crate(pos /* centre */, [w, h, d], mat, bandMat, rot = [rx, ry, rz] | yaw)`, `k.barrel(pos /* base */, ...)`. Props seat only if they start within 0.8 m of the surface.
- `k.barrel`, `k.coil`, `k.cannon(pos, dir, mat, brassMat, scale)`, `k.lantern`, `k.lanterns(a, b, n, color, sag)`
- `k.helm(pos, { axis, r, spokes, mat, trim, post })` and `k.bowsprit(base, tip, { r0, r1, mat, bandMat, jib, striker, stem })`, which returns the jib-boom end.
- `k.studs(points, normals, r, mat)`: instanced bolts.
- `k.fangs(points, dirs, { len, r, bend, spread, mat, gumMat })`
- `k.tendril(points, r0, r1, mat, { taper, gradient: [root, mid, tip], colorStain })`; `gradient` is written as vertex colours, so `mat` must be `k.enamelMat()` (or another `vertexColors` material)
- `k.feather(points, { width, mat, quillMat, splits })`
- `k.eyeball(pos, normal, r, iris, { rim, glow })` (stylised/mechanical only; reads as a toy light at hero scale)
- `k.organicEye(pos, normal, r, { iris, pupil, slit, lidMat, glow, lidUp, lidDown, seed, sink })`: wet globe, vertex-coloured iris dome, shell-cap lids; `lidMat: false` for an eye seated in a sculpted bezel; `sink` 0.35 puts the globe centre at `pos`
- `k.sculpt(name, mat, { pos, rot, scale, weatherOpts = { dust: 0.3, grime: 0.2 } })` places a baked sculpt. The default dust sands a dark iron sculpt toward tan; pass `weatherOpts: { dust: 0.05, grime: 0.3 }` for dark metal.

## Membranes (cloth with physics), from `engine/sails.js`

Shared options: `name`, `nu`, `nv` (grid; cost scales with nu·nv), `pins: { luff, head, foot, leech }` (anchor stiffness per edge: 1 = pinned), `battens`, `battenK`, `interiorK`, `slack` (1.02–1.035), `mask: tatter({...})`, `cloth: {...}` (see below), `sparMat`, `sparR`, `luffSpar`, `headSpar`, `footSpar`, `boltRope: ['luff', 'foot', ...]`, `density`, `stiffness`, `bend`, `flutter`, `damping`, `aeroScale`.

- `quadSail(k, { tack, clew, peak, head, camber, bellyDir, brace, ...shared })`: u runs tack→clew along the foot, v runs foot→head. The leech is u = 1.
- `fanFin(k, { pivot, lead, trail, radius: (v) => r, inner, ...shared })`: u is radial and v sweeps the angle from `lead` (v = 0) to `trail` (v = 1). There is no `brace`. To show its face to the camera, rotate the `lead`/`trail` vectors.
- `wing(k, { rootLE, tipLE, rootTE, tipTE, flex, curve: [a, b, c], ...shared })`: u runs root→tip and v runs LE→TE. `flex` is the leading-edge stiffness at the tip. Add dihedral by lifting the tip y.
- `customSail(k, opts, (u, v) => [x, y, z])`
- `tatter({ seed, leech, foot, head, freq, holes: [[u, v, r]], scallop, battens, crescent, shred: { n, depth, gap, taper, ragged } })`
- Returned membrane `m`: `m.nu`, `m.nv`, `m.idx(i, j)`, and the anchor `{ m, i, j }` for ropes.

## Rigging

- `k.rope(a, b, { color, slack = 1.015 (rest length ÷ distance; >1 sags), radius, strands, block: 'auto' | true | false })`. An end is `[x, y, z]` or `{ m, i, j }` (a sail particle: `i` runs `0..m.nu`, `j` runs `0..m.nv`, so the clew is `{ m, i: m.nu, j: 0 }`). Standing rigging (stays, shrouds) wants `{ block: false, slack: 1.002 }`; the default sags like a washing line on a 30 m stay.
- `k.pennant(at, dir, len, { width, color, stripe })`, `k.ratlines(top, a, b, rungs)`, `k.sparsOn(m, lines, mat, r0, r1)`

## Cloth texture (`cloth: {...}` → `sailCloth`)

`color, seed, seams, seamAxis ('u' | 'v'), stains, mottle, streaks, wear, fade, hem, reef, edge, stripes: [{ v0, v1, color }], patches: [{ u, v, w, h, color, blend = 0.3 }], stencil: (g, w, h) => {...canvas 2D...}, stitch (CSS colour; on dark cloth the default goes near-black, so pass a light thread), corners, translucency (0.1–0.45), sheen`

Defaults: `fade 0.12, mottle 0.08, streaks 0.5, wear 2`. Near-black cloth: `color: 0x141512, fade: 0`. Patches on black cloth need `blend` ≥ 0.6.

## Sculpt SDF (`engine/sculpt.js`, `import * as S`)

Primitives: `S.sphere(c, r, color)`, `S.ellipsoid(c, [rx, ry, rz], color)`, `S.cone(a, b, ra, rb, color)`, `S.box(c, [hx, hy, hz], round, rot, color)`, `S.strand(points, radii[] | (t) => r, color, k)`, `S.volute(c, u, v, { r0, turns, r1, t0, t1, n, color })`.

Operators: `S.union(a, b, k)`, `S.unionAll(list, k)`, `S.subtract(a, b, k)`, `S.intersect(a, b, k)`, `S.mirrorX(f)`, `S.rotate(f, pivot, [rx, ry, rz])` (rotates the shape; +rx swings +z geometry down, so a +z jaw opens with +rx), `S.displace(f, g)`, `S.shell(f, t)`, `S.recolor(f, color)`, `S.paint(f, mask, color)`.

Detail: `S.hammered(amp, freq, seed)`, `S.ridges(amp, freq, axis)`, `S.plating({ len, arc, lift, groove, gw, center: [x, y], origin, seed, round, jitter, rim, flat, hard })` (`hard: true`: flat riveted sheet with chamfered proud edges), `S.wornMetal(f, { patina, scratch, seed, amount })` (paint pass: patina in recesses, scratches on edges). `S.featherScales({ size, lift, center, radius, origin, seed, jitter, dir, overlap, barbs })` (overlapping teardrop feather-scales of random size/tilt/lift; negative = raised).

`hammered`, `ridges`, `plating` and `featherScales` return displacement fields, not shapes: apply them with `S.displace(f, field)`. `plating` lays rows along z starting at `origin` (a z value) and arcs around the axis through `center: [x, y]`, mirrored in |x| so both sides match.

Query: `S.probe(f, from, dir, maxDist)` returns `{ p, n }` or `null`.

Mesh spec: `cell` 0.03–0.09 m and `smooth` 0–6 (Taubin passes). Keep displacement detail at least 5 cells wide.

**Bake invalidation:** the bake hash covers the factory source and `SCULPT_VERSION`. When a change to `engine/sculpt.js` alters the output for an *existing* factory, bump `SCULPT_VERSION` and rebake. Otherwise `bake.mjs --check` passes against stale geometry.

## Placement and contact (round 13)

| Call | Does |
| --- | --- |
| `k.onSurface(p, dir, max = 1)` | point on the static surface along `dir` from `p` (`p` when nothing is within `max`) |
| `k.surfaceHit(p, dir, { max, back, skip, double })` | `{ d, point, object }` of the nearest static triangle (grid-marched) or null |
| `k.record(fn)` | meshes added while `fn` runs |
| `k.seat(parts, dir = [0, -1, 0], { max, embed })` | after build: drop parts onto structure, or back buried parts out |
| `k.later(fn)` / `k.settle()` | defer placement until after `def.build` (`Ship` calls `settle`) |
| `k.footOn(a, b, r, mat)` | extends a spar or mast foot onto what it stands on (used by `spar`/`mast`) |
| `mesh.userData.free = true` | exempts a deliberately loose part from the detached-part gate |
| `window.__detached({ tol })` | `{ parts, groups, detached: [{ parts, gapM, center, size, kinds, src }] }`; `src` needs `?attach=1` |
| `capture.mjs --attach [--tol 0.02]` | fails any ship with a detached part or a rope end belayed to air |
| `k.feather(pts, { width, taper })` | `taper > 0`: lanceolate vane |
| `k.porthole(p, n, r, c, { glass, glow })`, `k.lantern(p, mat, c, s, hook, glow)` | glow intensity (keep it under the bloom threshold) |
