import landings from "./pack-landings.json" with { type: "json" };
import { crossings, packDefinition, transports, nameOf, validSeed, addLog, createWorld } from "./rules.mjs";

export function landingPack(url) {
  const address = new URL(url);
  const id = address.searchParams.get("pack") || landings[address.hostname];
  return packDefinition(id);
}

// New game draws its run seed here, outside the rules; an automated browser can pin it.
export const TEST_SEED_KEY = "cosyworld.test.seed";
function pinnedSeed() {
  if (globalThis.navigator?.webdriver !== true) return null;
  try {
    const text = globalThis.localStorage.getItem(TEST_SEED_KEY) ?? "";
    const seed = /^\d{1,10}$/u.test(text) ? Number(text) : NaN;
    return validSeed(seed) ? seed : null;
  } catch {
    return null;
  }
}
export const newRunSeed = () =>
  pinnedSeed() ?? globalThis.crypto.getRandomValues(new Uint32Array(1))[0];

export function createLandingWorld(pack = null, seed = newRunSeed()) {
  const world = createWorld({ opening: !pack, seed });
  if (!pack) return world;
  // A guided entrance starts the traveler on the public side of the crossing.
  const approach = pack.crossings.find((c) => c.guides?.length && c.to === pack.entry);
  if (approach) {
    world.actors.vale.place = approach.from;
    addLog(world, "World", `Vale arrives at ${nameOf(approach.from)}. ${approach.scenery.closed}`);
    return world;
  }
  // A world's own landing opens its whole pool, with everyone at home.
  if (pack.specials) {
    const pool = pack.specials.pool.map((e) => e.id);
    world.packs[pack.id].specials = pool.filter((id) => pack.places[id]);
    for (const id of pool) {
      if (pack.avatars[id]) world.actors[id].place = pack.avatars[id].place;
      if (pack.items?.[id]) world.items[id].holder = pack.items[id].holder;
    }
  }
  world.actors.vale.place = pack.entry;
  // A landing at a port finds its ship there, unlocked, so the way home is open.
  for (const [id, t] of Object.entries(transports)) {
    if (!t.docks.includes(pack.entry)) continue;
    world.transports[id].dock = pack.entry;
    for (const [item, thing] of Object.entries(pack.items || {}))
      if (thing.scatterOutside && thing.holder === pack.entry)
        world.items[item] = {
          ...world.items[item],
          holder: pack.entry,
          history: ["Turn 0: Waiting on the quay."],
        };
    for (const c of crossings)
      if (c.transport === id && (c.signal || c.unlockWhen))
        world.crossings[c.id].discovered = true;
  }
  // A retired crossing stays closed in a new game.
  for (const crossing of pack.crossings)
    if (!crossing.retired) world.crossings[crossing.id].discovered = true;
  // A landing starts inside the pack, so its things that start outside it,
  // such as the Hoppy Cat spool at the station, wait at the entry instead.
  for (const [id, item] of Object.entries(pack.items || {}))
    // An explicit external recovery point remains outside on direct landings.
    if (!pack.places[item.holder] && !pack.avatars?.[item.holder] &&
        item.recoverTo !== item.holder)
      world.items[id].holder = pack.entry;
  addLog(
    world,
    "World",
    `Vale arrives at ${pack.places[pack.entry].name}. ${pack.description}`,
  );
  return world;
}
