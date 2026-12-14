# Reference breakdowns: the seven ships in `references/`

Each entry gives the silhouette read written before modelling, how that read maps onto builders,
and what closed the gap during the quality rounds. The ship file is `airships/ships/<id>.js`. Use
these as worked examples when you model a new ship.

| id | Reference file | Archetype |
| --- | --- | --- |
| `dauntless` | `Dauntless concepts, Daryl Mandryk.jpeg` | Batten-fin clipper |
| `trident` | `View topic - Trident's Wake (OOC, Magipunk, Open).jpeg` | Magipunk lugger |
| `manta` | `Airship design I, ZiYuan Wang (1).jpeg` | Avian wind-barge |
| `ashdhow` | `_ - 2026-12-14T042617.058.jpeg` | Ragged junk-schooner |
| `dragon` | `_ - 2026-12-14T093958.068.jpeg` | Dragon-prow corsair |
| `shark` | `_ - 2026-12-14T094219.005.jpeg` | Shark-jaw junk brig |
| `raider` | `_ - 2026-12-14T094226.520.jpeg` | Split-hull truss raider |

---

## Dauntless: batten-fin clipper (after Daryl Mandryk)

**Read.**
- Hull: a bulbous 19 m timber body with a blue glass greenhouse at the bow, two deckhouses and stacks.
- Fins: a dorsal fin about 1.1× the hull length and a smaller ventral fin. Both are bat-wing fans of
  6–7 battens radiating from one hub.
- Wings: long swept side wings with scalloped trailing edges.
- Detail: teal porthole pods on both flanks, a lower-forward tusk with a small canard fan, and
  blue/white pennants at every tip.
- Camera: bow left and toward the viewer, seen from slightly above.

**Build.**
- `fanFin` for the dorsal, ventral and canard. Mask them with `tatter({ scallop, battens })` and use
  brass `sparMat` so the battens bend with the cloth.
- `wing` for each side, with `curve` for the bowed leading edge, `flex: 0.3`, and 5 ribs.
- `hull` with brass rail, keel, wales and rivets.
- The pods are `loft` nacelles with portholes placed by `pod.at()`.
- The canopy is a glass sphere with brass rib tubes.

**Quality fixes.**
- Wing chord widened to about 0.4 of the span and ribs cut from 8 to 5, so the wings stopped
  reading as ladders.
- Flat panel pods replaced with lofted nacelles.
- Camera `el` raised to 22° so the wing planform shows.

**Round 2.**
- The box deckhouses became two `cabin`s with curved rooflines, framed lit `pane`s and brass
  cornices.
- The cylinder stacks became flared `lathe` stacks.
- The fin hubs became lathe collars.
- Added four brass `bandOn` hull straps, a canopy collar and nose finial, seven canopy ribs and a
  stern `lantern`.

## Trident's Wake: magipunk lugger

**Read.**
- Hull: low, 27 m, tarred, with a three-tined iron prow and a crest of swept-back spikes.
- Sails: a big off-white lug with a red ring sigil, a dark aft sail, and a light foremast with a
  lantern string to the bow.
- Ventral: two masts flying dark and white triangles.
- Camera: bow left.

**Build.**
- `quadSail` for every sail. The main lug has `head: 1` (it hangs from a yard) and a sigil
  `stencil`.
- Ventral sails pin both `luff` and `foot` to the hull and the mast.
- `k.lanterns` for the string; spikes are cones along both gunwales.

**Quality fixes.** The ochre wale and iron rail come from `hull()` options, and the spikes were
made larger and denser so the crest reads at a distance.

**Round 2.**
- Added a painted teal waterline band with ochre edging (a second hull loft).
- Added a curved-roof stern castle `cabin` with lit `pane`s, a gallery rail and a rudder blade.
- The prow became a barbed trident on a lathe collar.
- The cone spikes became swept crest blades, plus long dark fore-fins under the bow.
- Added deck cargo (barrels, crates, coiled line), hooped masts with caps, ratlines, and real
  `lantern`s on the string.
- The main lug now hangs 0.5 m to starboard of the mast, because the mast was poking through its
  belly.

## Kestrel Manta: avian wind-barge (after ZiYuan Wang)

**Read.**
- Hull: a fat round fuselage with a dark timber belly and an indigo tapestry dome.
- Head: a carved bird head with a hooked ivory beak, a yellow-green feather crest and ivory tusks.
- Wings: one enormous swept port wing (over 30 m) with a curved dark leading spar, and a smaller
  dark starboard wing angled up.
- Sails and fins: a tall crescent sail over the bow on a curved mast, and a dark ventral fin with
  pale battens.
- Camera: bow right, seen from above.

**Build.**
- Two `hull` calls: the belly, and a `closeTop` dome with a tapestry `cloth` material.
- Head and beak are `loft`s. The hook comes from lowering `top`/`bot` toward the tip and reversing
  `z` on the last station.
- Feathers are thin `panel`s.
- `wing` for both wings and `customSail` for the crescent (curved luff function, straight leech).

**Quality fixes.**
- The sphere head and tube beak (a primitive tell) were replaced with lofts.
- The tapestry was reduced to sparse ochre bands on deep indigo.
- Camera `el` raised to 30°.

## Ash Dhow: ragged junk-schooner (untitled silhouette)

**Read.**
- Hull: 35 m, very long, low and black, with a tall hooked prow and spars overhanging the stern.
- Sails: four masts raked aft, carrying tall crescent junk sails with torn, spiky leeches and
  battens that stick out past the cloth.
- Palette: monochrome.
- Camera: pure profile with the bow left.

**Build.** `quadSail` with `battens: 6`, a footSpar, and
`tatter({ crescent: 0.38, leech, scallop })`. The peak sits close to the head and the clew far aft,
so the sail is a tall crescent rather than a rectangle.

**Quality fixes.** The first pass had wide rectangular sails. Triangulating them (peak near the
head) and scooping the leech matched the reference at once.

## Wyrm Corsair: dragon-prow corsair (untitled render)

**Read.**
- Hull: tar-black over a blood-red belly, with bone ribs on deck.
- Prow: a horned iron dragon skull with ember eyes and a dropped lower jaw of bone fangs, plus a
  needle bowsprit.
- Sails: two steeply raked masts with huge black sails full of holes, and two ventral fin-masts.
- Camera: front-left, from above.

**Build.**
- The skull and jaw are `loft`s; the jaw uses `rot: [0.17, 0, 0]` about its hinge pivot.
- Teeth are placed with `head.at()` and `jaw.at()`, brow spines are a row of `panel`s, and the
  horns are tubes.
- Sails use `tatter({ holes })`. Coverage-based masking keeps the holes round.

**Quality fixes.**
- Sail tacks were dropped to just above the deck and the clews spread far aft.
- Masts were raked harder.
- The jaw pivot was fixed: it had first been rotated about the world origin and dropped 3 m.

**Round 2.**
- All four sails are braced about their luffs (`brace -0.35…-0.5`), so they show their face the
  way the render does.
- The stern box became a raked `cabin` with ember-lit panes.

## Saw-Jaw Brig: shark-jaw junk brig (after Jotade, 2022)

**Read.**
- Hull: a stubby tan plank hull with teal and gold wales and an iron underbody.
- Prow: a riveted shark head with a teal eye in a gold ring, a twin-barrel cannon in its open maw,
  and a red dorsal blade.
- Sails: three red battened junk sails with a white crest, a crow's nest and a red flag.
- Oars: four teal planing oars per side.
- Stern: a red crescent tail fin around a propeller housing.
- Camera: bow right, in profile.

**Build.**
- Skull and jaw `loft`s, hinge discs, gill strakes made with `strakeOn`, and teeth along the loft
  edges.
- Junk sails are `quadSail` with `battens: 6, battenK: 0.55` and `headSpar`.
- Ratlines come from `k.ratlines`; the tail fins use `fanFin` with a high `interiorK`, so they are
  stiff but still respond.

**Quality fixes.** Sphere stacks became lofted skull and jaw, the eye became a porthole placed on
the loft normal, and the belly gained a rivet row and keel.

**Round 2.**
- The stern box became a curved `cabin` with a gold gallery rail and five lit panes.
- The cannon breech box became a lathe.
- Backlit, the red junk sails now glow, with their battens and crest as shadows (translucency).

## Crimson Split-Raider: split-hull truss raider (untitled sketch)

**Read.**
- Hulls: a tall boxy fore-hull and a long low aft-hull, both rust-red plate with big amber
  portholes, joined by an exposed timber lattice truss.
- Sails: one colossal crimson triangle with a white skull and ochre patches, running from the
  masthead to the aft tail, and a narrow fore sail.
- Detail: lantern booms over the bow, spiky fins, and a long red streamer.
- Camera: bow left.

**Build.**
- Two `hull` calls with riveted plate, plus a truss of `spar` diagonals.
- The great sail is a `quadSail` with the head and peak almost coincident (a triangle) and the
  clew at the tail. The skull and patches are canvas stencils.
- The fins are extruded `panel`s.

**Round 2.** Both deckhouse boxes became beveled `cabin`s with lit panes.

---

## Round 3: sculpted parts, planked hulls, sculpted detail

Side-by-side critique against the references in round 3 produced one conclusion: the parts that read
as "procedural model" were exactly the ones built from a loft or an extruded panel, and the hulls were
the biggest single tell. What changed, per ship:

**Shark (Saw-Jaw Brig).**
- Skull and lower jaw are SDF sculpts (`def.sculpts.skull`, `sculpts.jaw`): a cranium and snout
  blended with smooth unions, a ridge brow, cheek plates, a spiked crest, swept horns with a red
  painted tip, forged-looking plating (`plating`) plus `hammered` pitting, dark socket cuts and a
  mouth cavity. Teeth are `k.teeth` on points found by `S.probe`'s rim search on each jaw.
- Bolts are `probe`d out of the plating grid and instanced with `k.studs`.
- Hull: 8 lapped strakes, sheer rising 0.6 m aft and 0.3 m forward, tumblehome 0.1.
- Oars: `k.fin` scimitar blades with rowlock collars instead of flat slabs.

**Wyrm Corsair.**
- Skull and jaw are sculpts: narrow snout, brow spikes, eight crest spikes, cheek spikes, a swept
  horn pair that continues into the deck, ember sockets; the jaw is `rotate`d about its hinge, and a
  beard of bone tusks hangs off its underside (probed points).
- Hull: 7 strakes, heavy sheer aft (1.2 m), tumblehome 0.12; a belt of riveted `platesOn` armour,
  an iron wale carrying swept barbs, red trim strakes, deck cargo and carved spiked ribs.
- Sails: `shred` leeches (7–8 wedge tongues) plus holes, and the black cloth was lightened and given
  inverted stitching so it stops reading as a flat cutout.

**Trident's Wake.**
- Prow is a sculpt: three tapering tines with swept barbs, ribbed ochre collar and ochre volute
  scrolls each side. Crest blades and the long under-fins are `k.fin` airfoils.
- Hull and waterline band: 6 and 3 lapped strakes with offset sheer, painted teal band kept.

**Kestrel Manta.**
- Head is a sculpt: wooden skull with scalloped feather plating (`plating({ round: true })`), a red
  mask band drawn with `paint`, laterally pinched ivory beak (a pinch operator scales x inside the
  SDF), open lower mandible, cut eye sockets with the glow sitting proud of the socket.
- Crest is 11 solid tapered feather `fin`s instead of extruded triangles; hull has 7 strakes.

**Ash Dhow.**
- Prow is a sculpt: a swan neck curling into a volute, with a spine ridge and carved face notches.
- Hull: 6 strakes with strong sheer at both ends (0.6 / 1.4 m), tumblehome 0.08.

**Dauntless and Crimson Raider.** Lapped strakes with sheer and tumblehome (7 and 5); the raider's
spike fins are now solid tapered airfoils.

**Render polish.** A contact-shadow pass over the GTAO depth buffer makes plank laps and rivets read
at close range, and a DOF toggle gives the shots a camera feel. Both are cheap: three ships' worth of
frames at 120 fps with them on.

**Frame spikes.** The round-2 spikes (raider 119 ms, manta 67 ms) did not reproduce with a longer
measurement window and per-frame attribution (`__perf`): frames over 25 ms had small sim and render
times, so they came from load-time shader compilation and GC, not from the cloth or the post stack.
`fps.mjs` now prints `[gap, sim, render]` for the three worst frames so this is attributable next time.

---

## Round 4: texture fidelity, deck clutter, and the two weakest ships

**Texture sets.** Wood and metal albedo went from 512² procedural fills to 1024² painted sets with
grain that follows the plank, flat-sawn arcs, knots with concentric rings and a darker halo, treenail
nails flanking staggered butt joints, tar seams with a bleached lip on the sunlit side, and a
per-plank sun-bleach gradient. Metal gets per-plate tone, rust blooming from plate edges and rivets,
directional scratches with a dark twin, worn bright seam lips and shaded rivet heads. Skins are still
procedural canvases, but they now carry the variation that the reference photography has.

**Panel seams on smooth bodies.** `hull({ seams, seamDepth })` pushes a groove inward every *n* metres
and darkens the vertices there, so the manta's blue dome and the cloaks read as platework. The deck UV
problem (planks tiling into corduroy) was a separate fix: deck UVs are now four times coarser.

**Deck clutter.** `k.crate` (bevelled body, corner straps, lid lip), `k.coil` (stacked hawser),
`k.cannon` (banded carriage, swivel, muzzle rings) placed on all seven decks by sampling the hull
surface. At reference framing this does more for the "expensive asset" read than any material.

**Kestrel Manta.** Tapestry is now modelled: rope ribs and alternating ochre/bone bands around the
dome, plus a hanging woven fringe of 32 short pennants and two tassels at the quarter seam, on top of
the painted pattern.

**Trident's Wake.** Lighter iron base colour, wider-chord under-fins, an extra worn trim strake along
the waterline, and a scene-wide cool fill light so the shadow side stops going to a flat silhouette.

**Ash Dhow.** The swan-neck prow is baked at 0.028 m cells with a six-pass Taubin smoothing (69k
vertices, 2.4 MB) and a fatter neck radius: the faceting on the curl is gone.

---

## Round 5: silhouette measurement, lighting, and breakup

**The measurement.** `scripts/silhouettes.mjs` scores each ship's silhouette against its reference: best-fit
camera search, bbox-normalised IoU, difference overlay. Reference preprocessing matters more than the
comparison: threshold against the colours on the reference's own border (this drops the Dauntless'
painted sky band and the shark's corner emblem), then keep the largest connected component. With clean
masks the scores land at 0.40–0.54. Two references are effectively unmeasurable: the Trident's is a
~300 px banner with a busy background, and the Wyrm's is a dark ship on a dark sky.

**What moved IoU and what did not.** Ash Dhow sail width was swept 0.86× → 1.75×: IoU moved 0.47 → 0.52
and no further. That is the useful finding: for illustrated references the residual is projection, not
proportion, so IoU works as a regression guard and a directional hint (the overlay shows which lobe is
missing) rather than a pass/fail target.

**Lighting and haze.** Warm key 5.2, hemisphere 0.16, cool fill 0.22, warm rim 1.15 plus a back kick 0.5,
and haze cut from 0.00065 to 0.00032. The close-ups now read like turntable shots instead of a hazy
postcard.

**Surface breakup.** `weather()` gained `salt` (bleach on up-facing surfaces, noise-varied), `rust`
(dark streaks running down from fittings) and `grit` (silt near the gunwale), on top of dust and grime.

**Laps and hardware.** Plank lap 0.07 → 0.12 m on every straked hull so the seams cast a real shadow;
lantern lathes and porthole rims roughly doubled in segments; the Wyrm's bone ribs are thinner, darker
and jointed; the Trident's under-fins are lighter, longer and carry rib bands and a leading-edge tube.

**Deck density.** Shark and Wyrm Corsair doubled: nine to twelve cargo pieces, four coils, barrels, and
two guns each. Props are now sampled from the deck top and slid inboard (at the gunwale they sat behind
the bulwark and were invisible).

---

## Round 6: close-up quality, grain variation, braided line, manta plan

**Fangs and eyes.** `k.fangs` builds curved, tapered, unevenly sized teeth (quadratic arc, root bulge,
tip taper, gum collar, per-tooth roll) from points probed on the sculpt; `k.eyeball` builds a clearcoat
sphere with an emissive iris disc and a dark pupil, ringed by the metal socket rim. Shark and Wyrm
Corsair use both; the shack's cone teeth and glow-sphere eye are gone.

**Sculpt resolution.** Cells at 0.042–0.06 m with one Taubin pass. The shark skull bake went from 893 KB
to 2.8 MB, the manta head to 4.1 MB; the "welded sausage" seams on blended unions disappeared.

**Hardware variation.** `studs()` and `rivetsOn()` jitter scale (0.7–1.3) and tilt per instance, so a
plate field no longer reads as a regular polka-dot pattern.

**Wood grain.** Each strake gets its own texture row (already), plus a random UV phase and a 35% chance
of axis swap. The repeating normal/roughness stripe down the hull is gone.

**Braided rope.** `k.rope` now draws three helices (one turn per 0.55 m) around the catenary between its
anchors; the sag maths is unchanged, so rigging tension still reads.

**Manta plan.** Wing root moved forward, tip swept from (−17, −1.5, −30) to (−19.5, −2.2, −24) so the
planform is long and shallow like the reference rather than swept back, trailing edge straightened, and
the fuselage lengthened at the stern with a flatter top wall.

**Hero captures.** `capture.mjs --hero` renders a 1440² 3/4 close-up per ship via `__hero()`, which
frames the ship's bounding box at 1.35× its largest dimension. The round-6 hero set is in
`renders/SEAO-2/round6/hero/`.

---

## Round 7: value, cloth read, mouth cavities, warm materials

**Wyrm Corsair (the weakest ship, fixed first).** The hull was near-black, so it read as one mass:
albedo went from `0x2b2622` to `0x453b30`, plate armour to `0x6a6660`/`0x4a4642`, red trim to `0x8f3a2b`.
Sails went from flat `0x353d3b` to a woven `0x565a4e` with eight seams, reef points, mottled tone,
inverted stitch ink and 7–8 battens per sail plus bolt ropes. The two big triangular working sails now
carry five rope frames each, so they read as rigged cloth rather than silhouetted holes. A second
riveted armour belt, two red trim strakes and a spiked wale add the density the reference has.

**Shark mouth.** A lofted mouth volume, a red tongue, a throat cone receding aft, a continuous gum
ridge built as a tube through the probed rim points, and a tooth row built from `k.tendril` (curved,
tapered, stained at the root, slight inward roll) instead of cone teeth sitting on the lip.

**Manta.** Whiskers are tapered curved tendrils, the crest is two-blade modelled feathers with a quill
and a notch, and a shoulder fairing loft blends the dome into the wing root instead of perching it.

**Portholes.** Glazed: dark backing, shared physical pane (clearcoat, no transmission — the transmission
path leaks a texture per material), highlight streak, brass frame.

**Global value pass.** All wood, metal, brass and matte materials take a seeded per-instance value and
saturation jitter (±15%), which breaks the "every accent fully saturated" toy look without touching the
palette.

---

## Round 8: cloth read, membrane fins, AO and micro-normal, reference framing

**Sails.** Cloth moved to `MeshPhysicalMaterial` with `sheen: 0.28` and a stronger weave normal
(0.85), so a billowing sail shades across its belly instead of reading as a flat decal; the Wyrm's
translucency dropped to 0.22 so a backlit shot keeps its folds. Tear edges now carry loose taken
threads (short strokes drawn just outside the mask), and the Wyrm's main sail has two stitched patch
repairs (darker cloth, dashed stitch outline, per `patches`).

**Shark oars.** The four rigid teal blades per side became membrane `fanFin` wings: a rowlock hub, four
ribs fanning aft, scalloped trailing edge, camber and a slightly sun-faded cloth. They now flex under
load and push the hull like the sails.

**Material realism.** Fine noise was added into the wood and metal height fields before normal
conversion (micro-breakup at close range), sail mottle was raised (AO into albedo), and crates get their
own vertex weathering at `dust 0.6` so they sit in the sand instead of floating on it.

**Presentation.** `__hero()` now starts from the ship's own reference azimuth and elevation plus six
degrees, framed on its bounding box at 1.32×, so the hero comparison is fair to the reference.

---

## Round 9: sail plans, tar-black cloth, shingled scales, physics budget, gallery

**Shark sail plan.** The masts moved forward to z 2.2 / 6.4 / 8.8, with wider chords of 15.5 / 9.5 / 6.5.
Clew and peak are computed from the mast (`m.z - m.ch*0.62`, `m.z - m.ch*0.95`), and the crow's nest,
pennant, ratlines and ropes are keyed to the same mast table, so they move with it.

**Ash Dhow balance.** The bow stations were lengthened (z 16.5, 20.5). The masts are at z 13 / 8 / −1.5 / −10
with heights 12 / 18 / 28 / 31, so the tall sails sit aft and the long swan-neck prow balances them. The prow
sculpt is placed with `{ pos: [0, 0, 2.4] }` to meet the longer stem.

**Wyrm sails.** The cloth is now `0x2b2e28` with translucency 0.1 and mottle 0.28, which reads as
tar-black at the reference framing. The stitched patches are kept. (Round 16: under the later
look-dev this colour reads grey-beige; a fresh build needed `0x141512` with `fade: 0`.)

**Manta scales.** The head plating uses `plating({ round: true, jitter: 0.55, rim: 0.02 })`, giving
irregular plate lengths, staggered rows and a lit lip on each scale. The head was rebaked.

**Physics budget.** The shark's eight membrane oars went from 10×10 to 7×7. Its physics fell from
7.18 to 2.38 ms per step, and every ship runs at 119.8–120.1 fps. `halfRate` exists for ships that
need finer grids; no ship uses it yet.

**Gallery.** `airships/gallery.html` shows each reference beside its hero render, with a one-line
note and a link into the wind tunnel.

---

## Round 10: sockets, anatomy, rigging hardware, wing span, shredded tongues

**Root cause of the lost Wyrm tongues.** Round 8's loose-thread change left every pixel outside the
tear mask opaque. Only the per-cell geometry cut the cloth, so each tear came out as a rectangular
bite at the cell size. This hit every tattered sail on every ship, not just the Wyrm's. The threads
now sit on their own layer, and outside the mask only they keep alpha. The Wyrm's shred uses
`gap: 0.8, taper: 0.7, ragged: 0.22` with `leech: 0.05`.

**Shark jaw.** The skull and jaw factories probe their own rims, cut a socket and a gum collar at
each point, and return the points as `sockets`. The fangs are rooted 0.12 m into those pits. The
old gum tube is gone.

**Manta head.**
- The scales are graded: fine (0.34 m) near the face and coarse (0.66 m) on the crown.
- The eye ring and cere are bare.
- There are brow ridges, a culmen ridge along the bill, a horn-dark hook tip, slit nostrils, and a
  probed gape line.

**Rigging hardware.**
- Rigging blocks are generated automatically on every running line.
- `k.bowsprit` is fitted on the Wyrm, with a jib-boom, cap, dolphin striker and martingale, and the
  forestay now leads to the jib-boom end.
- `k.helm` is fitted on the shark, Wyrm, Trident and Ash Dhow.

**Dauntless.** The fan fins are now r 29 (dorsal) and r 24 (ventral), both raked aft. The side
wings run out to 27.5 m. Silhouette IoU went from 0.469 to 0.511, measured double-sided both times,
and wind-on heel was recalibrated to 7.2°.

---

## Round 11: Trident sail plan, crab-claw dhow, mouth readability, keratin, helm placement

**Trident's Wake.**
- The main lug is much bigger. Its yard is peaked steeply, from y 16.3 at the mast to y 25.6 aft.
- The grey forged under-fins are replaced by two white cloth under-sails with red marks (a stencil
  of a broken ring and brush slashes), hung from spars swept down and out from the bow.
- The fore sail carries the same marks.
- The trident's centre tine is now a curved forged blade, flattened sideways and sweeping up to
  y 4.7, and the side tines are thicker.
- The view moved to az 108, el 2, with `hero: { k: 1.6 }`.
- IoU went from 0.500 to 0.528, though its 300 px reference makes that number noisy.

**Ash Dhow.**
- The sails are crab-claw crescents: the yard rakes up to a tall pointed peak and the leech is a
  deep scalloped crescent.
- The fore masts are larger (h 16 and 22).
- The swan-neck prow is scaled 1.45× about its base.
- `hero: { k: 1.5, shift: [0, -2, 7] }` keeps the prow in the gallery frame.
- IoU fell from 0.547 to 0.526. The best-fit camera for this reference is a meaningless
  front-quarter (az 30), and by eye the new plan matches the reference's crescent sails and tall
  peaks far better than the old straight-edged junks.

**Saw-Jaw Brig.** The twin cannon is lowered to y 0 and runs out only to z 17.9, so the muzzles show
between the front fangs. The upper fangs are now 1.4–1.95 m long and 0.27–0.33 m in radius, and the
sockets and collars were enlarged to match.

**Kestrel Manta.** The bill is now its own `beak` sculpt with `k.hornMat()`: a clearcoat, a
horn-dark tip gradient and irregular growth lines.

**Helms.** Kept only on the shark, on its poop roof. The helms on the Trident, Wyrm and Dhow were
removed, because the hero framing never shows them.


## Round 13: floating parts, long low raider, soft scales, throat

**Detached-part gate.** `capture.mjs --attach` (`engine/attach.js`) found about 170 floating groups
across the seven ships, and every ship now reports `detached=0`. Most of the fixes are generic
placement in the kit: seated crates, coils, barrels, cannon, portholes and panes; hanging lanterns;
flag staffs under pennants; mast and spar feet run onto the deck; fan-fin batten roots; belayed rope
ends; rivets ray-cast onto the shell. The remaining fixes are per ship:

- Ash Dhow rail posts follow the rail's curve.
- Wyrm horn spikes are rooted on the rail tube.
- Trident crest blades and under-sail spars come off the hull surface.
- Manta brow tubes and whiskers are laid on the head.

**Crimson Split-Raider.** The reference is long, low and spiky, so both hulls were redrawn:

- The fore-hull runs z −0.5 to 27 with a knife stem (`hw` 0.08), a 0.7 m bow sheer and 0.18
  tumblehome.
- The aft-hull runs z −35 to −2 into a needle tail, with jagged keel teeth and raked gunwale spikes.
- The ship is now 62 m long, up from 46 m.

The boxy cabins became raked, low `cabin` profiles: a long wedge deckhouse with a stepped wheelhouse,
and a flat casemate aft, all 1–1.2 m tall with slit windows. The lanterns are caged lamps hung from
long bow booms, with an amber 0xc8721e core at glow 1.2. The portholes are glazed at glow 1.4, so
none of them blooms to a white disc. The sail patches are muted mustard and oxblood sewn cloth (see
`sailPatch`).

**Kestrel Manta.**

- The grey disc beside the beak was the rigging block of the forestay, hung 0.3 m off a belay
  point in the air. Blocks now ride only at sail corners, and the forestay is made fast on the beak
  ridge.
- Scales: `lift` 0.028/0.016, `groove` 0.011/0.008, `flat` 0.55, `rim` 0, `smooth: 2`.
- Crest feathers: width 0.3 (undercoat 0.22) with `taper: 1.4`, in 0x7d8a4e, 0xb39a5c and 0x7e3328.

**Saw-Jaw Brig.** The near-black liner and the black throat disc became wet dark-red flesh with a
baked z-falloff, ribbed palate rugae and a hollow gullet ringed with cartilage that fades to near
black.

## Round 14: hero framing, painted insignia, hard armour, organic eyes, Dhow hull, toy-look sweep

**Crimson Split-Raider.** Broadside, the 62 m hull filled about 40% of the card. `hero: { az: 45,
el: 14, k: 1.25, shift: [0, -3, 5] }` gives a three-quarter view that fills ~80% and keeps the bow
lantern in frame. The sail skull was a set of filled circles (a polka-dot mask). It is now painted
on an OffscreenCanvas layer: a ragged base coat, brush strokes, ragged dark sockets, a nasal notch,
a broken tooth row, `destination-out` chips, hairline cracks and a sun-fade.

**Saw-Jaw Brig and Wyrm skulls.** Soft-seamed plating read as quilted pillows. Both skulls and jaws
use `plating({ hard: true })` (lift 0.045–0.055, groove 0.025–0.03, gw 0.055–0.07, rim 0.007–0.008), a
fine `hammered(0.006, 9)` and `S.wornMetal`; the shark skull cell went 0.058 → 0.048 for the edges.
The shark's few gold knobs became rivet rows (4 per plate edge, 3 per seam, r 0.055, `k.brass`).
`k.metal` rivets rendered black: it needs vertex colours.

**Eyes.** The manta's glowing ring is now `k.organicEye` (amber iris, pupil, hooded lids, glow 0.5).
The shark's teal LED and the Wyrm's orange crescent are organic eyes seated on the axis of each
skull's socket boss, with the boss end hollowed by a sphere subtract and `lidMat: false` (the
bezel is the lid). Lid caps on a side-facing eye looked like a bowler hat.

**Ash Dhow hull.** `strakes` 6 → 9, `lap` 0.12 → 0.16, a third wale, `sheer: [1.7, 1.6]`, stern
station `top` 1.2 → 2.8 and `bot` 0.4 → 1.0. The flat rail became a spiked rail: 27 raked stanchions
per side off `H.at(t, gunwale)` running past the rail as thorns, with the rail threaded through
each stanchion's mid point. One transom spike rooted at y 0 then floated 8 cm off the raised stern
(caught by the attach gate) and was re-rooted.

**Toy-look sweep at hero framing** (fixed: 1–6; noted: 7–9):

1. Shark teal glowing eye (LED): organic eye in a hollowed bezel.
2. Wyrm teeth: low-poly matte white fangs with torus gums read as white candy with red hooks;
   now enamel tendrils with a stained gradient, as on the Saw-Jaw.
3. Wyrm eye: orange crescent fragments; now an organic slit eye.
4. Wyrm hull rivets in bone white read as polka dots; now dark iron.
5. Shark jaw-hinge cap in polished gold read as a toy ball; now dull iron-brass.
6. Backlit pale sails blew out to glowing white (Trident, Manta) and the shark's near-white crest
   glowed like a neon sign; `translucency` 0.45 → 0.28 and the canvas albedo cut (Trident 0xe9e3d4 → 0xd6ccb8, Manta 0xeee9dc →
   0xdcd3c0; translucency alone did not stop the bloom), and the crest ink is muted bone.
7. Manta: the blue cushion body with yellow ribs still reads plush.
8. Trident and Saw-Jaw portholes: bright pearl glints.
9. Dauntless: teal glowing engine pods.

## Round 15: manta head and envelope, Dhow outriggers, glints and pods

**Kestrel Manta head.**
- The scales were `plating({ round: true })` and read as a woven basket. They are now two `S.featherScales` layers: coarse (size 0.5, lift 0.095) on the crown and nape blending into fine (0.27, 0.055) at the face. Tips rake aft, and each scale is painted darker at its root.
- The lids were stacked caps and tori. They are now sculpted into the head: a 0.055 m shell of a 0.535 m sphere round the eye, cut to an almond opening, smooth-unioned with k 0.14, with a dark margin. The red brow tube was removed.
- The red band (clipped at `y > 1.4`) became a mottled bare-skin patch, 0x7c3a2a, round the eye and forward to the gape.

**Kestrel Manta envelope.**
- Lacquered tapestry: clearcoat 0.55, shadowSide BackSide, near-zero translucency.
- Ribs alternate brass and lacquered bone.
- The canvas sags 0.12 m between ribs, with tension wrinkles fanning out from each rib, at ring 120 and segs 200.
- The streaks that made it look plush were the 32 fringe pennants lying on the dome in still air, z-fighting with the canvas. The fringe now hangs off the red waist rope.

**Ash Dhow.** The outrigger floats read as sled runners and are not in the reference, so they were dropped together with their booms and end spikes.

**Glints and pods.**
- The default porthole catch-light is now r·0.34 × r·0.1 at glow 0.3, down from r·0.5 × r·0.22 at 2.2.
- Trident ports use glow 0.5.
- The Dauntless pods are brass with dim amber glazed ports (glow 0.45) instead of dark teal LEDs.


## Moves that closed the gap (rounds 3–12, moved out of SKILL.md in round 16)

Typical moves that closed the gap on the reference ships:
- Replacing lofted heads with SDF-sculpted, plated skulls, jaws and beaks (round 3: shark, dragon,
  manta) — and probed teeth and bolts onto their rims instead of guessing coordinates.
- Building hulls out of lapped planks (`strakes`) with sheer, tumblehome and per-plank tint, plus
  riveted armour belts (`platesOn`) on the corsairs.
- Turning flat extruded oars, fore-fins and crest blades into lofted airfoils (`k.fin`).
- Replacing sphere heads with lofted skulls and hinged jaws (shark, dragon, manta).
- Giving junk sails a `crescent` leech with battens that run past the cloth (Ash Dhow).
- Dropping sail tacks to the deck and spreading the clews aft (dragon).
- Adding rails, keels, wales and rivet rows through `hull()` options.
- Adding instanced detail instead of more draw calls.
- Moving a sail plan to match the reference's mass distribution rather than its sail count (round 9:
  the shark's masts moved forward and its chords widened; the dhow's bow was lengthened so the prow
  balances the tall aft masts). Read where the sail area sits along the hull in the IoU overlay.
- Matching wing and fin span and sweep to the reference (round 10: the Dauntless's fan fins went from
  r 21 to r 29 and were raked aft, and the side wings went from 21 to 27.5 m with more sweep). When
  the fins grow, check the wind-on heel again: big dorsal and ventral fins cancel each other's heel
  moment, so `calibration: { heelRad }` may need raising to stay at 7–15°.
- Crab-claw crescent sails (round 11, Ash Dhow): the yard leaves the mast at about 3/4 height and
  rakes steeply up-aft to a tall pointed peak (`head = L(0.74)`, `peak = head + [0, 0.62h, -0.55ch]`),
  the clew sits on a long boom (`-1.5ch`), and `tatter({ crescent: 0.62, scallop: 0.2, battens: 6 })`
  scoops the leech. The peak corner stays sharp because crescent is zero at the head edge. With
  `headSpar: true` the yard rides the cloth.
- Replacing hard fins with cloth where the reference shows cloth (round 11, Trident's Wake): the grey
  forged under-fins became white quad-sails with red marks, hung from spars swept down and out from
  the bow. If the art shows sigils, it is cloth.
- A split-hull raider (round 12):
  - Make the truss iron, not timber: black chords, dark-red diagonals, gusset plates at every node
    and instanced bolts.
  - Grime the crimson sail (albedo 0x741a14, stains 0.85, mottle 0.3, translucency 0.16), give
    it a ragged foot (`tatter({ foot: 0.13, freq: 16 })`), and flake the skull daub with random
    crimson speckles.
  - Bright saturated red under sun and backlight reads as orange plastic.
- Plain dark hulls next to a spiky reference (round 12, Ash Dhow): add a fan of tapered `tendril`
  spikes off the transom and forked horn tips on the overhang spars. Hang low outrigger floats
  (`k.loft` with up-swept ends) on curved booms well **below** the hull line. At hull height they
  hide behind the hull in a side view.
- Taking a dark cloth to near-black albedo (`0x141512` with `fade: 0`; `0x2b2e28` now reads grey) with translucency ≤0.1. Above that, the sun
  through the cloth lifts it to olive at the reference framing. Keep the mottle and patches so it
  still reads as woven cloth.

The round-13 detached-part audit (about 170 floating groups before `--attach` existed):

- rail posts 5–58 cm off a curved gunwale
- portholes and panes in front of the hull, or buried 12 cm inside a bevelled cabin
- crates placed at gunwale height, hovering over a deck that sits lower
- coil tori stacked with gaps between them
- rivets riding 2–3 cm proud of lapped strakes
- fan fins whose battens began 1.7 m from their hub
- pennants pinned in the air beside a masthead
- a stern lantern with nothing to hang from
- rope ends belayed to thin air, whose rigging block read as a grey disc beside the manta's beak

## Round 16: polish and consolidation

- **Kestrel Manta envelope.**
  - The sag between ribs went from 0.12 to 0.045, and the wrinkles from 0.026 to 0.012.
  - The cloth is now matte: roughness 0.86, with a thin, tight lacquer (clearcoat 0.22, clearcoat roughness 0.12).
  - The tapestry print is visible for the first time. The dome's plank UVs had squeezed it into a sliver, and the texture clamps. With UVs rewritten to length × mirrored section angle, a twill, indigo panel stripes and two woven borders of stepped diamonds run along both flanks.
- **Dauntless.** The "transparency" ghosting of the pod through the wing came from GTAO: its single-sided normal override dropped back-facing sails. It is now double-sided in `main.js`.
- **Saw-Jaw Brig.**
  - The crest ink is now mid-tone (158,136,108).
  - The oar canvas is sun-faded and stained (0x5a988c base, stains 0.6, mottle 0.34, fade 0.4, translucency 0.2).
  - The oar ribs are matte grey-teal, not glossy teal or wood-grained.
- **Ash Dhow.**
  - Four battens per sail instead of six, sparR 0.12 → 0.085, in ash-grey wood.
  - The rigging is greyed and thinner (0x4e463e, r 0.032).
- **SKILL.md** was restructured: a procedure-at-a-glance list, then the procedure in ten steps, then a gates section with one table, then pitfalls grouped by area. The round history moved here.
