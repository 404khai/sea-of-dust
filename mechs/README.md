# Mech workshop

Offline WebGL2 / Three.js machine designs, built from the gate discipline in
[`mechanical-3d-craft`](../.claude/skills/mechanical-3d-craft/SKILL.md) (Matt Barty, MIT — see that
folder's `LICENSE` and source link). Nothing here touches the network: Three.js is vendored under
`mechs/vendor/three`, and every texture is painted into a canvas at load.

```
node mechs/tools/serve.mjs 5321        # then open http://127.0.0.1:5321/mechs/
```

The page reads `?mech=<id>&pose=<state>&view=<hero|close>`; with no query it opens the first machine in
the roster at `idle`.

| Machine | Class | Height | File |
| --- | --- | --- | --- |
| ST-07 Barchan | bipedal heavy walker | 6.4 m | `designs/barchan.js` |
| SK-12 Salt Ox | quadruped pack hauler | 4.5 m | `designs/saltox.js` |
| CR-09 Carrion | hexapod repair crawler | 3.8 m | `designs/carrion.js` |

Roster order is presentation order (heaviest silhouette first) and lives in `designs/index.js`.
`DESIGN-API.md` is the contract a new machine has to satisfy; `designs/_template.js` is a starting
point if one exists, otherwise copy the closest machine and rewrite its header.

## What a design owes the gate

Every design declares a silhouette lock in its header (proportion table in body heights, asymmetry
inventory, palette), a `view` and `closeup` framing hint, and a `build()` that returns
`{ root, body, update, setPose, telemetry, measureSlip, poses }`. Telemetry budgets are hard:

| Field | Bound |
| --- | --- |
| `footSlip` | ≤ 0.0006 m per frame, planted feet only |
| `groundErr` | ≤ 0.001 m |
| `legReach` | ≤ 1.0 (no IK over-extension; keep the rest stance at ≈0.95 or under) |
| `pistonOverlap` | ≥ 2.0 barrel radii on every actuator |

```bash
# render + budget gate: hero 3/4 and close-up for every machine
node mechs/tools/capture.mjs --base http://127.0.0.1:5321/mechs/ --out ~/shots

# the same budgets, but swept across all four presentation states
node mechs/tools/qa.mjs --base http://127.0.0.1:5321/mechs/ --out /tmp/mech-qa

# six rebuild cycles: geometry and texture counts must come back to baseline
node mechs/tools/capture.mjs --base http://127.0.0.1:5321/mechs/ --leak
```

A machine is not finished because a render looks right: it is finished when `qa.mjs` prints `ok` for
every state and the hero/close-up pair reads at 100 % and at card size.

```bash
# production smoke test: 4xx, console errors, a blank canvas, or a boot fallback all fail it
node mechs/tools/live.mjs                     # default base https://sea-of-dust-game.vercel.app
node mechs/tools/live.mjs http://127.0.0.1:5321
```

`live.mjs` checks `/mechs`, `/mechs/`, the three machine deep links (`?mech=barchan`, `?mech=salt-ox`,
`?mech=carrion`) and the landing page's workshop card. `?mech=` accepts either the file id or the unit
code, so `SK-12` and `salt-ox` land on the same machine.

If the browser cannot give the scene a WebGL2 context, `index.html` shows a labelled fallback panel
over `poster.jpg` (captured with `?ui=0`) instead of a black page, and sets `window.__bootError` so the
gate fails on it rather than passing a blank canvas. Asset URLs are root-absolute (`/mechs/...`) so the
page behaves the same at `/mechs` and `/mechs/`.

## Engine notes worth knowing before you build

- **Framing is frustum-exact.** `main.js` fits all eight corners of the model's bounding box into the
  view frustum along the declared azimuth/elevation. A bounding *sphere* fit — the obvious
  implementation — silently crops anything tall and thin, because it frames the diagonal.
- **Extruded plates need `K.projectUV(geo)`.** `ExtrudeGeometry` UVs are in world units, so a plate
  sampling a painted texture lands on one texel and reads as flat colour.
- **Normals come from the albedo.** `mat.js` derives a luminance-Sobel normal map from the same painted
  canvas that carries the chips and grime, so a chipped edge is a raised edge.
- **`M.variant(mat, seed)`** re-phases a material's maps. Use it per plate: identical texture phase
  across neighbouring plates is the fastest way to make a model read as a toy.
- **`leg.reach`** is measured against the IK target, not the ankle mesh: if you hang a foot assembly
  that extends below the ankle joint, the sole can sit under the ground plane with `reach` still green.
