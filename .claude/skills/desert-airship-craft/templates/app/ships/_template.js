import { quadSail, fanFin, wing, customSail, tatter } from '../engine/sails.js';
import * as S from '../engine/sculpt.js';

// <Ship name> after <artist / reference file>.
// SILHOUETTE READ (write this first, from the reference, before any geometry):
//   hull:    <length m, fat/slender, sheer line, prow and stern shapes>
//   sails:   <count, type (lug / junk / lateen / bat-fan / wing), rake, where each attaches>
//   wings:   <span, sweep, rib count, which side is near the camera in the reference>
//   accents: <portholes, figurehead, oars, pennants, palette as hex>
//   view:    <which side faces the viewer, bow left or right, looking up or down>
export default {
  id: 'myship',                       // URL id: ?ship=myship
  name: 'My Ship',
  archetype: 'Batten-fin clipper',     // short roster subtitle
  credit: 'after <artist>',
  reference: '../references/<file>.jpeg', // relative to the app page; shown in the HUD for comparison
  length: 24,                          // metres, bow-to-stern (used for pitch/yaw spring calibration)
  com: [0, 0, 0],                      // centre of mass in ship-local metres
  // Camera matching the reference: az 90 = camera on starboard, bow LEFT; az -90 = bow RIGHT;
  // az 0 = looking at the bow. el = degrees above the horizon.
  view: { az: 70, el: 12, dist: 80, target: [0, 3, 0] },
  // Carved / organic parts: self-contained SDF factories, baked by scripts/bake.mjs into
  // ships/baked/<id>.<name>.bin and placed with k.sculpt(name, k.sculptMat(rough, metal)).
  sculpts: {
    figurehead: () => {
      let f = S.union(S.ellipsoid([0, 2.2, 12.6], [0.7, 0.9, 0.8], 0x7a4a2a), S.volute([0, 2.4, 13.1], [0, 1, 0], [0, 0, 1], { r0: 0.5, color: 0xb58a4a }), 0.15);
      f = S.displace(f, S.hammered(0.015, 3, 1));
      return { sdf: f, bounds: [[-1, 1, 11.6], [1, 3.4, 13.9]], cell: 0.05 };
    },
  },
  build(k, THREE) {
    // Frame: +Y up, +Z bow, +X starboard, metres. Build the hull first, then rigid parts, then
    // membranes (sails/wings/fins), then pennants, then ropes (ropes can anchor to membranes).
    const wood = k.wood(0x7a4a2a, { seed: 1, planks: 9 });
    const deck = k.wood(0xa07850, { seed: 2, planks: 14 });
    const spar = k.wood(0x3a2416, { seed: 3 });

    k.hull({
      mat: wood, deckMat: deck, strakes: 7, lap: 0.07, crown: 0.04, tumble: 0.1, sheer: [0.6, 0.5], // lapped planks, sheer, tumblehome
      stations: [                       // stern (-z) -> bow (+z); hw = half beam, top = gunwale y, bot = keel y
        { z: -12, hw: 0.5, top: 1.6, bot: 0.4 },
        { z: -9, hw: 2.2, top: 1.4, bot: -1.6, vee: 1.0 },
        { z: 0, hw: 2.8, top: 1.2, bot: -2.2, vee: 1.1 },
        { z: 9, hw: 1.6, top: 1.4, bot: -1.2, vee: 1.3 },
        { z: 12, hw: 0.2, top: 1.8, bot: 0.2 },
      ],
    });

    k.sculpt('figurehead', k.sculptMat(0.7, 0.1));

    const mastTop = [0, 20, -2];
    k.spar([0, 1, 0], mastTop, 0.28, 0.12, spar);
    const main = quadSail(k, {
      name: 'main', tack: [0, 3, 0], clew: [0, 3.5, -10], peak: [0, 17, -10], head: [0, 19, -1.8],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 12, nv: 12, battens: 0, pins: { luff: 1, head: 1 },
      mask: tatter({ seed: 1, leech: 0.08 }),
      cloth: { color: 0xe8dcc0, seed: 4, seams: 6, seamAxis: 'u' }, boltRope: ['foot'],
      sparMat: spar, headSpar: true,
    });
    k.pennant(mastTop, [0, 0.1, -1], 4);
    k.rope(mastTop, [0, 1.4, 12]);
    k.rope(mastTop, { m: main, i: main.nu, j: main.nv });
  },
};
