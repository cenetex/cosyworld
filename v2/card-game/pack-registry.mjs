import { recordRecital, recitalVisit, validRecitals } from "./pack-recital.mjs";
import { restingPlace } from "./world/resting-place.mjs";
import { boardyPack, BOARDY, boardyActive } from "./boardyai.mjs";
import { sectionAllows } from "./pack-sections.mjs";
import { specialsAllow, validSpecials } from "./pack-specials.mjs";
import { academyHomes } from "./world/academy-layout.mjs";
import { newWant, setWant } from "./want.mjs";
import { gone, usedUp, useUp, useUpForGood, bringBack } from "./item-use.mjs";
import { applyMythicEffect } from "./pack-mythic-schema.mjs";
import { restForGood } from "./world/for-good.mjs";
import { bindSoul } from "./world/astrology.mjs";
import { legacyChoiceText } from "./world/history.mjs";
import { hasSpaceForItems } from "./world/items.mjs";
import { factOf } from "./world/reads.mjs";
import { choicesBy } from "./world/choice-index.mjs";
import { isWineStock, wineProductionReady } from "./wine-production.mjs";
import { makePeace, peaceKeys, validPeace } from "./world/factions.mjs";
import compiled from "./packs.json" with { type: "json" };
import forest from "./forest.json" with { type: "json" };
import {
  carriesCurse,
  fateAvatars,
  humanHomePack,
  currentActor,
  humanAvatar,
  humanAvatarIds,
  controlledByHuman,
  humanPresent,
  sharedEnabled,
  residentAvatar,
} from "./human-cast.mjs";
import { packProblems } from "./pack-schema.mjs";
import { conditionMet as evaluateCondition, runHash } from "./pack-rules.mjs"; import { judgedIn } from "./world/law-state.mjs";
import { coordinateEntityActive, coordinateRouteState } from "./world/elysium-coordinates.mjs";
const owns = (o, key) =>
  typeof key === "string" && !!o && Object.hasOwn(o, key);
const record = (v) => v && typeof v === "object" && !Array.isArray(v);
export function validatePackDefinition(pack) {
  const problems = packProblems(
    pack,
    compiled.hub,
    compiled.packs.flatMap((p) => Object.keys(p.places)),
    compiled.packs.flatMap((p) => Object.keys(p.items || {})),
    [],
    compiled.packs.flatMap((p) => Object.keys(p.avatars || {})),
  );
  if (problems.length)
    throw new Error(
      `Invalid card-world pack definition: ${problems.join("; ")}`,
    );
  return pack;
}

if (compiled?.schemaVersion !== 1 || !Array.isArray(compiled.packs))
  throw new Error(
    "Invalid card world packs: packs.json needs schemaVersion 1 and a pack list",
  );

const observations = [
  ...(compiled.hub.observations || []),
  ...compiled.packs.flatMap((pack) => pack.observations || []),
];

export function observableStates(world, entityIds, definitions = observations) {
  const visible = new Set(entityIds);
  return definitions
    .filter((d) => visible.has(d.entity))
    .flatMap((d) => {
      const source = d.source;
      const entity =
        source.kind === "actor_flag"
          ? world.actors[d.entity]
          : world.items[d.entity];
      if (!entity) return [];
      const raw = Object.hasOwn(entity, source.field)
        ? entity[source.field]
        : undefined;
      const value =
        source.kind === "item_positive"
          ? typeof raw === "number"
            ? raw > 0
            : null
          : typeof raw === "boolean"
            ? raw
            : null;
      return value === null ? [] : [{ id: d.id, value }];
    })
    .slice(0, 32);
}

export const hub = compiled.hub;
export const packDefinitions = [
  ...compiled.packs,
  humanHomePack,
  boardyPack,
];
const packById = new Map();
for (const p of packDefinitions) if (!packById.has(p.id)) packById.set(p.id, p);
export const packDefinition = (id) => packById.get(id) || null;
export const relayedTopics = packDefinitions.flatMap((pack) =>
  (pack.topics || []).flatMap((topic) => {
    if (!topic.relay) return [];
    const source = pack.choices.find((c) => c.id === topic.choiceId);
    const delivery = pack.choices.find((c) => c.id === topic.relay.deliveryChoiceId);
    return source && delivery ? [{ ...topic, packId: pack.id, source, delivery }] : [];
  }),
);

const merge = (field) =>
  Object.fromEntries(
    packDefinitions.flatMap((pack) =>
      Object.entries(pack[field] || {}).map(([id, entity]) => [
        id,
        { ...entity, packId: pack.id },
      ]),
    ),
  );
export const packPlaces = merge("places");
// Earlier road IDs remain available to saved history. A road is retired when
// a direct local link joins its two ends, or when the pack marks it retired.
// Saved visits fold into its first end.
const localRoads = new Map(
  Object.entries(packPlaces)
    .filter(
      ([, place]) =>
        place.road &&
        (place.retired === true ||
          place.road.every((end, i) =>
            packPlaces[end]?.exits.includes(place.road[1 - i]),
          )),
    )
    .map(([id, place]) => [id, place.road]),
);
export const localRoadEnds = (id) => localRoads.get(id) || null;
// A retired place that is not a road folds into its one exit, the place that
// took it in.
const retiredPlaces = new Map(
  Object.entries(packPlaces)
    .filter(([, place]) => place.retired === true && !place.road)
    .map(([id, place]) => [id, place.exits[0]]),
);
export const retiredPlace = (id) => retiredPlaces.has(id);
export const canonicalPlace = (id) => {
  const end = localRoadEnds(id)?.[0] || id;
  return retiredPlaces.get(end) || end;
};
export const transports = merge("transports");
export const packPeople = merge("avatars");
export const packFixtures = merge("fixtures");
export const packThings = merge("items");
// Stock keeps its own custody. Only a canonical request accepts other copies.
const copiesByType = new Map();
for (const [id, { type }] of Object.entries(packThings)) {
  if (!type) continue;
  if (!copiesByType.has(type)) copiesByType.set(type, [type]);
  copiesByType.get(type).push(id);
}
export const itemCopies = (id) => copiesByType.get(id) ?? [id];
export const itemTypeMatches = (expected, instance) =>
  expected === instance ||
  (typeof expected === "string" && packThings[instance]?.type === expected);
const waitsAtHome = new Set(
  packDefinitions.flatMap((pack) =>
    (pack.choices || []).flatMap((choice) =>
      choice.effects
        .filter((e) => e.kind === "retire_item" && e.waitAtHome)
        .flatMap((e) => itemCopies(e.item)),
    ),
  ),
);
// Food and drink (rules 102): a thing tagged food or drink, with a home it
// goes back to once eaten or drunk. Any holder may eat or drink it, alone or
// with someone. One verb, Eat; a drink reads Drink.
export const consumable = (id) =>
  packThings[id]?.home
    ? (["food", "drink"].find((tag) => packThings[id].tags?.includes(tag)) ??
      null)
    : null;
export const isFood = (id) => consumable(id) !== null;
export const restsAtSource = (world, id) =>
  Boolean(packThings[id]?.home && !packThings[id].locked && !usedUp(world, id) &&
    world.items?.[id]?.holder === packThings[id].home);
const entities = {
  ...packPlaces,
  ...packPeople,
  ...packThings,
  ...packFixtures,
};
const entityMap = new Map(Object.entries(entities));
export const packEntity = (id) => entityMap.get(id) ?? null;
const waitingAtHome = (world, id) => {
  if (!waitsAtHome.has(id)) return false;
  const item = packEntity(id);
  return (
    world.items?.[id]?.holder === item.home &&
    packDefinition(item.packId).choices.some(
      (c) =>
        world.packs[item.packId]?.receipts[c.id] !== undefined &&
        c.effects.some((e) => e.waitAtHome && itemTypeMatches(e.item, id)),
    )
  );
};
export const packMedia = (id, role = null) => {
  const e = packEntity(id),
    file =
      e &&
      (role === "backdrop"
        ? e.backdrop
        : role === "portrait"
          ? e.portrait
          : e.art || e.portrait || e.backdrop);
  return file ? `./${file}` : null;
};
export function validatePackLinks(places, actors, items) {
  for (const pack of packDefinitions)
    for (const [kind, catalog] of [
      ["places", places],
      ["avatars", actors],
      ["items", items],
    ])
      for (const id of Object.keys(pack[kind] || {}))
        if (catalog[id]?.packId !== pack.id)
          throw new Error("A pack entity collides with the host catalog.");
}
export const packActorIds = Object.keys(packPeople);
const becomeTargets = new Set(Object.values(packPeople).flatMap((a) => (a.poses || []).map((p) => p.becomes)));
export const dormant = (world, id) =>
  Object.hasOwn(world.became ?? {}, id) ||
  (becomeTargets.has(id) && !Object.values(world.became ?? {}).includes(id));
export const becameOf = (world, id) => world?.became?.[id] ?? id;
export const wasOf = (world, id) =>
  [id, ...Object.keys(world?.became ?? {}).filter((from) => world.became[from] === id)];
export function followBecome(world, want) {
  if (!want || !world?.became) return want;
  const step = want.step && { ...want.step, ...(want.step.to && { to: becameOf(world, want.step.to) }),
    ...(want.step.with && { with: becameOf(world, want.step.with) }) };
  return { ...want, target: becameOf(world, want.target), ...(step && { step }) };
}
export const crossings = packDefinitions.flatMap((pack) =>
  pack.crossings.map((c) => ({ ...c, packId: pack.id })),
);

export const isPackActor = (id) =>
  Object.hasOwn(packPeople, id) && !humanAvatar(id);
export const isPackPlace = (id) => Object.hasOwn(packPlaces, id);
export const entranceGuides = new Set(crossings.flatMap((c) => c.guides || []));
export const packOf = (id) => packDefinition(entities[id]?.packId);
export const resident = (id) => packPeople[id] || null;
const anchor = (id) => (packPeople[id] ?? forest.people[id])?.anchored;
export const released = (world, id) =>
  !!world &&
  Array.isArray(anchor(id)?.until) &&
  conditionsMet(world, packPeople[id].packId, anchor(id).until, id);
export function anchored(id, world = null) {
  const a = anchor(id);
  if (a === true) return true;
  if (
    world?.actors?.[id]?.doom &&
    !world.actors[id].fate &&
    !humanAvatarIds.some(
      (h) => controlledByHuman(world, h) && humanPresent(world, h) && world.actors[h]?.place === world.actors[id].place,
    )
  )
    return false;
  if (a?.until) return !released(world, id);
  return Boolean(a?.while) && !!world &&
    conditionsMet(world, packPeople[id].packId, a.while, id);
}
export const avoidsStandoffs = (id) =>
  (packPeople[id] ?? forest.people[id])?.standoffs === false ||
  fateAvatars.some((f) => f.id === id);
export const fixturesAt = (place) =>
  Object.entries(packFixtures)
    .filter(([, f]) => f.at === place)
    .map(([id, f]) => ({ id, ...f }));

// Profiles for memories and the text route, in the same shape as
// entity-profiles.json. Rust reads the same compiled file.
export const packProfiles = Object.fromEntries([
  ...Object.entries(packThings).map(([id, item]) => [
    id,
    { kind: "item", name: item.name, persona: item.persona },
  ]),
  ...Object.entries(packPlaces).map(([id, p]) => [
    id,
    { kind: "location", name: p.name, persona: p.persona },
  ]),
  ...Object.entries(packPeople).map(([id, a]) => [
    id,
    {
      kind: "avatar",
      name: a.name,
      seed: a.seed,
      ...(a.expression ? { expression: a.expression } : {}),
    },
  ]),
]);

// Interests use the same shape as motives.mjs tastes. How a pack resident
// values the hub's objects is composition data from its bridge.
const tasteItems = [...hub.items, ...Object.keys(packThings)];
export const packTastes = {};
for (const [id, a] of Object.entries(packPeople)) {
  let cached;
  Object.defineProperty(packTastes, id, {
    enumerable: true,
    configurable: true,
    get() {
      if (!cached) {
        const packValues = packDefinition(a.packId).values?.[id];
        cached = {
          likes: a.tastes.likes,
          home: a.place,
          quests: !!humanAvatar(id),
          values: Object.fromEntries(
            tasteItems.map((item) => [
              item,
              packValues?.[item] ??
                a.values?.[item] ??
                packValues?.[packThings[item]?.type] ??
                a.values?.[packThings[item]?.type] ??
                1,
            ]),
          ),
        };
      }
      Object.defineProperty(this, id, {
        value: cached,
        enumerable: true,
        configurable: true,
        writable: true,
      });
      return cached;
    },
  });
}
export const packNames = Object.fromEntries(
  [
    ...Object.entries(packPlaces),
    ...Object.entries(packPeople),
    ...Object.entries(packThings),
  ].map(([id, e]) => [id, e.name]),
);

// Every image a mounted pack shows, as paths relative to the card table.
export const packMediaFiles = [
  ...new Set(
    packDefinitions.flatMap((pack) => [
      ...Object.values(pack.places).flatMap((p) => [
        p.backdrop,
        p.homeScene?.backdrop,
        p.art,
        ...(p.backdrops || []).flatMap((b) => [b.backdrop, b.homeBackdrop]),
      ]),
      ...Object.values(pack.items || {}).flatMap((i) => [
        i.art,
        ...(i.pages || []),
      ]),
      ...pack.crossings.flatMap((c) => [
        c.scenery?.overlay,
        c.scenery?.backdrop,
        c.scenery?.cardArt,
        c.scenery?.carving?.shut,
        c.scenery?.carving?.open,
      ]),
      ...Object.values(pack.avatars).flatMap((a) => [
        a.portrait,
        ...(a.poses || []).map((p) => p.portrait),
        ...Object.values(a.variants || {}).map((v) => v.portrait),
      ]),
    ]),
  ),
].filter(Boolean);

export const packState = (world, id) => world.packs?.[id];
// The hub's `switchable` groups of packs, in order (pack-toggle.mjs); a pack
// in none is always on. The hub's own content is the pack `hub`.
export const GROUPS = hub.switchable || {};
const groupOf = new Map(
  Object.entries(GROUPS).flatMap(([g, { packs }]) => packs.map((p) => [p, g])),
);
export const packGroup = (packId) => groupOf.get(packId) ?? null;
const hubIds = new Set(
  [...hub.places, ...hub.avatars, ...hub.items].filter(
    (id) => !humanAvatar(id),
  ),
);
export const packIdOf = (id) =>
  (packEntity(id) ?? packEntity(academyHomes[id]))?.packId ??
  (hubIds.has(id) ? "hub" : null);
export function groupAwake(off, group) {
  if (!off?.length) return true;
  if (off.includes(group)) return false;
  const parents = GROUPS[group]?.reachedBy;
  if (Array.isArray(parents)) return parents.some(parent => groupAwake(off, parent));
  return !parents || groupAwake(off, parents);
}
export const packOn = (world, packId) =>
  groupAwake(world.disabledPacks, packGroup(packId));
export function conditionsMet(world, packId, conditions = [], actor = null) {
  if (!world.packs?.[packId]) return false;
  for (const condition of conditions)
    if (!evaluateCondition(world, condition, null, packId, actor)) return false;
  return true;
}
export function choiceText(choice, actor) {
  if (choice.textTemplate !== undefined)
    return choice.textTemplate.replaceAll(
      "{actor}",
      humanAvatar(actor)?.name ||
        packPeople[actor]?.name ||
        "An earlier traveler",
    );
  return choice.text ?? plainChoiceText(choice, actor);
}
export function matchesChoiceWitness(choice, actor, text) {
  return text === choiceText(choice, actor) ||
    text === legacyChoiceText(choice.id, nameOf(actor));
}
const nameOf = (id) =>
  humanAvatar(id)?.name ||
  entities[id]?.name ||
  forest.people[id]?.name ||
  forest.things[id]?.name ||
  forest.places[id]?.name ||
  "An earlier traveler";
const NAMED = /^(?:The|An?) |^\p{L}+['’]s? /u;
const theName = (id) =>
  NAMED.test(nameOf(id)) ? nameOf(id) : `the ${nameOf(id)}`;
function plainChoiceText(choice, actor) {
  const at = choice.subject === choice.at ? "" : ` at ${nameOf(choice.at)}`;
  const given = (choice.requires || []).find(
    (r) => r.kind === "holding" && r.role === "actor",
  )?.item;
  switch (choice.on) {
    case "bury":
      return `${nameOf(actor)} buries ${nameOf(choice.effects.find((e) => e.kind === "bury").actor)}.`;
    case "give":
      return given
        ? `${nameOf(actor)} gives ${theName(given)} to ${nameOf(choice.subject)}${at}.`
        : `${nameOf(actor)} gives to ${nameOf(choice.subject)}${at}.`;
    case "talk":
      return `${nameOf(actor)} talks with ${nameOf(choice.subject)}${at}.`;
    case "meet":
      return `${nameOf(actor)} meets ${nameOf(choice.subject)}${at}.`;
    case "drop":
      return `${nameOf(actor)} lays ${theName(given)} at ${nameOf(choice.at)}.`;
    case "wait":
      return `${nameOf(actor)} waits at ${nameOf(choice.at)}.`;
    case "hold":
      return `${nameOf(actor)} takes ${theName(choice.subject)}.`;
    case "depart":
      return `${nameOf(choice.subject)} leaves ${nameOf(choice.at)}.`;
    default:
      return `${nameOf(actor)} speaks with ${nameOf(choice.subject)}${at}.`;
  }
}

// The item's outermost holder, or the first repeated item when holders loop.
// Short chains, the usual case, are walked without tracking visits.
function rootOf(world, id) {
  let holder = world.items[id].holder;
  for (let step = 0; step < 32 && holder !== id; step++) {
    if (!world.items[holder]) return holder;
    holder = world.items[holder].holder;
  }
  holder = world.items[id].holder;
  const seen = new Set([id]);
  while (world.items[holder] && !seen.has(holder)) {
    seen.add(holder);
    holder = world.items[holder].holder;
  }
  return holder;
}
// A lock view shows cards without evaluating their own requires, appearance
// or section conditions. Exits, residents and plays still use entityActive.
const LIVE_KINDS = ["live", "shown", "authority"];
function entityLive(world, id, lockView, ignoreGuardReadiness = false) {
  return factOf(world, LIVE_KINDS[lockView ? 1 : ignoreGuardReadiness ? 2 : 0], id, () =>
    readEntityLive(world, id, lockView, ignoreGuardReadiness));
}
function readEntityLive(world, id, lockView, ignoreGuardReadiness) {
  if (world.items?.[id]) {
    const holder = rootOf(world, id);
    if (!coordinateEntityActive(world, holder)) return false;
    if (
      humanAvatar(holder) &&
      !humanPresent(world, holder) &&
      !residentAvatar(world, holder)
    )
      return false;
    if (holder === BOARDY && !boardyActive(world)) return false;
    if (resident(holder)?.appearsWhen?.length && !entityEnabled(world, holder))
      return false;
    if (dormant(world, holder)) return false;
  }
  if (humanAvatar(id) && !humanPresent(world, id) && !residentAvatar(world, id))
    return false;
  if (judgedIn(world, id).length && !humanAvatar(id)) return false;
  return entityEnabled(world, id, false, lockView, ignoreGuardReadiness);
}
export const entityActive = (world, id) => entityLive(world, id, false);
export const authorityActive = (world, id) => entityLive(world, id, false, true);
const PERSISTENT_KINDS = new Set([
  "academy_open",
  "at_war",
  "box_opened",
  "choice",
  "choice_unset",
  "drawn",
  "fate",
  "flag",
  "item_used_up",
  "knows",
  "level",
  "met",
  "receipt",
  "shared_world",
  "talked",
  "token_returned",
  "traveler_is",
  "upgraded", "visited",
  "watch_claim",
]);
const persistentCondition = (c) =>
  c.kind === "any"
    ? c.conditions.every(persistentCondition)
    : c.kind === "not"
      ? persistentCondition(c.condition)
      : PERSISTENT_KINDS.has(c.kind) &&
        !(c.kind === "receipt" && c.within !== undefined);
export function returnPlace(world, id) {
  const places = (packThings[id]?.returnsTo || []).filter((p) => entityActive(world, p));
  return places.length
    ? places[runHash(world, `returns:${id}:${world.turn}`) % places.length]
    : packThings[id].home;
}
// The card may lie shut on the table: it exists and is not retired, used up,
// off or unmounted, but its own conditions may not hold yet.
export const entityShown = (world, id) => entityLive(world, id, true);
const releaseSets = new WeakMap();
function inRelease(release, id) {
  let cached = releaseSets.get(release);
  if (
    !cached ||
    cached.p !== release.places || cached.pl !== release.places.length ||
    cached.a !== release.avatars || cached.al !== release.avatars.length ||
    cached.i !== release.items || cached.il !== release.items.length
  ) {
    cached = {
      p: release.places, pl: release.places.length,
      a: release.avatars, al: release.avatars.length,
      i: release.items, il: release.items.length,
      set: new Set([...release.places, ...release.avatars, ...release.items]),
    };
    releaseSets.set(release, cached);
  }
  return cached.set.has(id);
}
export function entityEnabled(world, id, saved = false, lockView = false, ignoreGuardReadiness = false) {
  if (localRoads.has(id) || retiredPlaces.has(id) || usedUp(world, id) || dormant(world, id) ||
    (world.actors?.[id]?.fate?.state === "grave" && !humanAvatarIds.includes(id)))
    return false;
  if (!saved && !coordinateEntityActive(world, id)) return false;
  // A pack switched off sleeps where it stands (rules 98, pack-toggle.mjs).
  if (!saved && world.disabledPacks && (!packOn(world, packIdOf(id)) || (packPeople[id]?.home && packIdOf(id) === humanHomePack.id && !packOn(world, packIdOf(packPeople[id].home)))))
    return false;
  const e = packEntity(id);
  if (!e)
    return (forest.people[id]?.appearsWhen || []).every((c) =>
      evaluateCondition(world, c, null),
    );
  if (
    waitingAtHome(world, id) &&
    !entityEnabled(world, e.home, saved, lockView)
  )
    return false;
  const pack = packDefinition(e.packId),
    state = packState(world, e.packId);
  const requires = e.requires;
  if (
    !state ||
    (!lockView &&
      (!conditionsMet(
        world,
        e.packId,
        saved ? (requires || []).filter(persistentCondition)
          : ignoreGuardReadiness ? (requires || []).filter((c) => c.kind !== "guard_ready")
          : requires,
        currentActor(world),
      ) ||
        (!saved && !conditionsMet(world, e.packId, e.appearsWhen)) ||
        !sectionAllows(world, pack, id, conditionsMet))) ||
    // Saved custody of an undrawn special stays as it was.
    (!saved && !specialsAllow(state, pack, id))
  )
    return false;
  if (!pack.release || state.scope === "full") return true;
  if (pack.recital?.actor === id)
    return entityEnabled(world, world.actors[id].place, saved, lockView);
  return inRelease(pack.release, id);
}
const routeOpen = (world, packId, r) =>
  coordinateRouteState(world, r.from, r.to) ?? conditionsMet(world, packId, r.requires);

const committedChoiceKeys = new Map();
function isChoiceCommitment(packId, key) {
  const id = `${packId}:${key}`;
  if (!committedChoiceKeys.has(id)) {
    const writers = (packDefinition(packId)?.choices || []).filter(
      (choice) => !choice.archived && choice.effects.some(
        (effect) => effect.kind === "choose" && effect.key === key,
      ),
    );
    committedChoiceKeys.set(
      id,
      writers.length > 0 && writers.every((choice) =>
        choice.requires?.some((c) => c.kind === "choice_unset" && c.key === key),
      ),
    );
  }
  return committedChoiceKeys.get(id);
}

export function sealedRouteCanOpen(world, packId, route) {
  const choices = packState(world, packId)?.choices;
  if (!choices) return true;
  const impossible = (condition) => {
    if (condition.kind === "any") return condition.conditions.every(impossible);
    return (
      condition.kind === "choice" &&
      owns(choices, condition.key) &&
      choices[condition.key] !== condition.value &&
      isChoiceCommitment(packId, condition.key)
    );
  };
  return (
    !route.requires?.some(impossible) && !route.travelerRequires?.some(impossible)
  );
}

export const burialPlace = (world, id) => {
  const a = world?.actors?.[id];
  if (!a?.fate) return null;
  const named = packPeople[id]?.burialPlace;
  if (named) return a.fate.state === "grave" ? a.fate.place : named;
  if (a.fate.home) return a.fate.home;
  if (a.exile === null) return a.fate.place ?? a.place;
  return packPeople[id]?.home ?? forest.people[id]?.home ?? humanAvatar(id)?.home?.id ?? a.fate.place ?? a.place;
};
export function homeUnlockedByShade(world, place) {
  if (!place || !world?.actors) return false;
  return factOf(world, "shadeHomes", "", () => {
    const homes = new Set();
    for (const id in world.actors)
      if (world.actors[id]?.fate?.heard) homes.add(burialPlace(world, id));
    return homes;
  }).has(place);
}

let routeIdx = null;
function routeIndex() {
  if (
    routeIdx &&
    routeIdx.refs.length === packDefinitions.length &&
    packDefinitions.every(
      (p, i) => p.routes === routeIdx.refs[i] && (p.routes?.length ?? 0) === routeIdx.lens[i],
    )
  )
    return routeIdx;
  const byFrom = new Map(), byEdge = new Map();
  for (const pack of packDefinitions) {
    for (const route of pack.routes || []) {
      const entry = { pack: pack.id, route };
      let fromList = byFrom.get(route.from);
      if (!fromList) byFrom.set(route.from, (fromList = []));
      fromList.push(entry);
      const edge = `${route.from}\0${route.to}`;
      let edgeList = byEdge.get(edge);
      if (!edgeList) byEdge.set(edge, (edgeList = []));
      edgeList.push(entry);
    }
  }
  routeIdx = {
    refs: packDefinitions.map((p) => p.routes),
    lens: packDefinitions.map((p) => p.routes?.length ?? 0),
    byFrom,
    byEdge,
  };
  return routeIdx;
}

export const packRouteOpen = (world, from, to) =>
  (routeIndex().byEdge.get(`${from}\0${to}`) || []).some(({ pack, route }) =>
    routeOpen(world, pack, route),
  );
export function personalRouteOpen(world, from, to, actor) {
  const routes = routeIndex().byEdge.get(`${from}\0${to}`);
  if (!routes?.some(({ route }) => route.travelerRequires?.length)) return true;
  return (
    carriesCurse(world, actor) ||
    routes.some(
      ({ pack, route }) =>
        routeOpen(world, pack, route) &&
        conditionsMet(world, pack, route.travelerRequires, actor),
    ) ||
    homeUnlockedByShade(world, to) ||
    homeUnlockedByShade(world, from)
  );
}
export function packExits(world, place, actor = null) {
  const entries = routeIndex().byFrom.get(place);
  if (!entries?.length) return [];
  const who = actor || currentActor(world);
  const cursed = carriesCurse(world, actor);
  let fromShade;
  const out = [];
  for (const { pack, route } of entries) {
    const open =
      cursed ||
      (routeOpen(world, pack, route) &&
        conditionsMet(world, pack, route.travelerRequires, who)) ||
      (fromShade ??= homeUnlockedByShade(world, place)) ||
      homeUnlockedByShade(world, route.to);
    if (open && entityActive(world, route.to)) out.push(route.to);
  }
  return out;
}
// Place and retire effects act on input stock. Prefer the gift that triggered
// the choice over any other portion the traveler happens to carry.
function choiceInput(world, item, offered, ready) {
  const available = (id) => ready(id) && (id === item || entityActive(world, id));
  if (offered && itemTypeMatches(item, offered) && available(offered)) return offered;
  return itemCopies(item).find(available);
}
export function packBurialChoice(world, actor, subject) {
  const pack = packOf(subject);
  const choice = pack?.choices?.find((c) => c.on === "bury" &&
    c.effects.some((e) => e.kind === "bury" && e.actor === subject) &&
    choiceFeasible(world, pack, c, actor, "bury"));
  return choice && { packId: pack.id, choiceId: choice.id, actor };
}

const PERSON_MODES = ["talk", "give", "meet", "wait"];
export function choiceAt(world, choice) {
  const person = packPeople[choice.subject];
  if (!person || !PERSON_MODES.includes(choice.on) || choice.at !== person.home ||
    (person.anchored?.while && anchored(choice.subject, world)) || humanAvatar(choice.subject))
    return choice.at;
  return world.actors?.[choice.subject]?.place ?? choice.at;
}
function located(world, choice) {
  const at = choiceAt(world, choice);
  if (at === choice.at) return choice;
  const effects = choice.effects.map((e) =>
    e.place === choice.at ? { ...e, place: at } : e,
  );
  return { ...choice, at, effects };
}
function choiceFeasible(
  world,
  pack,
  authored,
  actor,
  mode = null,
  turn = world.turn,
  offered = null,
  { allowFullHands = false, checkReceipt = turn < world.turn } = {},
) {
  const atTurn = turn === world.turn ? world : { ...world, turn };
  const state = packState(world, pack.id);
  const choice = located(world, authored);
  if (
    !state ||
    choice.archived ||
    (choice.humanOnly && !controlledByHuman(world, actor)) ||
    // A repeating give fires again once its output is used up (rules 95).
    (owns(state.receipts, choice.id) && !choice.repeats) ||
    (checkReceipt &&
      choice.effects.length > 0 &&
      Object.values(state.receipts).includes(world.turn)) ||
    (choice.on ?? null) !== mode ||
    (choice.for !== undefined && choice.for !== actor) ||
    (pack.release &&
      state.scope !== "full" &&
      !pack.release.choices.includes(choice.id)) ||
    // A hold choice follows its item wherever its holder stands.
    (mode !== "hold" && world.actors[actor]?.place !== choice.at) ||
    !entityActive(atTurn, choice.at) ||
    !entityActive(atTurn, choice.subject) ||
    !conditionsMet(atTurn, pack.id, choice.requires, actor)
  )
    return false;
  const subject = choice.subject;
  const atCorpse =
    mode === "give" &&
    world.actors[subject]?.fate?.state === "shade" &&
    burialPlace(world, subject) === choice.at;
  if (world.actors[subject] && world.actors[subject].place !== choice.at && !atCorpse)
    return false;
  if (
    world.items[subject] &&
    ![actor, choice.at].includes(world.items[subject].holder)
  )
    return false;
  if (choice.effects.some(({ kind }) => kind === "give_item")) {
    const presents = choice.effects.filter(({ kind }) => kind === "give_item");
    if (
      presents.some(({ item }) => !entityActive(atTurn, item)) ||
      (!allowFullHands &&
        !hasSpaceForItems(world, actor, presents.map(({ item }) => item)))
    )
      return false;
  }
  return choice.effects.every((e) =>
    e.kind === "choose"
      ? !owns(state.choices, e.key)
      : e.kind === "place_item"
        ? (e.place === choice.at || (mode === "give" && e.holder === subject)) && Boolean(
            choiceInput(world, e.item, offered, (id) =>
              world.items[id]?.holder === actor && !usedUp(world, id),
            ),
          )
        : e.kind === "fetch_item"
          ? world.items[e.item]?.holder === e.from && entityActive(atTurn, e.item)
          : e.kind === "drop_item"
            ? (!isWineStock(e.item) || wineProductionReady(world)) &&
              ((usedUp(world, e.item) && !gone(world, e.item)) || restsAtSource(world, e.item))
            : true,
  );
}
// A hidden thing can rest in any place the world holds, near or far, except
// the room its finder stands in. The pick is a stable hash of the choice,
// traveler and turn over the sorted places, so each world hides it in its own
// spot and every replay of that world agrees.
function hidingPlace(world, choice, actor, placeIds) {
  const here = world.actors[actor].place;
  const places = placeIds
    .filter((id) => id !== here && entityActive(world, id))
    .sort();
  if (!places.length) return choice.at;
  let hash = 2166136261;
  for (const ch of `${choice.id}:${actor}:${world.turn}`)
    hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619) >>> 0;
  return places[hash % places.length];
}
// Choices marked "on": "meet" are never offered. They apply the first time
// their traveler shares a room with the choice's subject.
export function applyMeetingChoices(world, actor, placeIds) {
  const applied = [];
  for (const pack of packDefinitions)
    for (const c of pack.choices || []) {
      if (c.on !== "meet" || !choiceFeasible(world, pack, c, actor, "meet"))
        continue;
      // Pack receipts keep one choice per turn; a meeting that coincides with
      // another choice waits for the traveler's next play in the room.
      if (
        Object.values(packState(world, pack.id).receipts).includes(world.turn)
      )
        continue;
      applied.push(
        applyPackChoice(
          world,
          { packId: pack.id, choiceId: c.id, actor },
          { mode: "meet", placeIds },
        ),
      );
    }
  return applied;
}
// The things a choice needs its actor to hold, slot by slot: one item, or
// the alternatives of an `any` (rules 95).
export const heldSlots = (requires = []) =>
  requires
    .map((r) =>
      r.kind === "any"
        ? r.conditions.filter((c) => c.kind === "holding" && c.role === "actor")
        : r.kind === "holding" && r.role === "actor"
          ? [r]
          : [],
    )
    .filter((slot) => slot.length)
    .map((slot) => slot.map((r) => r.item));
// A gift or offering can commit an authored action using the piece played.
function packItemChoice(world, action, mode, turn) {
  if (world.items[action.item]?.holder !== action.actor) return null;
  for (const pack of packDefinitions)
    for (const c of pack.choices || [])
      if (
        c.on === mode && (action.kind !== "trade" || c.trade) &&
        (mode === "drop" || c.subject === action.target) &&
        heldSlots(c.requires).some((slot) =>
          slot.some((id) => itemTypeMatches(id, action.item)),
        ) &&
        choiceFeasible(world, pack, c, action.actor, mode, turn, action.item)
      )
        return { packId: pack.id, choiceId: c.id, actor: action.actor, item: action.item };
  return null;
}
export function packGiveChoice(world, action, { turn = world.turn } = {}) {
  return packItemChoice(world, action, "give", turn);
}
export function packDropChoice(world, action, { turn = world.turn } = {}) {
  return packItemChoice(world, action, "drop", turn);
}
// The repeating give through which a resident makes a thing (rules 95).
export const makerChoice = (subject, item) =>
  packDefinitions
    .flatMap((pack) => pack.choices || [])
    .find(
      (c) =>
        c.repeats &&
        c.subject === subject &&
        c.effects.some((e) => e.kind === "drop_item" && e.item === item),
    ) ?? null;
// Choices marked "on": "hold" commit once their item's holder is the
// traveler the choice is for, by any route: a take, a gift, a trade, or an
// item already held before the choice existed. Each runs after a play, so a
// want to hold the item is met first. They are never offered as cards.
export function applyHoldChoices(world) {
  const applied = [];
  for (const pack of packDefinitions)
    for (const c of pack.choices || []) {
      const actor = world.items[c.subject]?.holder;
      if (
        c.on !== "hold" ||
        !world.actors[actor] ||
        !choiceFeasible(world, pack, c, actor, "hold") ||
        Object.values(packState(world, pack.id).receipts).includes(world.turn)
      )
        continue;
      const action = { packId: pack.id, choiceId: c.id, actor };
      applyPackChoice(world, action, { mode: "hold" });
      applied.push({ ...action, item: c.subject, text: choiceText(c, actor) });
    }
  return applied;
}
// Choices marked "on": "wait" are what a human traveler notices by Waiting
// at their place. One feasible sign commits per Wait; the
// run seed and the signs already seen pick which, so each run has its order.
export function packWaitChoice(world, actor, { checkReceipt = false } = {}) {
  if (!controlledByHuman(world, actor)) return null;
  const signs = packDefinitions.flatMap((pack) =>
    (pack.choices || [])
      .filter((c) => choiceFeasible(world, pack, c, actor, "wait", world.turn, null, { checkReceipt }))
      .map((c) => ({ packId: pack.id, choiceId: c.id, actor })),
  );
  if (!signs.length) return null;
  const place = world.actors[actor].place,
    seen = Object.keys(packState(world, signs[0].packId).receipts).length;
  let hash = 2166136261;
  for (const ch of `${world.run?.seed ?? 0}:${place}:${seen}`)
    hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619) >>> 0;
  return signs[hash % signs.length];
}
// Choices marked "on": "depart" commit when their subject, a resident, takes
// a way out of the pack from the choice's place; their flag then hides the
// resident through its own requires. It has left the world for good.
function departure(world, actor, to) {
  const pack = packOf(actor);
  if (controlledByHuman(world, actor) || packPlaces[to]?.packId === pack?.id)
    return null;
  const c = (pack?.choices || []).find(
    (c) =>
      c.subject === actor && choiceFeasible(world, pack, c, actor, "depart"),
  );
  return c ? { packId: pack.id, choiceId: c.id, actor } : null;
}
// A resident that left keeps its record, hidden by its own requires.
export const departed = (pack, state, id) =>
  choicesBy(pack, "depart", id).some((c) => owns(state.receipts, c.id));
export const spentByChoice = (world, id) =>
  packDefinitions.some((pack) =>
    choicesBy(pack, "retire_item", id).some((c) => owns(packState(world, pack.id)?.receipts, c.id)),
  );
const lootSets = new WeakMap();
const lootItems = (pack) => {
  if (!lootSets.has(pack))
    lootSets.set(pack, new Set(Object.values(pack.lootTables ?? {}).flatMap((table) =>
      table.entries.flatMap((e) =>
        typeof e.item === "string" ? itemCopies(e.item)
        : typeof e.tag === "string" ? Object.keys(packThings).filter((id) => packThings[id].tags?.includes(e.tag))
        : []))));
  return lootSets.get(pack);
};
export function neverBack(world, id) {
  if (gone(world, id)) return true;
  if (world.actors?.[id]) {
    const pack = packOf(id),
      state = pack && packState(world, pack.id);
    return Boolean(state && departed(pack, state, id));
  }
  const thing = packThings[id];
  if (!thing || !usedUp(world, id)) return false;
  if (Object.values(world.wilderness?.finds ?? {}).some((kept) => kept?.includes?.(id))) return false;
  if (packDefinitions.some((pack) => lootItems(pack).has(id))) return false;
  if (thing.locked) return neverBack(world, thing.locked.by);
  if (thing.home && !thing.startsUsed) return false;
  return !packDefinitions.some((pack) =>
    choicesBy(pack, "drop_item", id).some(
      (c) => !c.archived && (c.repeats || !owns(packState(world, pack.id)?.receipts, c.id)),
    ),
  );
}
// One receipt per turn: a departure waits while this turn already has one.
export const departureWaits = (world, actor, to) =>
  !!departure(world, actor, to) &&
  Object.values(packState(world, packOf(actor).id).receipts).includes(
    world.turn,
  );
// What the leaver carried stays behind where it stood.
export function applyDeparture(world, actor, to) {
  const leaving = departure(world, actor, to);
  if (!leaving) return;
  applyPackChoice(world, leaving, { mode: "depart" });
  for (const item of Object.values(world.items))
    if (item.holder === actor) item.holder = world.actors[actor].place;
}
export function recapLines(world, pack, choice) {
  const { answers, lines = {} } = choice.recap;
  const receipts = packState(world, pack.id).receipts;
  const answer = answers.find((id) => owns(receipts, id));
  if (!answer) return [];
  const after = Object.keys(lines)
    .filter((id) => !answers.includes(id) && owns(receipts, id))
    .sort((a, b) => receipts[a] - receipts[b]);
  return [answer, ...after].map((id) => [id,
    lines[id] ?? recordedChoiceLine(world, pack, pack.choices.find((c) => c.id === id))]);
}
function encounterRecap(world, pack, choice, actor) {
  const told = recapLines(world, pack, choice);
  return told.length ? told.map(([, line]) => line).join(" ") : choiceText(choice, actor);
}
// A Talk choice linked to an authored topic waits for that topic to be spoken.
// Other Talk choices are the action itself. Neither is offered as a card.
export function packTalkChoice(world, action, { turn = world.turn, topicId } = {}) {
  if (!controlledByHuman(world, action.actor)) return null;
  const delivered = topicId === undefined && relayDeliveryReply(world, action);
  if (delivered) return delivered;
  const atTurn = turn === world.turn ? world : { ...world, turn };
  let response = null,
    fullHands = null,
    recap = null;
  for (const pack of packDefinitions)
    for (const c of pack.choices || []) {
      if (c.on !== "talk" || c.subject !== action.target) continue;
      const receipts = packState(world, pack.id)?.receipts;
      if (c.recap && (owns(receipts, c.id) || c.recap.answers.some((id) => owns(receipts, id)))) {
        if (
          topicId === undefined &&
          !recap &&
          choiceFeasible(atTurn, pack, { ...c, repeats: true }, action.actor, "talk")
        )
          recap = { pack, choice: c };
        continue;
      }
      if (!choiceFeasible(atTurn, pack, c, action.actor, "talk")) {
        if (
          topicId === undefined &&
          !fullHands &&
          c.fullHandsText &&
          choiceFeasible(atTurn, pack, c, action.actor, "talk", turn, null, {
            allowFullHands: true,
          })
        )
          fullHands = { replyText: c.fullHandsText };
        continue;
      }
      const choice = { packId: pack.id, choiceId: c.id, actor: action.actor };
      const topics = (pack.topics || []).filter((t) => t.choiceId === c.id);
      if (topics.length || topicId !== undefined) {
        const topic = topics.find((t) =>
          (topicId === undefined || t.id === topicId) &&
          conditionsMet(atTurn, pack.id, t.requires, action.actor),
        );
        if (!topic) continue;
        choice.topicId = topic.id;
      }
      if (c.effects.length) return choice;
      response ??= choice;
    }
  const text = recap && encounterRecap(atTurn, recap.pack, recap.choice, action.actor);
  const heard = () => (world.log || []).some((e) => e.verb === "talk" &&
    e.actorId === action.actor && e.targetId === action.target && e.text === text);
  if (text && !fullHands && !(response && heard())) return { replyText: text, recap: true };
  return response ?? fullHands;
}
function relayDeliveryReply(world, { actor, target }) {
  const here = world.actors[actor]?.place;
  if (world.actors[target]?.place !== here) return null;
  for (const { id, packId, relay, delivery } of relayedTopics) {
    if (delivery.subject !== target || delivery.at !== here) continue;
    const turn = world.packs[packId]?.receipts?.[delivery.id];
    const heard = world.knowledge?.known?.[target]?.[id];
    if (!heard?.teller || heard.learnedTurn !== turn || heard.teller === actor ||
      !world.knowledge.known[actor]?.[id]) continue;
    const names = { actor: nameOf(actor), teller: nameOf(heard.teller) };
    const text = relay.reply.replace(/\{(actor|teller)\}/gu, (_, key) => names[key]);
    if (!(world.log || []).some((e) => e.verb === "talk" && e.actorId === actor &&
      e.targetId === target && e.text === text)) return { replyText: text };
  }
  return null;
}
export function applyPackChoice(
  world,
  action,
  { mode = null, placeIds = [], turn = world.turn } = {},
) {
  const pack = packDefinition(action.packId),
    authored = pack?.choices?.find((c) => c.id === action.choiceId),
    choice = authored && located(world, authored);
  const offered = mode === "give" ? action.item : null;
  if (
    !choice ||
    !choiceFeasible(world, pack, choice, action.actor, mode, turn, offered, {
      checkReceipt: true,
    })
  )
    throw new Error("That choice is no longer available.");
  if (!choice.effects.length) return choice;
  const state = packState(world, pack.id);
  const note = (id) => {
    world.items[id].history.push(
      choiceText(choice, action.actor).slice(0, 400),
    );
    world.items[id].history = world.items[id].history.slice(-12);
  };
  for (const e of choice.effects) {
    // An alternative a set slot did not use stays where it is. Only the
    // actor's own things or things lying at the place are used, never what
    // another person holds (rules 98).
    // A homed thing goes straight back to its home, or where it started
    // while its home is out of reach, unless the use is marked for good.
    if (e.kind === "retire_item") {
      const id = choiceInput(world, e.item, offered, (id) =>
        world.items[id] && !usedUp(world, id) &&
        [action.actor, choice.at].includes(rootOf(world, id)),
      );
      if (!id) continue;
      const thing = packThings[id];
      if (!thing || e.forGood) {
        useUpForGood(world, id, restForGood(id));
      } else {
        useUp(world, id, thing.holder);
        if (!e.consume && thing.home && !thing.locked && !isWineStock(id)) {
          bringBack(
            world,
            id,
            e.waitAtHome
              ? thing.home
              : entityActive(world, thing.home)
                ? returnPlace(world, id)
                : thing.holder,
          );
          if (!e.waitAtHome && !entityEnabled(world, id))
            useUp(world, id, thing.holder);
        }
      }
    }
    // The subject sets a used-up thing down at the choice's place.
    if (e.kind === "drop_item") {
      bringBack(world, e.item, choice.at);
      note(e.item);
    }
    if (e.kind === "give_item") {
      world.items[e.item].holder = action.actor;
      note(e.item);
    }
    if (e.kind === "hide_item") {
      world.items[e.item].holder = hidingPlace(
        world,
        choice,
        action.actor,
        placeIds,
      );
      note(e.item);
      // The one who hid it wants it back, and says so in Talk; the traveler
      // is handed nothing (#2605).
      if (world.actors[choice.subject])
        setWant(
          world.actors[choice.subject],
          newWant("item", e.item, world.turn),
        );
    }
    if (e.kind === "request_item")
      setWant(world.actors[choice.subject], e.finish
        ? { ...newWant("place", choice.at, world.turn), step: { verb: "lay", items: [e.item], finish: e.finish } }
        : newWant("item", e.item, world.turn));
    // A cosmetic upgrade is one-way: it joins the traveler's set and stays.
    if (e.kind === "upgrade") {
      const traveler = world.actors[action.actor];
      traveler.upgrades = [
        ...new Set([...(traveler.upgrades || []), e.upgrade]),
      ].sort();
    }
    // A meeting raises the subject's trust in the traveler, never lowers it.
    if (e.kind === "trust") {
      const trust = world.actors[e.of ?? choice.subject]?.trust;
      if (trust)
        trust[action.actor] = Math.max(
          trust[action.actor] || 0,
          Math.min(3, e.level),
        );
    }
    if (e.kind === "choose") state.choices[e.key] = e.value;
    if (e.kind === "set_flag") state.flags[e.key] = e.value;
    if (e.kind === "bury" && world.actors[e.actor] && world.actors[e.actor].fate?.state !== "grave") {
      for (const item of Object.values(world.items || {}))
        if (item.holder === e.actor) item.holder = choice.at;
      if (world.actors[e.actor].heldItem !== undefined) world.actors[e.actor].heldItem = null;
      world.actors[e.actor].fate = { turn: world.turn,
        ...world.actors[e.actor].fate, state: "grave", place: choice.at, buriedAt: world.turn };
      bindSoul(world, e.actor);
      world.actors[e.actor].place = restingPlace(world, e.actor, choice.at);
    }
    if (e.kind === "make_peace") makePeace(world, pack.id, e.factions);
    if (e.kind.startsWith("mythic_")) applyMythicEffect(world, e);
    if (e.kind === "fetch_item") {
      world.items[e.item].holder = choice.at;
      note(e.item);
    }
    if (e.kind === "place_item") {
      const id = choiceInput(world, e.item, offered,
        (id) => world.items[id]?.holder === action.actor && !usedUp(world, id));
      if (!id) continue;
      world.items[id].holder = e.holder ?? e.place;
      note(id);
    }
  }
  state.receipts[choice.id] = world.turn;
  recordRecital(world, pack, choice.id, action.actor);
  return choice;
}
export function committedChoiceText(world, pack, choice) {
  if (choice.summary) return choice.summary;
  const turn = world.packs[pack.id].receipts?.[choice.id];
  const actor =
    world.log?.find(
      (entry) => entry.packId === pack.id && entry.choiceId === choice.id,
    )?.actorId ||
    world.packs[pack.id].recitals?.[choice.id]?.actor ||
    world.log?.find(
      (entry) =>
        entry.kind === "action" &&
        !entry.generated &&
        entry.turn === turn &&
        entry.actorId &&
        [entry.locationId, entry.fromLocationId].includes(choice.at),
    )?.actorId ||
    null;
  return choiceText(choice, actor);
}
export function recordedChoiceLine(world, pack, choice) {
  const said = committedChoiceText(world, pack, choice);
  return said.match(/^.*?[.!?]["'’”]?(?=\s|$)/u)?.[0] ?? said;
}

export function packFacts(world, id, known = () => true) {
  const e = packEntity(id);
  if (!e) return [];
  const pack = packDefinition(e.packId),
    state = packState(world, e.packId);
  if (!state) return [];
  return (pack.choices || [])
    .filter(
      (c) =>
        owns(state.receipts, c.id) &&
        (c.subject === id ||
          (c.at === id && c.on !== "hold") ||
          e.records?.includes(c.id) ||
          c.effects.some((effect) => effect.item === id)) &&
        known(pack, c),
    )
    .sort((a, b) => state.receipts[a.id] - state.receipts[b.id])
    .slice(-3)
    .map((c) => committedChoiceText(world, pack, c).slice(0, 240));
}
// A place with its own narrator voice hears how many plain discoveries (a
// choice that only records a flag) its pack has seen, so the rules, not the
// model, decide how far its reasons have worn.
export function packNarration(world, id) {
  const e = packEntity(id);
  if (!e) return [];
  const pack = packDefinition(e.packId),
    state = packState(world, e.packId);
  if (!state || pack.places?.[id]?.voice === undefined) return [];
  const discoveries = (pack.choices || []).filter((c) =>
    c.effects.length && c.effects.every((effect) => effect.kind === "set_flag"),
  );
  if (!discoveries.length) return [];
  const count = discoveries.filter((c) => owns(state.receipts, c.id)).length;
  return [`Discoveries recorded so far: ${count}.`];
}
export function packSceneFacts(world, location, known = () => true) {
  const e = packEntity(location);
  if (!e) return [];
  const pack = packDefinition(e.packId),
    state = packState(world, e.packId);
  if (!state) return [];
  const committed = (pack.choices || []).filter((c) =>
    owns(state.receipts, c.id),
  );
  const historyKeys = new Set(
    (pack.continuity?.groups || []).map((g) => g.key),
  );
  // The chosen account is world canon, not a new disclosure by an NPC.
  // Keep it even after many inquiries, while local outcomes stay local.
  const canon = committed.filter((c) =>
    c.effects.some(
      (effect) => effect.kind === "choose" && historyKeys.has(effect.key),
    ),
  );
  const local = committed
    // A hold choice happens wherever its holder stands, not at its `at`.
    .filter((c) => c.at === location && c.on !== "hold" &&
      !canon.includes(c) && known(pack, c))
    .sort((a, b) => state.receipts[a.id] - state.receipts[b.id])
    .slice(-2);
  return [
    ...canon.filter((c) => known(pack, c)).map(
      (c) => `Established account: ${committedChoiceText(world, pack, c)}`,
    ),
    ...local.map((c) => committedChoiceText(world, pack, c)),
  ].map((text) => text.slice(0, 240));
}
// True when a thing's own conditions name where it rests.
const restGated = (requires = [], id) =>
  requires.some((c) =>
    c.kind === "item_at"
      ? c.item === id
      : restGated(c.conditions || (c.condition ? [c.condition] : []), id),
  );
export function validatePackStates(world) {
  return !packStatesFault(world);
}

function isProgressionRequirement(condition) {
  if (condition.kind === "not")
    return isProgressionRequirement(condition.condition);
  if (condition.kind === "any")
    return condition.conditions.every(isProgressionRequirement);
  if (condition.kind === "receipt" && condition.within !== undefined)
    return false;
  return ["choice", "choice_unset", "flag", "receipt"].includes(condition.kind);
}

export function progressionRequirementsMet(world, packId, requires = []) {
  return conditionsMet(
    world,
    packId,
    requires.filter(isProgressionRequirement),
  );
}

export function packStatesFault(world) {
  if (
    !record(world.packs) ||
    Object.keys(world.packs).sort().join() !==
      packDefinitions
        .map((p) => p.id)
        .sort()
        .join()
  )
    return "packs";
  for (const pack of packDefinitions) {
    if (!pack.choices) continue;
    const state = world.packs[pack.id];
    if (
      !record(state) ||
      !validRecitals(world, pack) ||
      !validSpecials(world, pack) ||
      state.revision !== pack.revision ||
      !["opening", "full"].includes(state.scope) ||
      Object.keys(state).sort().join() !==
        [
          "revision",
          "sounds",
          "choices",
          "flags",
          "receipts",
          "met",
          "scope",
          ...(pack.recital ? ["recitals"] : []),
          ...(pack.specials && world.run ? ["specials"] : []),
          ...peaceKeys(pack),
        ]
          .sort()
          .join() ||
      ![state.choices, state.flags, state.receipts, state.met].every(record) ||
      Object.entries(state.met).some(
        ([id, turn]) =>
          !owns(pack.avatars, id) ||
          (!departed(pack, state, id) &&
            !conditionsMet(
              world,
              pack.id,
              (pack.avatars[id]?.requires || []).filter(persistentCondition),
            )) ||
          (world.opening &&
            !sharedEnabled(world) &&
            !fateAvatars.some((f) => f.id === id) &&
            world.opening.met?.[id] !== turn) ||
          !Number.isSafeInteger(turn) ||
          turn < 0 ||
          turn > world.turn,
      )
    )
      return `pack:${pack.id}:record`;
    if (
      world.opening &&
      !sharedEnabled(world) &&
      Object.keys(world.opening.met || {}).some(
        (id) =>
          owns(pack.avatars, id) &&
          !fateAvatars.some((f) => f.id === id) &&
          !owns(state.met, id),
      )
    )
      return `pack:${pack.id}:met`;
    const events = Object.entries(state.receipts).sort((a, b) => a[1] - b[1]);
    const choices = {},
      flags = {},
      receipts = {},
      seenTurns = new Set();
    const projection = {
      ...world,
      packs: {
        ...world.packs,
        [pack.id]: { ...state, choices, flags, receipts },
      },
    };
    // Custody can change after a choice; permanent progression prerequisites
    // can be checked exactly from the ordered receipts without replaying text.
    const progressionMet = (requires) =>
      progressionRequirementsMet(projection, pack.id, requires);
    for (const [id, turn] of events) {
      const c = pack.choices?.find((c) => c.id === id);
      if (
        !c?.effects.length ||
        (state.scope === "opening" &&
          pack.release &&
          !pack.release.choices.includes(id)) ||
        !Number.isSafeInteger(turn) ||
        turn < 1 ||
        turn > world.turn ||
        seenTurns.has(turn) ||
        !sectionAllows(projection, pack, c.at, conditionsMet) ||
        !sectionAllows(projection, pack, c.subject, conditionsMet) ||
        !progressionMet(c.requires) ||
        !progressionMet(pack.places[c.at].requires) ||
        !progressionMet(packEntity(c.subject)?.requires) ||
        (c.requires || []).some(
          (condition) =>
            condition.kind === "met" &&
            (!owns(state.met, condition.actor) ||
              state.met[condition.actor] >= turn),
        )
      )
        return `pack:${pack.id}:receipt:${id}`;
      seenTurns.add(turn);
      for (const effect of c.effects) {
        if (effect.kind === "choose") {
          if (owns(choices, effect.key)) return `pack:${pack.id}:choice:${id}`;
          choices[effect.key] = effect.value;
        }
        if (effect.kind === "set_flag") flags[effect.key] = effect.value;
      }
      receipts[id] = turn;
    }
    const equals = (a, b) =>
      Object.keys(a).length === Object.keys(b).length &&
      Object.entries(a).every(([k, v]) => owns(b, k) && b[k] === v);
    if (!equals(choices, state.choices) || !equals(flags, state.flags))
      return `pack:${pack.id}:flags`;
    if (!validPeace(pack, state)) return `pack:${pack.id}:peace`;
    for (const [id, actor] of Object.entries(pack.avatars))
      if (
        (world.actors[id]?.place !== actor.place ||
          world.actors[id]?.crossed !== 0 ||
          world.actors[id]?.lastTalk !== -9 ||
          owns(state.met, id)) &&
        !entityEnabled(world, id, true) &&
        !departed(pack, state, id) &&
        world.actors[id]?.fate?.state !== "grave"
      )
        return `pack:${pack.id}:actor:${id}`;
    for (const [id, item] of Object.entries(pack.items || {}))
      if (
        (world.items[id]?.holder !== item.holder ||
          (world.items[id]?.history?.length !== 0 &&
            !restGated(item.requires, id))) &&
        !entityEnabled(world, id, true) &&
        !(waitingAtHome(world, id) && world.items[id].history.length === 0) &&
        !(gone(world, id) && world.items[id]?.holder === restForGood(id)) &&
        !(item.home !== undefined && world.items[id]?.holder === item.home)
      )
        return `pack:${pack.id}:item:${id}`;
  }
  return null;
}
