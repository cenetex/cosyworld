import { accountRevision } from "./account-revision.mjs";
import { riteCardOf } from "./world/burial.mjs";
import { createElysiumPortrait, UNNAMED_ELYSIUM_RESIDENT } from "./elysium-portrait.mjs";
import {
  adoptPolynicesRitual, entityActive, fateCardOf, humanAvatar, levelOf, levelTier,
  packDefinitions, packMedia, packPeople, packThings, people, places,
  POLYNICES, POLYNICES_GRAVE, polynicesRitual, standoffFor, things, tiers,
} from "./rules.mjs";
import { itemStateArt } from "./item-art.mjs";
import { playerGraveArt } from "./player-fate-art.mjs";
import { placeCardArt, portrait, wayCarving } from "./scene.mjs";
import { sleepingPortrait } from "./sleep-portraits.mjs";

const ROUTE = "/card-game/art";
const INDEX_EVERY_MS = 60_000;
const formSlots = (level) =>
  tiers.slice(1, levelTier(level).rank + 1).reverse().map(({ id }) => `form-${id}`);

function canFollowArt(world) {
  if (!world) return false;
  if (world.packs?.["greek-drama"]?.flags?.["greek-burial-performed"]) return true;
  const earned = (id, definition) =>
    definition && levelTier(levelOf(world, id)).rank > levelTier(definition.startLevel ?? 0).rank &&
    entityActive(world, id);
  return Object.keys(world.actors ?? {}).some((id) => earned(id, humanAvatar(id) ?? people[id]))
    || Object.keys(world.items ?? {}).some((id) => earned(id, things[id]))
    || Object.keys(world.ecosystem?.placeLevel ?? {}).some((id) => earned(id, places[id]))
    || Object.keys(world.placeMet ?? {}).some((id) => earned(id, places[id]));
}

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
  people,
  items: packThings,
  reference: (id) => referencePacks.has(packPeople[id]?.packId),
  plain: (world, id) =>
    !standoffFor(world, id) &&
    portrait(id, null, withSleep(world, id, false)) ===
    `./${humanAvatar(id)?.image ?? people[id]?.portrait ?? `assets/${id}.png`}`,
  sleepArt: (world, id) =>
    Boolean(sleepingPortrait(world, id, true)) ||
    portrait(id, null, withSleep(world, id, true)) !==
      portrait(id, null, withSleep(world, id, false)),
};

function slotsOf(world, id, art) {
  const person = art.people[id];
  if (!person || !world?.actors?.[id]) return null;
  const form = formSlots(levelOf(world, id));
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
  return { base, form, holds };
}

export function shownSlots(world, id, sleeping, art = liveArt) {
  const slots = slotsOf(world, id, art);
  if (!slots) return [];
  if (sleeping) return art.sleepArt(world, id) ? [] : ["sleep"];
  return art.plain(world, id) ? [...slots.holds, ...slots.form, ...slots.base] : [];
}

export function createCardArt(worldId, redraw, send = (...a) => fetch(...a)) {
  let drawings = new Map(), key = 0, loadedAt = -Infinity, pending = false;
  let offerings = null;
  function firstDrawing(id, slots) {
    for (const slot of slots) {
      const sha = drawings.get(id + "/" + slot);
      if (sha) return ROUTE + "/" + sha;
    }
    return null;
  }

  async function observe(world) {
    if (pending || Date.now() - loadedAt < INDEX_EVERY_MS) return;
    if (!worldId && !canFollowArt(world)) return;
    pending = true;
    loadedAt = Date.now();
    try {
      const response = await send(ROUTE, {
        credentials: "same-origin", cache: "no-store", headers: accountRevision.headers(),
      });
      if (!response.ok) return;
      const { drawings: entries, polynicesOfferings = null } = await response.json();
      const next = new Map();
      for (const { card, slot, sha } of entries) next.set(card + "/" + slot, sha);
      const sameRitual = JSON.stringify(offerings) === JSON.stringify(polynicesOfferings);
      if (sameRitual && next.size === drawings.size && [...next].every(([id, sha]) => drawings.get(id) === sha)) return;
      offerings = polynicesOfferings;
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
    get offerings() { return offerings; },
    grave(world, id) {
      if (id !== POLYNICES_GRAVE || !world?.polynicesRitual) return null;
      const { level } = polynicesRitual(world);
      return firstDrawing(`grave-${POLYNICES}`, formSlots(level));
    },
    tier(world, id) {
      if (!drawings.size || id === POLYNICES_GRAVE ||
          !(Object.hasOwn(things, id) || Object.hasOwn(places, id))) return null;
      return firstDrawing(id, formSlots(levelOf(world, id)));
    },
    source(world, id, sleeping, art = liveArt) {
      return drawings.size ? firstDrawing(id, shownSlots(world, id, sleeping, art)) : null;
    },
  };
}

export function tableItemArt(world, id, closed, drawings) {
  const fate = fateCardOf(world, id)?.fate;
  if (fate) return `./assets/fates/${fate}.webp`;
  const rite = riteCardOf(world, id);
  if (rite) return packMedia(rite.thing, "art") ??
    (things[rite.thing]?.art ? `./${things[rite.thing].art}` : `./assets/${rite.thing}-card.png`);
  return playerGraveArt(world, id) ?? itemStateArt(world, id) ??
    (closed(id) ? null : drawings.tier(world, id)) ?? packMedia(id, "art") ??
    (things[id]?.art ? `./${things[id].art}` : `./assets/${id}-card.png`);
}

export function tablePlaceArt(world, id, covered, drawings) {
  return wayCarving(world, id) ??
    (covered(id) ? null : drawings.grave(world, id)) ??
    placeCardArt(world, id, covered, drawings.tier(world, id));
}

export { UNNAMED_ELYSIUM_RESIDENT };
export function createDrawnPortraits(worldId, redraw, saveKey, save) {
  const portraits = createElysiumPortrait(worldId, redraw, saveKey);
  const drawings = createCardArt(worldId, redraw);
  let observed;
  const refresh = () => { if (!document.hidden) void drawings.observe(observed); };
  window.setInterval(refresh, INDEX_EVERY_MS);
  document.addEventListener("visibilitychange", refresh);
  return Object.create(portraits, {
    drawings: { value: drawings },
    key: { get: () => `${portraits.key}.${drawings.key}` },
    sync: {
      value(world) {
        observed = world;
        if (!worldId && drawings.offerings && adoptPolynicesRitual(world, drawings.offerings)) save();
        void drawings.observe(world);
        portraits.sync(world);
      },
    },
  });
}
