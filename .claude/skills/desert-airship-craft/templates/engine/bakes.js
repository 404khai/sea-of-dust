import { decode, sculptHash } from './sculpt.js';

// Baked sculpt geometry, preloaded once at startup so ship builds stay synchronous.
// Files live at ships/baked/<ship>.<sculpt>.bin and are written by the skill's scripts/bake.mjs.
export const BAKES = new Map();

export async function loadBakes(ships, base = new URL('../ships/baked/', import.meta.url)) {
  const jobs = [];
  for (const def of ships) for (const name of Object.keys(def.sculpts || {})) {
    jobs.push(fetch(new URL(`${def.id}.${name}.bin`, base)).then(async (r) => {
      if (!r.ok) { console.warn(`sculpt ${def.id}.${name}: no bake, meshing live (run scripts/bake.mjs)`); return; }
      const m = decode(await r.arrayBuffer());
      if (m.hash !== sculptHash(def.sculpts[name])) { console.warn(`sculpt ${def.id}.${name}: bake is stale, meshing live (run scripts/bake.mjs)`); return; }
      if (!BAKES.has(def.id)) BAKES.set(def.id, {});
      BAKES.get(def.id)[name] = m;
    }).catch(() => console.warn(`sculpt ${def.id}.${name}: bake unreadable, meshing live`)));
  }
  await Promise.all(jobs);
  return BAKES;
}
