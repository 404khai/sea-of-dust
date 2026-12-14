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
