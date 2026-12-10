import { accountRevision } from "./account-revision.mjs";
import { createElysiumPortrait, UNNAMED_ELYSIUM_RESIDENT } from "./elysium-portrait.mjs";
import { levelTier, packDefinitions, packPeople, packThings, standoffFor } from "./rules.mjs";
import { portrait } from "./scene.mjs";
import { sleepingPortrait } from "./sleep-portraits.mjs";

const ROUTE = "/card-game/art";
const INDEX_EVERY_MS = 60_000;

export const holdKey = (id, item) =>
  [
    `hold-${id}`,
    ...Object.entries(item)
      .filter(([, value]) => typeof value === "boolean")
      .map(([field, value]) => (value ? field : `not-${field}`))
      .sort(),
  ].join("-");

const withSleep = (world, id, sleeping) => ({
  ...world,
  actors: { ...world.actors, [id]: { ...world.actors[id], sleeping } },
});

const referencePacks = new Set(
  packDefinitions.filter((pack) => pack.art?.reference).map((pack) => pack.id),
);

export const liveArt = {
  people: packPeople,
  items: packThings,
  reference: (id) => referencePacks.has(packPeople[id]?.packId),
  plain: (world, id) =>
    !standoffFor(world, id) &&
    portrait(id, null, withSleep(world, id, false)) ===
    `./${packPeople[id].portrait}`,
  sleepArt: (world, id) =>
    Boolean(sleepingPortrait(world, id, true)) ||
    portrait(id, null, withSleep(world, id, true)) !==
      portrait(id, null, withSleep(world, id, false)),
};

function slotsOf(world, id, art) {
  const person = art.people[id];
  if (!person || !world?.actors?.[id]) return null;
  const tier = levelTier(world.actors[id].level ?? 0);
  const posed = (item) =>
    person.poses?.some((pose) =>
      pose.requires?.some((c) => c.kind === "holding" && c.item === item),
    );
  const holds = Object.keys(world.items ?? {})
    .filter(
      (item) =>
        world.items[item].holder === id && art.items[item] && !posed(item),
    )
    .sort()
    .map((item) => holdKey(item, world.items[item]));
  const base = art.reference?.(id) ? ["portrait"] : [];
  return { base, form: tier.rank ? [`form-${tier.id}`] : [], holds };
}

export function shownSlots(world, id, sleeping, art = liveArt) {
  const slots = slotsOf(world, id, art);
  if (!slots) return [];
  if (sleeping) return art.sleepArt(world, id) ? [] : ["sleep"];
  return art.plain(world, id) ? [...slots.holds, ...slots.form, ...slots.base] : [];
}

export function createCardArt(worldId, redraw, send = (...a) => fetch(...a)) {
  let drawings = new Map(), key = 0, loadedAt = -Infinity, pending = false;
  async function observe() {
    if (!worldId || pending || Date.now() - loadedAt < INDEX_EVERY_MS) return;
    pending = true;
    loadedAt = Date.now();
    try {
      const response = await send(ROUTE, {
        credentials: "same-origin", cache: "no-store", headers: accountRevision.headers(),
      });
      if (!response.ok) return;
      const { drawings: entries } = await response.json();
      const next = new Map();
      for (const { card, slot, sha } of entries) next.set(card + "/" + slot, sha);
      if (next.size === drawings.size && [...next].every(([id, sha]) => drawings.get(id) === sha)) return;
      drawings = next;
      key++;
      redraw();
    } catch {
      // Keep the last good index while the server is unavailable.
    } finally {
      pending = false;
    }
  }

  return {
    get key() { return key; },
    observe,
    source(world, id, sleeping, art = liveArt) {
      if (!drawings.size) return null;
      for (const slot of shownSlots(world, id, sleeping, art)) {
        const sha = drawings.get(id + "/" + slot);
        if (sha) return ROUTE + "/" + sha;
      }
      return null;
    },
  };
}

export { UNNAMED_ELYSIUM_RESIDENT };
export function createDrawnPortraits(worldId, redraw, saveKey) {
  const portraits = createElysiumPortrait(worldId, redraw, saveKey);
  const drawings = createCardArt(worldId, redraw);
  if (worldId) {
    const refresh = () => { if (!document.hidden) void drawings.observe(); };
    window.setInterval(refresh, INDEX_EVERY_MS);
    document.addEventListener("visibilitychange", refresh);
  }
  return Object.create(portraits, {
    drawings: { value: drawings },
    key: { get: () => `${portraits.key}.${drawings.key}` },
    sync: {
      value(world) {
        void drawings.observe();
        portraits.sync(world);
      },
    },
  });
}
