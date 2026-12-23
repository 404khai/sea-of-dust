# Audit: `desert-airship-craft` (A) vs `mechanical-3d-craft` (B)

**Inputs.** A = `404khai/sea-of-dust` `.claude/skills/desert-airship-craft/SKILL.md`, 977 lines + 3 references + 12 engine templates + 7 scripts (all read/verified). B = `mattbarty/mechanical-3d-craft` `SKILL.md`, 120 lines, 7 laws (read in full).

**Verdict up front.** A is the deeper *procedure* (10 steps, 978 lines, working engine, 22 verified pitfalls, self-test protocol). B is the stricter *contract*: every law carries a machine-checkable number and emits an artifact. A's single largest structural weakness is that its gates are **lateness-placed and mostly report-only** — its one clipping gate is delegated to a human ("sweep the wind … to check for clipping", A 393–395) and the stress gate is explicitly attitude-free ("the stress gate checks NaN, errors and leaks, not attitude", A 580–581). B's is that it assumes Blender, an asset pipeline and a generative image tool. Neither dominates; the transferable material is almost entirely in B's numeric assertions and A's procedural depth.

**Unit-system check (asked for in axis 6).** A Hard rule 2 (45–46) is *stronger* than B Law 2.1: `+Y` up, `+Z` bow, `+X` starboard, metres, and "ship files never rotate the root to 'fix' a facing". B's "`+X` pitch axis" is incoherent in its own Y-up frame. The gap is not the convention — it is that B emits `*_rig_spec.json` and A emits nothing machine-readable.

---

## 1. Structure & ordering of procedure steps

| Aspect | B | A | Gap | Severity |
| --- | --- | --- | --- | --- |
| Rhythm | 7 numbered laws, "in order … Do not skip verification gates" (B 10); numerals live *inside* the law that needs them (Law 2.3 gate sentence sits between the CAD rules and the GLB budget) | 10 numbered steps (A 53–68), then a separate "Gates" section (557–567) that says "run after every change, not only at the end" (55–56) | A has no **gate-per-step** rhythm. Steps 3, 4, 5, 6, 7, 8 name **zero** numeric exit criteria; only step 9 has a command (A 501). The claim "Each step ends in something you can check" (A 72) is true only for step 10 | High |
| Gate placement | Gates are inline obligations; Law 7 *is* the QA law, positioned before "extending" | Gates sit after the whole procedure (557), i.e. structurally last, which is the ordering B's Law 7 preamble warns against ("Never declare a 3D build complete from static code inspection", B 99) | A's step→gate mapping is never stated. A reader can finish "Hull" (123) and "Sculpt" (212) with no obligation to run anything | Medium |
| Artifact emission | `*_rig_spec.json`, `*_clip_check.json`, telemetry JSON, `qa-report` (Law 2.1, 2.3, 7.2) | `qa-report.json` + `silhouette-iou.json` (A 111 / 684); bakes with source hash (A 239) | A emits 2 artifacts, both post-hoc; no per-asset certificate per part | Medium |
| Verifier ships with the law | B assumes the harness is built (`?manual=1`, `__ready`, `__tick`, `__hub.getTelemetry()`, B 107) | A ships 7 real scripts (scaffold/serve/check/capture/fps/bake/silhouettes) and documents their flags | **A is ahead.** B's "expose these hooks" is a to-do; A's are implemented | — |
| Self-test of the skill | none | "Testing the skill itself" (A 946–965): two pinned fresh-agent rounds, 17 and 22 gaps found and closed | **A is ahead.** B has no protocol for validating B | — |
| Failure-mode register | 4 "do not" clauses inside laws | 40+ first-person pitfalls, each "symptom then fix", grouped by where they bite (A 746–944) | **A is ahead** on prose; see axis 9 for the gaps in coverage | — |

**Sharpest single statement:** B's procedural law and its gate are the *same numbered item* (Law 2.3 is simultaneously "sweep 40 poses" and "require 0 overlaps"). A's equivalent content is split across a prose instruction nobody gates (393–395, "Do not intersect") and a gate row that measures something else (`--attach`, rest pose only, 594).

---

## 2. Verification gates: what B demands that A does not

A's table (557–567) has 7 rows: bakes fresh, static, runtime `--stress --attach`, leaks, frame rate, silhouette, by eye. Its runtime gate (583–592) fails on JS error, HTTP ≥400, off-host, `clothNaN > 0`, leak growth, and `--attach` detachment. That is a real gate set — and A's leak gate (6 cycles, A 564 / `__leakCheck(6)` in `capture.mjs:105`) is **exactly B's Law 7.3**. A's fps gate (≥60 fps, physics ≤3 ms/step, A 565, 640–666) has **no B equivalent at all**. So the comparison is specific, not blanket.

| B demand | Source | A's state | Exact weakness | Severity |
| --- | --- | --- | --- | --- |
| 40-pose overlap sweep across 5 states, `0` non-adjacent overlaps, `max_reach_err_m == 0.0` | Law 2.3 | `--stress` runs 35 m/s + 180° reversal + gust front for 600 ticks and asserts only NaN/errors/leaks; A states the gate "checks NaN, errors and leaks, **not attitude**" (580–581) | **No pose set exists.** No `stowed/idle/patrol/work/overdrive`. Clipping under wind is a human instruction (393–395), so a 20 m/s sail-through-spar ships green | **Critical** |
| `max_piston_err <= 1e-5` | Law 2.3 | no articulated actuator exists; rope ends are "carried on to the nearest surface (up to 0.8 m away)" (633) and must land within 12 cm (610) | no per-frame geometric error metric on any moving joint | High |
| Kinematic telemetry assertions as a JSON of zeros | Law 7.2 | telemetry *is* collected and written (`qa-report.json`, telemetry per job, `capture.mjs:100`) but **nothing is asserted**; the numbers are printed (`heel=…° billow=…m`, `capture.mjs:101`) | every acceptance number in A lives in the human checklist (721–727): "heel 7–15°", "billow 0.3–1.2 m", "monotonic response". Machine-checkable, currently unchecked | **Critical** |
| Multi-mode contact sheets, visually inspected (Studio / Atmosphere / Clay × every locomotion state × DAY / TV / FLIR) | Law 7.1, 108 | one `--hero` 1440² close-up per ship (514–517) + `--jobs` batching exists (711–716) but no sheet contract | A inspects **one wind state at one framing**. A's own evidence that this fails: "Round 8 shipped exactly that regression and nobody saw it until round 10" (350–354) | High |
| "Never declare complete from static code inspection or a single hero frame" | Law 7, 99 | implied by the by-eye checklist (704–731) and step 10 (537–555) | the prohibition is never stated; step 10's loop is "fix the top three, re-capture" with no breadth requirement | Medium |
| `jsErrors: 0`, `networkErrors: 0` | Law 7.2 | equivalent and **stronger**: fails on any console error, any HTTP ≥400, any off-host request (585–592) | none | — |
| 6-cycle memory zero-leak | Law 7.3 | identical: "geometries and textures equal after 6 cycles" (564) | none | — |
| Numeric silhouette budget | — | "IoU not below the previous round (relative)" (566); the script is "report-only unless `--min`" (37) and "Without `--min` it only reports" (684) | B has no IoU at all, so this is A's invention — but A ships it **off by default** and with no floor. A rationale is honest (illustrated plates plateau 0.50–0.60, 691–695) yet the gate is therefore vacuous on a fresh ship | High |
| "A gate that cannot pass" discipline | — | A 942–944 explicitly warns not to promise a bbox-normalised IoU | **A is ahead** — this is the most mature verification rule in either document | — |

**Net:** A has *more* gate infrastructure and *fewer* assertions inside it. Four of A's seven gate rows are self-reported or human-judged. B's set is small but every row is a boolean on a number.

---

## 3. Part-break / CAD conventions

| Aspect | B | A | Gap | Severity |
| --- | --- | --- | --- | --- |
| Canonical frame | Y-up, `+Z` forward, `+X` pitch, metres; never mix Z-up/Y-up without "an explicit transform manifest (`*_rig_spec.json`)" (Law 2.1) | Hard rule 2 (45–46): Y up, `+Z` bow, `+X` starboard, metres; camera `view` absorbs the facing | convention: A ≥ B. **Manifest: absent.** No file records per-part frame, pivot, axis or units, so a downstream consumer cannot re-rig | Medium |
| Real mounts | bolted slew ring, U-yoke, trunnion pin, clevis (Law 2.2) | "Every membrane hangs from something solid … A sail that floats free of its spar is a defect" (306–309); spa. Builders: `mast` with hoops/cap/top (189), bowsprit with gammoning/striker/martingale (361–364), helm on a binnacle post with `post`+0.07 (365–367), cannon "swivel yoke" (201), oar "rowlock collar" (782) | **No canonical joint vocabulary.** No gooseneck, gaff jaw, mast partner, masthead crane, pintle/gudgeon, deadeye/lanyard rule. Joints are implied by builder options, never named or given engagement numbers | High |
| Actuators | aim every cylinder each frame, `min_piston_overlap >= 0.08 m`, positive endcap clearance across full stroke (Law 2.2) | no hydraulic cylinders; `k.rope(a,b)` between moving membrane indices recomputes each sync (386–390, 482) — a functional analogue with **no overlap/clearance spec** | transferable core missing: a minimum engagement number for any two-part telescoping/turning joint | High |
| Zero-clip audit | 40 poses, mesh-pair BVH, `0` non-adjacent overlaps (Law 2.3) | static contact graph only: "one of its vertices lies within 2 cm of the other's triangles, or … edges pierce" (598–600), run on the wind-off build, `detached=0` required (613) | A's graph is a genuine zero-clip auditor (and it found ~170 floating groups, 615–616) but it is **rest-pose only** and only detects *disconnection*, never *interpenetration* of already-joined parts. A sail can pass through a spar with `detached=0` | **Critical** (see top-8 #1) |
| Clearance/embed tolerance | endcap clearance positive over full stroke | `--attach` tol 0.02 m (598), rope ends 12 cm (610), `seat` reach 0.8 m (626), hull doubling offset `hw + 0.04–0.05` with `lap ≥ 0.07` (140–142), plate `lift ≤ lap` (158–160) | A is **numeric and richer** on static fit — three independent tolerances (2 cm contact, 12 cm rope, 0.8 m seat) vs B's one | — (A ahead) |
| Lossless asset budgets | no destructive decimation; `KHR_mesh_quantization`, `UNORM16` UVs, prune hidden interior fasteners; `<= 32 MiB`/file; avoid Draco (Law 2.4) | quantised bakes (positions, i8 normals, u8 albedo, source hash, A 237–241); "~1 MB per part is normal"; sculpt 20k–70k verts, 1–2 per ship (299); ~2,500 cloth particles (385); ≤4 point lights (408) | **No file-size cap, no triangle cap, no draw-call cap, no texture-memory cap.** Nothing prunes interior geometry (B's "hidden interior fasteners" rule has no A counterpart; A's clutter is added, never audited for whether it can be seen) | Medium |
| Part-break quality rules | — | `k.fin` NACA-style tapered/cambered/swept/twisted vs extruded `panel` (178–181); architecture table replacing box/cylinder primitives (183–192); strakes/lap/crown (144–154) | **A is ahead** by a wide margin. B has no part-break craft rules at all | — (A ahead) |

---

## 4. Silhouette & proportion rules

| B | A | Gap |
| --- | --- | --- |
| **Multi-view concept lock**: "2–3 distinct silhouette studies … from consistent camera angles **before modeling**" (Law 1.1) | step 1 (74–103) reads **one** plate; "Camera: which side of the ship faces the viewer, whether the bow points left or right, and whether we look up or down at it. This becomes `view`" (88–90) | A has no second or third view. Reconciling a three-quarter plate's foreshortened sail area against a broadside render is exactly the failure the IoU overlay catches *after* the fact (683, "red/blue lobes"). No cross-view proportion audit exists |
| **Asymmetric, functional industrial silhouettes** — "cantilevered booms, exposed hydraulics, heavy intake housings, serviceable bolt flanges" over "generic symmetrical sci-fi armor" (Law 1.1) | silhouettes read field-by-field (`hw`, sheer, vee, tumble, 82–84, 128–131) but no art-direction preference stated; no rule about mirror symmetry | A's `k.both((s) => …)` (208) encourages mirroring everything. No counter-rule that the functional asymmetry (a stern castle offset, an outrigger only to leeward, the dhow's tack) is what makes a silhouette read |
| **Lighting & mood anchor** locked before lookdev: one high-contrast reference frame as the "visual north star so lookdev never drifts toward flat ambient fill" (Law 1.2) | lookdev *is* locked and not to be judged otherwise: exposure 0.9 ACES, key 5.2 / hemi 0.16 / fill 0.22, rim 1.15, haze ≤0.00032 (429–453) | **substantially present.** A's difference: A locks one lighting rig for all ships; B locks a *per-project mood reference* so the rig itself is validated against a photo. A has no "does our rig match the mood plate" step |
| **Pixel-locked lighting deltas**: relighting passes (`amber`, `cyan`, `red`) minus unlit base, blended in-shader so coloured spill crosses rivets and seams (Law 1.3) | none. A's warm rim (1.15) and cool kick (439) are fixed lights, not a baked spill map | **Absent.** Consequence A already suffers: "Glowing sail glyphs … glows like a sign" (911–912) and "Porthole glints … reads as a toy glint" (923–925) — both are un-gated light-spill artefacts |
| **Zero baked text / chrome in UI art** (Law 1.4, 20) | gallery card *is* the hero render (508); capture job queries pass `hud=0` by convention (714–715, 741) | rule never stated; `hud=0` is an example, not an obligation. A's gallery is reference-vs-render (520–524), so baked chrome would be visible but not prohibited |
| Proportion numbers | A gives: hull length 20–45 m and "measure everything else in hull lengths off the image" (92–93); hero `k` 1.32 default, 1.5–1.75 for full ship (505–506); `hero.az` 45 / `el` 14 for a long thin ship to fill ~80% vs 40% broadside (509–512) | **B gives none either** — Law 1 is art direction. A's real deficiency is not numbers but that it has no per-part proportion *record*: nothing like "beam/length 0.22, sail-area/hull-frontal 1.8, superstructure height 0.09·L, mast rake 4°" written into the ship header and re-checked after tuning |
| Quantitative silhouette scoring | **absent in B** | A's `silhouettes.mjs` (668–702): border-colour thresholding, largest connected component, bbox crop, camera search az ±60° × 7 elevations −16°…44°, red/blue/dark overlay, edge-of-grid lower-bound warning | **A is far ahead.** B's Law 1 has no measurement at all |

---

## 5. Panel & detail density

A is dense here and mostly numeric; the gaps are structural, not stylistic.

| Aspect | B | A | Gap |
| --- | --- | --- | --- |
| Stated densities | none explicit (relies on "watertight CAD exterior hero panels") | strakes 5–8/side with `lap` 0.06–0.09, `crown` 0.03–0.05 (144–154); stations 5–7 (137); `tumble` 0.08–0.14 (131); plates `lift` 0.02–0.04 on `lap` 0.07–0.12 (158–160); rivets r ≈ 0.055, 4 per proud edge, 3 per seam (817–818); scales `lift` 0.016–0.03 / `flat` 0.55 (819–821) | none — **A is ahead** |
| Per-metre fastener budget | implies via "pruning hidden interior fasteners" (Law 2.4) and "serviceable bolt flanges" (1.1) | rivet `spacing` is a builder argument (167) with no recommended value per hull length | no "N fasteners per m of seam" figure, so two ships can be an order of magnitude apart and both pass |
| Interior / hidden geometry | explicitly prunes it | never prunes; nothing counts what is invisible behind a bulwark | B's rule is a *budget* rule (draw calls + bytes). A has the pitfall that props sunk behind a bulwark disappear (789–791) but only fixes placement, never cost |
| **Detail ladder by view distance** | implied: roster portrait 1:1, world card 16:9, "match exact in-engine silhouettes" (Law 1.4) → detail must read at card scale | "Close-up quality is its own pass" (242) — but scoped to **sculpts only** (cell size 0.042–0.06, `smooth: 1`). Hero-vs-card detail tiers for rigging, trim and clutter are unaddressed | biggest density gap: A has sculpt-close-up rules with no rigging/clutter equivalent, and no statement of what must read at 900 px gallery size |
| Serviceability tier | "serviceable flanges", access, maintenance affordances named as silhouette and CAD concerns (1.1, 2.2) | deck clutter table (197–202): crate, coil, cannon, planking, grating, hatch | **no service/maintenance vocabulary** — no dog clamps, access hatch, patch plate, chain plate, or lifting eye. A's "expensive asset" feeling is cargo-first, not maintenance-first |
| Global budgets | ≤32 MiB/file; lossless only | ~1 MB/bake, 1–2 sculpts/ship, ~2,500 particles, ≤4 point lights, ≤3 ms/step, ≥60 fps | missing: total triangles, draw calls, texture bytes per ship. `fps.mjs` attributes long frames to "draw calls" (651) but there is no ceiling to check against |

---

## 6. Material layer order & calibration

**Layer contract.** B (Law 3.1) splits by **UV set**: UV0 = decals/stencils/numbers/micro-grain; UV1 = non-overlapping 2048² with R = Cycles cavity AO, G = curvature bevel wear, B = settled seam grime, plus a low-frequency macro tint. A (419) splits by **contributing pass**, in order: (1) albedo value variation, (2) vertex-colour object-space weathering (dust up / grime down), (3) normal + roughness micro-relief, (4) cavity bake + contact-shadow pass. A also mandates a specific mechanism B lacks: the screen-space contact-shadow march over ~1.2 m (444–449) and the "grime where curvature is concave, edge wear where convex" rule (420).

**What A is missing at the layer level:**

| Channel | B | A |
| --- | --- | --- |
| Second UV set | UV0 decals / UV1 bake-data | single UV role per asset; no overlay-UV concept |
| Curvature bevel wear as a map | G channel, per-texel | only inside SDF sculpts (baked cavity + albedo into vertex data, 230–232); hulls get none — the `seams`/`strakes` darkening is a *seam* effect, not a curvature effect |
| Seam grime channel | B channel | approximated by "drip streaks under seams and battens" in the cloth painter (342) and `rust` streaks from fittings (424) — both albedo-only, so they do not raise roughness |
| Macro tint | low-frequency map | per-plank/per-plate tint + `vary` jitter (411–418) — functionally equivalent, **A is fine** |
| Contact grime anchored in object space *and raising roughness* | Law 3.3: "physically raises roughness (killing specular reflections on caked metal)" | A anchors grime in object space ("never swims when the hull rolls", 421–423) but it is vertex-colour albedo only: **caked mud keeps full specular** |

**Calibration numbers.** B's floors are per surface class with both ends fixed plus `envMapIntensity` ceilings. A's table (399–409) is loose on exactly the classes B constrains hardest:

| Class | B (Law 3.2) | A (line) | Assessment |
| --- | --- | --- | --- |
| Painted industrial enamel / hull plating | rough 0.62–0.72, metalness ≤0.20, env ≤0.45, **zero clearcoat** | **no enamel class exists.** Nearest: `k.matte` "roughness ≥ 0.55" (405, code default 0.85) and `k.metal` | **Missing class.** A has no painted-plate row at all, and no zero-clearcoat-on-enamel prohibition. Painted hull plating is the single most common airship surface in `reference-breakdowns.md` |
| Structural dark steel | rough ≥0.50, env ≤0.50 | `k.metal` "metalness 0.45–0.75" (403); code sets `metalness 0.7, envMapIntensity 0.9` (`kit.js:126`) | **Loose and over- shiny:** env 0.9 is ~1.8× B's ceiling; no roughness floor stated (code relies on a roughnessMap, 403 "blotchy roughness") |
| Turned brass/bronze | 0.38–0.48 / 0.80–0.92 | "roughness 0.42, metalness 0.9" (404, `kit.js:129`) | **calibrated, matches B** |
| Wiped chrome piston rods | 0.14–0.24, metalness ≥0.92, env ~1.05, "keep rods cleaner than surrounding mud" | no chrome class. `k.glass` env 1.6 (406), porthole pane env 2.6 (`kit.js:599`) | **Missing class**, and A's two most env-heavy materials sit well above B's highest (1.05) — the porthole pane at 2.6 is the direct cause of the "toy glint" pitfall (923–925) |
| Decals & stencils | rough ≥0.72, metalness ≤0.08 | stencils are painted into the sail texture (426–427) with no material row; `k.matte` floor 0.55 would be 0.17 too low if used | **Missing class + loose floor** |
| EPDM hose / rubber pads / feet | rough ≥0.85, metalness ≤0.06 | **no rubber anywhere.** Nearest is `k.cordage` at 0.9/0.02 (405) | A has no rubber, gasket, fender or leather-sail-corner class; the airship analogues (rope fenders, gunport gaskets, corner leathers, mast wedges) are unaddressed |
| Canvas / cloth | (no cloth class in B) | rough 0.88 (prose) / 0.92 (code), translucency 0.2–0.35 by cloth darkness, sheen 0.28, weave normal 0.85 (402) | **A is ahead**; B has nothing on fabric |
| Timber | (none) | "metalness ≈ 0, no clearcoat" (401); code roughness 1 + roughnessMap, env 0.55 | adequate; the only loose item is that no roughness floor is stated in prose |

**Additional A calibrations worth keeping** (B has no equivalent): glow ceiling under bloom threshold 0.95, deep amber `0xc8721e` at 1.2–1.4 (408); cloth mid-tone ≤ `0xdccaa2` to stop enamel blowing out to flat white (261–262); eye `glow ≤ 0.6` twice (252, 844); dark canvas needs an explicit light thread (343–345). These are the kind of numbers B would demand, and A already has them — but only on emissives and creature surfaces, never on structure.

---

## 7. Pose & presentation

| B | A (498–535) | Gap |
| --- | --- | --- |
| Pose set `stowed / idle / patrol / work / overdrive` used for both rig QA and presentation (Law 2.3, 4.2) | three wind regimes: 0 m/s (wind-off capture), 14 m/s default, 16 m/s checklist, 35 m/s stress (565, 580, 721–726) | **no named state set**, so a presentation state cannot be referenced, captured, diffed or gated. A's wind states are ad hoc numbers scattered across three sections |
| Roster portraits `1:1`, world cards `16:9`, both matching exact in-engine silhouettes, zero baked UI chrome (Law 1.4) | hero at 1440² (square-ish 3/4 close-up, 514), gallery card "resized to 900 px" (521, 525) with **no ratio**; gallery page screenshot at 1440 wide × ~2050 tall (530–535) | **no aspect contract** (neither 1:1 nor 16:9), no chrome prohibition, and no render-vs-render silhouette parity: `silhouettes.mjs` compares render→reference only (683), never card→in-engine |
| Fixed `288 px` control dock, `42 px` collapsed header, "zero collision", roster never shrinks, never morphs sideways (Law 6.1–6.3) | one UI pitfall: "At 1440 px the roster and the hint panel collided. The roster is left-anchored below 1500 px wide" (762–763) | A has a **point fix, not an invariant**. No rule that panels keep size across wind states or that the HUD is identical in hero and live views |
| Keep the active scene light list invariant; modulate `intensity` to 0 instead of toggling `.visible` mid-run (Law 3.4) | closest is "400 ms hitch on the first view … call `renderer.compile()`" (932–933) — same root cause, different mechanism | A never states the light-list invariant; a ship that toggles lantern lights on state change can still stall PBR recompiles |
| Hero framing | `hero: { k, shift, az, el }`, default `k` 1.32, 1.5–1.75 for full ship, `az` 45/`el` 14 for a long ship to fill ~80% (504–513); `__hero()` lifts 6° from `view` and frames at 1.32× the largest dimension (513–517) | **A is ahead.** B has no framing math at all |
| Gallery parity | reference on the left, render on the right, archetype, note, link (519–524); `window.__ready` only after every `<img>` decodes, never `loading=lazy` (524–526) | **A is ahead** on the hand-off page; B's equivalent is a portrait/card art requirement with no page |

---

## 8. Secondary motion / kinematics

| B (Law 4) | A's analogue | Verdict |
| --- | --- | --- |
| Zero-slip contact contract: PLANTED/STEPPING, `maxFootErr <= 0.001`, `footSlip == 0.0000`, never ice-skate (4.1) | no ground contact. Nearest: membrane anchor stiffness table (311–316) and "Do not intersect" (393) | **n/a as stated**; transferable core is the *state machine + anchor tolerance*, which A could apply to a sail's tack/clew against its spar (A currently asserts nothing per frame) |
| Analytical IK per leg count (biped/quadruped/hexapod), Froude-scaled cadence, +60–80 ms footfall tremor (4.2) | no articulated limbs; `rotate` about a pivot for jaw posing (224, 800) | **n/a.** Airships have no gait; the honest analogue is gust-load coupling, not IK |
| **Soft-catenary hoses updated between moving sockets, zero per-frame GC** (4.3) | `k.rope(a, b)` takes `{ m, i, j }` membrane particles, "straight when its anchors pull it to its rest length and sags into a catenary when they move closer" (386–390), updated in sync (482); braided 3 strands, pitch ~1 turn/0.55 m; rope tension in telemetry (`ship.js:125`) | **present and equivalent, arguably richer** (the 0.55 m pitch is a readability number B lacks) |
| Zero-allocation discipline | "Allocations in hot loops … reuse vectors. A single `new Vector3` per particle costs visible frame time" (937–939) + `Math.hypot` ban (934–936) | **present.** Slightly better than B because it names the two specific traps |
| Gravity-isolated 2-axis pendulums (crane hooks, tow chains) decoupled from vibration (4.3) | lantern "hangs from whatever is overhead" (613) but is static — no pendulum sim. No hanging anchor, no davit, no swinging hook | **missing.** A's own content (lanterns on ropes, 612–613; cargo slung on a hook) is exactly where an un-simulated hang reads dead |
| Spring-damped chassis inertia, sub-stepped XPBD `3 × 5`, awaited texture init so Frame 0 never flashes white (4.3) | Verlet cloth 4 substeps × 4 iterations (480–481); always-forward hull buoyancy/trim springs calibrated from sail area and CoE height, 7–15° heel at 15 m/s (470–474, 930–931) | **present in spirit, numerically stated** (`4 × 4` vs `3 × 5` is a design choice, not a gap). Missing only: no statement that texture init must be awaited before frame 0 — A instead fixes the flash indirectly via `warm=N` (583, 941) and `renderer.compile` (933) |
| Tank fluid-slosh inertia | none (no ballast, no hold) | **missing but cheap:** a single-dof slosh term on the hull's roll spring would fix the "instant settle" A never mentions |
| Proximity-weighted seismic camera tremor `1/(1+(d/R)^1.6)`, clamped above ground, + landing sparks (4.3) | camera is a fixed orbit (451) with no jolt of any kind; no impact event exists | **missing.** Airship analogue: gust slam / luff snap driving a small pitch impulse and a 1-frame camera judder scaled by distance. A already computes every quantity this needs (`billow`, `heel`, `ropeTension`) |
| Distance attenuation formula | — | worth importing verbatim; the `1/(1+(d/R)^1.6)` curve is a free, engine-agnostic rule |

---

## 9. Pitfalls: does B have a "do not" list A lacks?

A's register is bigger (40+ entries, 746–944) and better organised by where the bug bites. The comparison therefore has to be per-clause.

| B's prohibition | Source | A's coverage |
| --- | --- | --- |
| Plastic glare / glossy plastic toy | Law 3 preamble | **covered twice**: "Plastic membranes" (913–915) with `stains 0.6, mottle 0.34, fade 0.4, streaks 0.9`; "Plush envelopes" (879–886) with a lacquer *ceiling* (clearcoat 0.22, ccR 0.12) |
| `0` raw HTML-string DOM sinks; `createElement` + `textContent` | Law 7 | **covered as a hard rule** (49) and enforced by `check.mjs` (562) — stronger than B, which states it without a verifier |
| `0` external CDN links, importmap-vendored Three, inline favicon to avoid `/favicon.ico` 404s | Law 7 | **covered** (42–44), enforced by two scripts. A lacks only the favicon detail (cosmetic) |
| Avoid Draco if decode hitches hurt first-frame responsiveness; ≤32 MiB | Law 2.4 | **A's own stronger variant**: "Live meshing at startup … 1–3 s per part. Bake it … a missing bake must only be a fallback" (806–808). A has no Draco problem because it bakes locally |
| **Never toggle `.visible` / add-remove lights mid-run** | Law 3.4 | **gap.** A has the sibling (shader compile hitch, 932–933) and a light *budget* (≤4 point lights, 408) but no invariance rule |
| No hard opaque Tyndall triangles; edge-feathered volumetric cones | Law 3.4 | **gap.** A has no volumetric light concept at all (its bloom is emissive-only, 449–450). Airship analogue: dust shafts between masts under the sand sun |
| Rain must not be a glowing global bar; use cone-proximity specular | Law 3.4 | **A's own equivalent exists and is better scoped for its domain**: "The 'rain' look. If the flow streaks are too dense or too long, they read as rain. Keep about 1,500 particles, 9-point trails sampled every 3 ticks, alpha ≤ 0.6" (760–762) |
| No invisible walls; terminate playable space physically | Law 5.1 | **n/a-ish.** A's shell has orbit controls and no corridor. Notably A's dune horizon is never discussed as a physical boundary |
| No arcade HUD clutter / floating overlays | Law 5.1 | **gap, partial.** A has one HUD-collision fix (762–763) but no positivity rule about what the HUD may be |
| No shape-shifting UI across modes | Law 6 | **gap.** No mode system, no invariant |
| `Q <= 0.70`, no shrill oscillators, no raw synth | Law 5.2 | **n/a.** A ships zero audio |
| No flat primitives / no noisy fBm / anti-tiled PBR | Law 3.4 | **covered well for geometry** ("Primitive tells", 767–768; "Flat extruded fins", 781; "Hull that reads as one extrusion", 769–775). A has no terrain/environment PBR regime because it has one procedural dune |
| "Frame 0 never flashes white" (awaited texture init) | Law 4.3 | **gap, minor.** A's `warm=N` hides it in captures; live first load is unaddressed |

**Pitfalls A has that B lacks** (why A's register is still the better artifact): corduroy decks from shared plank UVs (786–788); GTAO's single-sided `MeshNormalMaterial` prepass ghosting sails (905–909); `transmission > 0` allocating a per-material render target and failing the leak gate (919–922); `Math.hypot` in the cloth inner loop (934–936); identical hemispheres reading as texture not bolts (294–295); "a gate that cannot pass" (942–944).

---

## 10. B content that does not transfer to a wind-driven cloth-airship pipeline

| B item | Why it doesn't transfer | Cheap analogue |
| --- | --- | --- |
| Offline `.ogg` foley banks, surface-specific footfalls, shared `AudioBus`, `Q <= 0.70` (Law 5.2) | A has no audio at all and no asset pipeline: everything is generated at load in `engine/textures.js` (43), and the deliverable is a static folder whose `check.mjs` fails on off-host requests. Adding `.ogg` files breaks the "0 external assets" invariant that is A's cleanest property | **Keep the mute law only** (mute must zero master gain and suspend the context — free, and it prevents the "sound continues when muted" class of bug). If any sound is wanted, one seeded WebAudio noise+bandpass node driven by `telemetry.billow`/`ropeTension`, no files |
| 2048² non-overlapping UV1 Cycles cavity/curvature/seam-grime bakes (Law 3.1) | No Blender, no offline DCC, no UV unwrapper. A's hulls and cloth are generated procedurally at runtime; a smart-UV unwrap is not available | **Same 3-channel contract, procedural bake:** one 1024² OffscreenCanvas per asset, R = cavity (already computed per-vertex in `sculpt.js` and per-seam in `hull()`), G = curvature (screen-space from the existing GTAO normal buffer, or from `normalAt(t,s)` for hulls), B = seam grime (from `seams`/`strakes` layout). Keeps UV0 for stencils. Cost is one atlas, no DCC |
| 40-pose mesh-pair **BVH** intersection sweep (Law 2.3) | A's page is procedural browser geometry with no BVH, and A measured that brute-force `Raycaster` over sculpts costs 9 s on the dragon and blew the leak cycle from 40 s to 3 min (637–638) | **Reuse the graph A already has.** `engine/attach.js` builds a triangle grid and reports disconnected groups at 2 cm in 10–270 ms/ship (598–638). Sweep it over 40 wind poses (10 speeds × 4 directions) and assert **0 new non-adjacent contacts vs rest** → 0.4–11 s/ship in `capture.mjs`, never per frame. Emit `clip_check.json` |
| Nano Banana 3 concept studies + pixel-aligned relighting passes (Law 1.1, 1.3) | A's reference is fixed external concept art and there is no image-gen step in the pipeline | **Studies:** derive the 2–3 views from the one plate via the `view` triad A already defines (`az ≈ 90` bow-left / `≈ -90` bow-right, 792–795) and require a written read per view. **Relighting:** `silhouettes.mjs` already produces a pixel-locked delta image (red = render only, blue = reference only, 683). Render key-only / rim-only / backlight-only passes and diff them round-over-round; a lookdev drift then shows as a number, no generator required |
| Slew ring / U-yoke / trunnion / clevis, per-frame `aimCylinder`, `min_piston_overlap >= 0.08 m` (Law 2.2) | A has no hydraulic actuators — its "cylinders" are ropes between moving cloth particles | **Name the airship joints and give each an engagement number:** gooseneck (jaw opening ≥ 1.25 × spar Ø), masthead cap/crane, boom jaw, deadeye + lanyard, pintle/gudgeon (pin engagement ≥ 1.5 × pin Ø), bowsprit gammoning. The per-frame re-aim already happens (386–390, 482) — it just needs the clearance assertion |
| `renderer.info.memory` 6-cycle zero-leak (Law 7.3) | **transfers fully** | already implemented (A 564) — do not port, just cite it as parity |
| XPBD `3 substeps × 5 iterations`, sub-stepped soft bodies (Law 4.3) | A chose Verlet at 4 × 4 (480–481); swapping integrators means rewriting `membrane.js` and re-tuning every ship's `interiorK`, `slack`, `camber` | Import only the **substep budget statement** (A already has the stronger version: physics ≤3 ms/step, `fps.mjs`, 652–657) |
| Zero-slip foot contract, IK by leg count, Froude cadence (Law 4.1–4.2) | No ground, no gait, no legs | The transferable core is the **state machine with a positional tolerance**; A's analogue is `PLANTED` for a sail tack against its spar. Worth ~10 lines, low priority |
| Fixed `288 px` dock / `42 px` collapsed header / `STUDIO | BIOME` card geometry (Law 6.1–6.2) | Literal pixel values encode B's specific app. A's shell is a different HUD with its own roster and telemetry | Import the **invariant**, not the pixels: "no panel resizes, reflows or changes z-order between wind states; the hero capture and the live view use identical HUD geometry with `hud` the only toggle" |
| FLIR/TV/Atmosphere/Clay post-mode matrix (Law 6.4, 7.1) | A has exactly one lookdev rig by design ("judge only under it", 64; "Never judge a model under flat lighting", 431) and `?fx=0`/`?tone=agx` are debug flags | Keep one rig. Satisfy the *intent* (B's multi-mode sheets catch clipping and framing bugs) with A's existing `--jobs` batching (`capture.mjs --jobs`, 711–716) across 4 wind states × 3 azimuths = 12 frames per ship |

---

## Top 8 upgrades we should actually make

Ranked by (correctness hole closed) ÷ (cost to implement). Each is a rule A can absorb without new tooling, a DCC, or an asset pipeline.

### 1. Pose-swept clip gate — the only critical hole
**Where:** new gate row in the table at A 557–567, plus a subsection immediately after "Detached-part gate" (A ~638), mirroring its structure.
**Rule text:**
> **Clipping gate (`--clip`).** `--attach` proves a part is joined; it does not prove a part stays out of another part. Sweep at least **40 poses**: wind speed ∈ {0, 6, 12, 18, 24, 30, 35} m/s × direction from {0°, 90°, 180°, 270°} plus the 180°-reversal stress frame. Run the `attach.js` triangle grid once per pose with `tol: 0.02` and diff the contact graph against the rest pose. **Require 0 new non-adjacent contacts.** Adjacency is the rest-pose contact graph within `k.hop = 2`; anything else that newly touches is a clip. Emit `renders/clip-check.json` with `{ poses: 40, newContacts: [], maxPenetrationM }`. Report the worst offender as `clip <partA> x <partB> at pose <n> gap≈<m>`.
> The gate must report `newContacts = 0`. Where a part legitimately touches only in extremis (a pennant lying on an envelope), mark it `mesh.userData.contactFree = true` and justify it in the ship file, exactly as `userData.free` works for the attach gate.
> **Do not** delegate this to the human sweep in step 5 ("Sweep the wind from 0 to 35 m/s … to check for clipping", 393–395); that instruction stays as a design hint, not a gate.

**Why first:** A explicitly disclaims attitude checking at 580–581 and ships no interpenetration test at all. A sail through a spar is the single most likely green-CI defect in a cloth pipeline. Cost: ~60 lines reusing `attach.js`; 0.4–11 s/ship (A's own measured graph cost, 638).

### 2. Telemetry assertions — turn the by-eye checklist into machine gates
**Where:** the row block at A 583–593 (the "fails on any of the following" list) and a new `assertions` key in `capture.mjs`'s report.
**Rule text:**
> **`capture.mjs` fails on any of the following, not just prints them** (thresholds are met at the 16 m/s reference wind unless stated):
> `jsErrors 0`, `networkErrors 0`, `clothNaN 0`, `detached 0`, `newContacts 0`,
> `heelDeg ∈ [3, 22]` at 15 m/s, `|heelDeg| < 0.5` at 0 m/s,
> `billowM ∈ [0.15, 1.6]` at 16 m/s and monotonic in speed over {0, 5, 10, 16, 25, 35},
> `ropeTension` monotone over the same ladder, `shadeMax ≤ 0.75` (the shading cap, 478),
> `frames` finite and `tickMs ≤ 3.0` per physics step.
> Emit these as `qa-report.json.assertions`; a ship cannot be marked complete with any assertion false. The by-eye checklist (704–731) keeps the qualitative items (does it read) and loses the numeric ones.

**Why second:** every number already exists in `ship.js`/`membrane.js` telemetry and is already written to `qa-report.json`; nothing computes anything new. This is the highest ratio of contract gained to code written.

### 3. Per-surface-class material floors and ceilings
**Where:** rewrite the table at A 397–409; add a "calibration floors" paragraph after 410; adjust `kit.js` defaults.
**Rule text (adapted from B Law 3.2 to A's classes):**
> | Class | rough | metalness | env | notes |
> | Painted hull plating / trim enamel | **≥ 0.62** | **≤ 0.20** | **≤ 0.45** | zero clearcoat; the most common airship surface |
> | Tarred or soaked timber, spars | **≥ 0.72** | ≤ 0.06 | ≤ 0.55 | wet timber reads darker, not glossier |
> | Iron and armour plate (structural) | **≥ 0.50** | 0.45–0.75 | **≤ 0.55** | currently `kit.js` uses env 0.9 — 1.6× the ceiling |
> | Brass / bronze bearings | 0.38–0.48 | 0.80–0.92 | ≤ 1.05 | unchanged, already calibrated |
> | Polished / wiped brass or chrome rods | **0.14–0.24** | **≥ 0.92** | ~1.05 | new class; keep cleaner than surrounding grime |
> | Stencils, insignia, painted decals | **≥ 0.72** | **≤ 0.08** | — | currently `k.matte` allows 0.55 |
> | Rope, cordage, leather, gaskets | **≥ 0.85** | **≤ 0.06** | — | new class (cordage is 0.9/0.02 today) |
> | Sail canvas | 0.88–0.92 | 0 | ≤ 0.60 | unchanged |
> | Glass, glazed ports | — | 0 | **≤ 1.6** | porthole pane at 2.6 is the direct cause of the toy-glint pitfall (923–925); drop it |
> **No material may exceed `envMapIntensity 1.6` without a written justification in the ship file.** Enamel and painted plate carry **zero clearcoat**; a clearcoat on a painted surface is the plastic tell.

### 4. A second colour channel for cavity, curvature and seam grime
**Where:** new subsection in step 6, immediately after the four-layer list at A 419; plus one line in step 4's bake note (237–241).
**Rule text:**
> **Cavity, curvature and seam grime ride a second channel, not the albedo.** Bake one 1024² map per asset with **R = cavity AO, G = curvature (concave-dark / convex-wear), B = settled seam grime**, sampled in the fragment shader with the *object-space* position so it never swims. Keep UV0 strictly for stencils, insignia and micro-grain. Cavity comes free from the SDF (`mesh({ ao })`, 232); hulls take it from `seams`, `strakes` and the contact-shadow pass; both must reach the map, not just the vertex colour. **Grime must raise roughness as well as darken albedo** — caked mud with full specular is the "flat AO" failure at 898–900. Curvature wear belongs on the G channel: convex edges brighten, concave creases darken, and the wear map never shares a channel with the stencil art.

### 5. Multi-view proportion lock in step 1
**Where:** step 1, A 74–103 — extend the four bullets and add a proportions table.
**Rule text:**
> **Lock the proportions before geometry, from more than one view.** Write into the ship header: (1) a silhouette read for **three views** — the reference view plus the two `view` triad partners (`az + 90`, `az - 90`; bow-left is `az ≈ 90`, bow-right `≈ -90`) — recording what each view proves (beam, mast rake, sail overlap, how far the prow reads past the stern); (2) a **proportion table** in hull lengths: `L`, `B/L`, `D/L` (keel to gunwale), sail-area ÷ hull frontal area, superstructure height `÷ L`, tallest mast `÷ L`, mast rake ° ; (3) the **asymmetry inventory** — which features sit off-centre or on one side only (stern castle offset, one leeward outrigger, an unbalanced sail plan) and why the silhouette needs them. Then check the built model against the same table after `silhouettes.mjs` and correct *the number that moved*, not the camera.
> **Prefer functional asymmetry to mirror symmetry.** `k.both()` (208) is for rigging and fittings, not for whole superstructures: a hull mirrored end to end loses the read that makes a sky-galleon legible.

### 6. Presentation state set and aspect contract
**Where:** step 9, A 498–535.
**Rule text:**
> **Name the states and fix the ratios.** A ship is presented in four named states — `stowed` (wind 0), `idle` (4 m/s), `patrol` (14 m/s), `overdrive` (30 m/s + gust front) — and each gets its own hero render into `renders/<id>/<state>.png`. Two derived deliverables: a **1:1 roster portrait** and a **16:9 card**, both cropped from the same in-engine render at the same `view`, with **zero baked UI chrome, text, labels or watermark in the image** (`hud=0` is mandatory for all four, not a convention). Card silhouettes must match the in-engine silhouette at that state: run `silhouettes.mjs` render-vs-render (card crop vs live capture) and require IoU ≥ 0.97 — that check catches a stale card, which is otherwise invisible.
> HUD geometry is invariant across states: no panel resizes or reflows when the wind state changes.

### 7. Contact sheets, and a "never sign off from one frame" law
**Where:** new subsection in Gates after the table (A 557–567), before "Runtime gate"; referenced from step 10.
**Rule text:**
> **Never declare a ship complete from a static read of the code or a single hero frame.** Capture a **contact sheet** per ship before sign-off: 4 wind states × 3 azimuths (`view.az − 45`, `view.az`, `view.az + 45`) at 900² plus the reference plate, assembled into one PNG and inspected. Look for: floor/hull clip, bad framing, blown-out backlight, plastic sheen, tiled UVs, identical bolts, HUD overlap. Use `capture.mjs --jobs` (711–716) — one job array, one `--out`, then read the sheet.
> Evidence that this is not optional: round 8 shipped blocky shredded leeches and nobody saw it until round 10 (350–354), because the gate only ever looked at one framing.

### 8. Canonical rig joints, engagement numbers, and a budget line
**Where:** step 5, A 304–395 (a new bullet after "Every membrane hangs from something solid"), and one budget paragraph in step 3 or the gates section.
**Rule text:**
> **Rig fittings are named joints with an engagement number**, not two primitives that happen to overlap. Each of these must be built as a pair with the stated clearance, and the clearance is what the clip gate checks: gooseneck (jaw opening **≥ 1.25 × spar Ø**, pin through both cheeks), mast partner/collar (collar ID **≤ 1.06 × spar Ø**), masthead cap or crane, boom jaw, deadeye + lanyard, pintle/gudgeon (**pin engagement ≥ 1.5 × pin Ø**), bowsprit gammoning. A spar that passes through a deck with no partner reads as a stick pushed through cardboard.
> **Detail ladder:** every ship must state what reads at three distances — card (900 px), hero (1440²), close-up (1200×900 at `dist ≈ 14`). Sculpts are budgeted by cell size (242–246); rigging, trim and deck clutter must be budgeted the same way, with the close-up pass applied to *at least one rig fitting*, not only to a head.
> **Per-ship budget, checked in `qa-report.json`:** triangles, draw calls, texture bytes and bake bytes per ship, each with a ceiling recorded on the ship definition. Today only physics (≤3 ms) and frame rate (≥60 fps) have ceilings; geometry and texture cost have none.

---

### Items deliberately *not* in the top 8
- **Pendulum hang and gust camera judder** (axis 8): worth ~30 lines and would fix lanterns reading dead, but it is polish, and A has no hanging/secondary object class to attach it to yet.
- **Light-list invariance** (axis 9): real, but one sentence — fold into #6's HUD invariant paragraph when editing.
- **Dual-scale rotated non-harmonic terrain UV** (B Law 3.4): A has one procedural dune; no terrain to tile.
- **Draco / 32 MiB caps** (B Law 2.4): A already avoids the problem more strongly by baking locally (806–808).
