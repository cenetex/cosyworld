import { withReads } from "./world/reads.mjs";
import { keepsOriginalHome } from "./world/tarot-stories.mjs";
import { rememberHelp, shareWithHolder } from "./world/holder-tarot.mjs";
import { BOARDY, connectedHumans } from "./boardyai.mjs";
import { controlledByHuman, currentActor, humanAvatarIds, sharedEnabled } from "./human-cast.mjs";
import {
  entityActive,
  crossings,
  entranceGuides,
  isFood,
  released,
  isPackActor,
  itemCopies,
  itemTypeMatches,
  neverBack,
  spentByChoice,
  packDefinition,
  packOf,
  packOn,
  packPeople,
  packThings,
  becameOf,
  followBecome,
} from "./pack-registry.mjs";
import forest from "./forest.json" with { type: "json" };
import { packDiscovered, runHash } from "./pack-rules.mjs";
import { validGlimpse } from "./glimpse.mjs";
import { authoredWant, stagedChoices, stagedWants } from "./want-talk.mjs";
import { validOffered } from "./offer-chance.mjs";
import { MAX_DWELL } from "./world/dwell.mjs";
import { elysiumResidentAnchored } from "./elysium-models.mjs";
import { knowsFact, questFactId, questTerms } from "./knowledge.mjs";
import { gainTrust } from "./world/company.mjs";
import { HEARD_FROM, heardWant, validRumours } from "./world/rumours.mjs";
import { DAYLIGHT_TURNS, LEVEL_CAP, cappedRank, levelFor, levelReady, maddened, rankOf, trackLevel } from "./level-tiers.mjs";
import { formHome, residentForm, settleForms } from "./world/forms.mjs";
import { isDoomCard, settleProphecy, tickDoom } from "./world/prophecy.mjs";
import { settleCurses } from "./world/fate-cards.mjs";
import { crownWant, heldCrown, learnHeirs, rivalCurse, rivalries } from "./world/office.mjs";
import { rootHolder } from "./world/items.mjs";
import { heirloomTable, heirloomWant } from "./world/heirloom.mjs";
import { sceneMet } from "./world/desire.mjs";
import { advanceWalks, nextStop, validWalk, walkFood } from "./world/shared-walk.mjs";
import { settleLastWalk } from "./world/last-walk.mjs";
import { homeOf, hops } from "./resident-home.mjs";
import { shieldRecord, shieldlessGuardId, unclaimedShields } from "./guard-shields.mjs";
import {
  arcanaLevel,
  recordQuestCompletion,
  levelDue,
  residentDreamTake,
  tarotsHeld,
} from "./world/arcana-record.mjs";
import {
  actorEffectiveLevel,
  grantTieredLevels,
  isKnownPlace,
  isKnownThing,
  itemLevelOf,
  pickWeightedWant,
  placeLevelOf,
  questTierOf,
} from "./world/ecosystem.mjs";
import { recalled, validRecall } from "./quest-recall.mjs";
import { isContestedTarget } from "./world/mythic-oaths.mjs";
import { ransomOf, vengeanceOf } from "./world/mythic-wrath.mjs";
import { homeAnchorOf } from "./world/mythic-odyssey.mjs";
import { shapeBeat } from "./world/story-shapes.mjs";

export const WANT_KINDS = ["item", "place", "person", "connect"];
// A want may name a verb beyond the kind's own (hold, be at, talk). State
// verbs are met when their condition holds after any play; act verbs when
// that play by the avatar resolves (Give only when accepted). A step names
// its other cards: `to` a person, `at` a place.
// No step is violent: a person step is Talk (the person want itself) or
// meet. Threaten and attack steps saved by rules 89 and earlier stay valid
// and are met as before, but none is drawn.
export const STEP_VERBS = {
  item: ["find", "give", "bring"],
  person: ["meet"],
  place: ["rest"],
};
const SAVED_STEP_VERBS = ["threaten", "attack"];

export const CONNECT_TARGET = "humans";
export const REFUSAL_LIMIT = 3;
export const STALL_TURNS = 48;
export const REST_TURNS = 3;
export const CONTENT_TURNS = 48;

export function knownActors(s, place) {
  const discovered = new Map();
  const ids = new Set([
    ...Object.keys(sharedEnabled(s) ? s.actors : s.opening?.met || s.actors),
    ...(s.controlledActors || []),
  ]);
  return [...ids].filter((id) => {
    if (place !== undefined && s.actors[id]?.place !== place) return false;
    if (isPackActor(id) && id !== BOARDY) {
      const pack = packPeople[id].packId;
      if (!discovered.has(pack)) discovered.set(pack, packDiscovered(s, pack));
      if (!discovered.get(pack) && s.packs?.[pack]?.met?.[id] === undefined) return false;
    }
    return entityActive(s, id);
  });
}
export const wantless = (id) => forest.people[id]?.wants === false;
export const travels = (id, s = null) =>
  (!isPackActor(id) && forest.people[id]?.anchored !== true) ||
  released(s, id) ||
  id === BOARDY ||
  humanAvatarIds.includes(id);

// Experience reaches each level on a rising curve: 0, 1, 3, 6, 10 ... points.
export { levelFor };
export const PLACE_FROM = "quest:place:";
const placeRank = (s, id) =>
  s.placeMet && Object.hasOwn(s.placeMet, id) ? 1 + s.placeMet[id].length : null;
export const levelOf = (s, id) =>
  s.actors[id]
    ? actorEffectiveLevel(s, id)
    : isKnownThing(id)
      ? itemLevelOf(s, id)
      : isKnownPlace(id)
        ? placeLevelOf(s, id)
        : trackLevel(placeRank(s, id) ?? 1);
// Residents bank experience while away. Their authored home stays
// fixed even when a journey or a visit changes their latest sanctuary.
export function levelHome(s, id) {
  if (humanAvatarIds.includes(id) || Object.hasOwn(s.actors[id] ?? {}, "exile")) return null;
  const home = packPeople[id]?.home ?? forest.people[id]?.home ?? null;
  if (keepsOriginalHome.has(id) && s.actors[id]?.place === home) return home;
  return formHome(s, id) ?? home;
}
const banked = (s, id) => levelReady(s.actors[id]);
export const levelReturnHome = (s, id) =>
  banked(s, id) && levelHome(s, id) ? levelHome(s, id) : null;
export function finishResidentDream(s, id, log = null) {
  const a = s.actors?.[id], home = levelHome(s, id);
  if (
    !a || !home || !banked(s, id) || a.place !== home || a.fate ||
    !entityActive(s, id) || !entityActive(s, home)
  )
    return null;
  const rank = cappedRank(a.xp);
  const taken = residentDreamTake(s, id, rank, runHash);
  a.level = rank;
  if (taken) log?.({ kind: "dream", id, place: home, taken });
  return taken;
}
export function settleHomeLevels(s, exits, reach, log = null) {
  for (const id of Object.keys(s.actors)) {
    const a = s.actors[id], home = levelHome(s, id);
    if (
      !home || !banked(s, id) || a.place !== home || a.fate ||
      !entityActive(s, id) || !entityActive(s, home)
    )
      continue;
    finishResidentDream(s, id, log);
  }
  settleForms(s, (a, id) => setWant(a, stagedNext(s, id)));
  settleProphecy(s, { level: levelOf, rank: (key) => mixed(runHash(s, key)), home: (w, id) => homeOf(id, w) });
  settleLastWalk(s, levelOf, exits);
  settleCurses(s, levelOf, reach);
}
export const rankXp = (r) => (r * (r - 1)) / 2;
export const startXp = (id) =>
  rankXp(rankOf(isPackActor(id) ? packPeople[id].startLevel || 1 : 1));

export const wantOf = (s, id) => s.actors[id]?.want ?? null;
// Quest identity keeps the authored target. Fulfillment can use equivalent items outside light-specific wants.
const tagged = new Map();
export const taggedItems = (tag) => {
  if (!tagged.has(tag))
    tagged.set(tag, Object.keys(packThings).filter((id) => packThings[id].tags?.includes(tag)).sort());
  return tagged.get(tag);
};
export const wantedItems = (want) =>
  want?.kind !== "item"
    ? []
    : want.lit !== undefined
      ? [want.target]
      : want.tag
        ? [...new Set([...itemCopies(want.target), ...taggedItems(want.tag)])]
        : itemCopies(want.target);
export const matchesWantedItem = (want, item) =>
  want?.kind === "item" &&
  (want.lit === undefined
    ? itemTypeMatches(want.target, item) || Boolean(want.tag && packThings[item]?.tags?.includes(want.tag))
    : want.target === item);
export const matchesMeal = (want, item) =>
  matchesWantedItem(want, item) || walkFood(want, item);
export { questTerms };
export const sameQuest = (left, right) =>
  questTerms(left) === questTerms(right);
export const wantKey = (id, want) =>
  `${id}:${want.kind}:${want.target}:${want.since}:${want.quest?.left ?? ""}:${questTerms(want)}`;
export const MAX_HELD = 3;
export const heldOf = (a) => (a?.want ? [a.want, ...(a.under || [])] : []);
export const LISTENER_FROM = "quest:listener:";
const fetching = (w) => w.from?.startsWith(LISTENER_FROM) === true;
export const slotsUsed = (a) => {
  const held = heldOf(a);
  const fetches = held.filter(fetching).length;
  if (maddened(a)) return MAX_HELD;
  return held.length - fetches + (fetches ? 1 : 0) + tarotsHeld(a);
};
export const questsOf = (s, id) => heldOf(s.actors[id]);
export const closedKey = questTerms;
// A met want with nothing to follow leaves its resident content: no want
// until it next rests (a resident's day, a Sleep). Any want it takes ends
// that.
export const contentOf = (s, id) =>
  Boolean(s.actors[id]?.content && !s.actors[id].want);
export function asideWant(s, id) {
  const a = s.actors[id];
  if (!a?.want || !a.gaveUp || humanAvatarIds.includes(id)) return null;
  const entry = stagedWants(s, id).find(({ open, want }) => open && followBecome(s, want).target === a.gaveUp.target);
  const story = entry && heldWant(s, entry.want);
  return story && !sameQuest(story, a.want) && validTarget(s, story.kind, story.target) &&
    !lostOf(s, story) && !questMet(s, id, story, null, null) ? story : null;
}
export function setWant(a, want) {
  a.want = want ?? null;
  if (a.want) delete a.content;
  return a.want;
}
export function holdQuest(s, actor, want, from) {
  const a = s.actors[actor];
  if (!a || maddened(a)) return null;
  const choice = from?.startsWith(LISTENER_FROM) === true;
  const fetches = heldOf(a).filter(fetching).length;
  if (choice && fetches >= 3) return null;
  if (choice && !fetches)
    while (slotsUsed(a) >= MAX_HELD && heldOf(a).some((w) => !fetching(w)))
      releaseQuest(
        a,
        heldOf(a).findLast((w) => !fetching(w) && w.from !== DREAM_FROM) ??
          heldOf(a).findLast((w) => !fetching(w)),
      );
  if (slotsUsed(a) >= MAX_HELD && !(choice && fetches)) return null;
  if (a.want) a.under = [a.want, ...(a.under || [])];
  a.want = { ...want, ...(from ? { from } : {}) };
  delete a.content;
  return a.want;
}
export function releaseQuest(a, want) {
  const held = heldOf(a).filter((w) => w !== want);
  a.want = held[0] ?? null;
  if (held.length > 1) a.under = held.slice(1);
  else delete a.under;
}
export const MAX_CLOSED = 64;
export function closeQuest(a, want, turn) {
  if (!want.from) return;
  const closed = { ...a.closed };
  if (!(want.from in closed) && Object.keys(closed).length >= MAX_CLOSED) {
    const [oldest] = Object.entries(closed).sort(
      ([ka, [ta]], [kb, [tb]]) => ta - tb || (ka < kb ? -1 : 1),
    );
    delete closed[oldest[0]];
  }
  closed[want.from] = [turn, closedKey(want)];
  a.closed = closed;
}
export const closedBy = (a, from, want) =>
  a.closed?.[from]?.[1] === closedKey(want);
export const closedAny = (a, want) =>
  Object.values(a.closed || {}).some(([, terms]) => terms === closedKey(want));
export function dropQuest(s, actor, index = 0) {
  const a = s.actors[actor],
    want = heldOf(a)[index];
  if (!want) return;
  a.gaveUp = { target: want.target, turn: s.turn };
  closeQuest(a, want, s.turn);
  releaseQuest(a, want);
}
export const restStep = (s, actor, api) => ({
  ...newWant(
    "place",
    [s.actors[actor].sanctuary, api.home(actor), ...api.sanctuaries].find(
      (p) =>
        p &&
        (api.restsAt?.(actor, p) ?? api.sanctuaries.includes(p)) &&
        (api.active?.(p) ?? true),
    ),
    s.turn,
  ),
  step: { verb: "rest" },
});
export const DREAM_FROM = "quest:dream";
export function sleepQuest(s, actor, api) {
  const a = s.actors[actor],
    home = api.home(actor);
  if (!a || !home || heldOf(a).some((w) => w.from === DREAM_FROM)) return null;
  return holdQuest(
    s,
    actor,
    { ...newWant("place", home, s.turn), step: { verb: "rest" } },
    DREAM_FROM,
  );
}
export function wake(s, actor, api) {
  const a = s.actors[actor];
  if (api.sanctuaries.includes(a.place)) a.sanctuary = a.place;
  if (!humanAvatarIds.includes(actor)) {
    a.level ??= cappedRank(a.xp);
    return null;
  }
  if (api.home(actor) !== a.place) return null;
  if (levelDue(s, actor)) (a.arcana ??= { proved: [], did: [] }).dreamt = true;
  const w = heldOf(a).find(
    (q) =>
      q.from === DREAM_FROM && q.step?.verb === "rest" && q.target === a.place,
  );
  if (w) commitMet(s, actor, api, [], w);
  const id = (w || a.arcana?.dreamt) && api.dreamCard?.(actor);
  if (!id) return null;
  a.glimpse = {
    level: Math.min(LEVEL_CAP, arcanaLevel(s, actor) + 2),
    kind: "arcanum",
    id,
    at: a.place,
  };
  return "glimpse";
}
export const newWant = (kind, target, turn) => ({
  kind,
  target,
  since: turn,
  refusals: 0,
});
const validTarget = (s, kind, target) =>
  kind === "item"
    ? Object.hasOwn(s.items, target)
    : kind === "person"
      ? Object.hasOwn(s.actors, becameOf(s, target))
      : kind === "connect"
        ? target === CONNECT_TARGET
        : true;
const copyCanReturn = (s, expected, copies) =>
  copies.some(
    (id) => id !== expected && Object.hasOwn(s.items, id) && !neverBack(s, id),
  );
export function lostOf(s, w) {
  if (!w) return undefined;
  return [
    copyCanReturn(s, w.target, wantedItems(w)) ? undefined : w.target,
    w.step?.to,
    w.step?.with,
    w.step?.at,
    ...(w.step?.items || []).filter(
      (id) =>
        !(w.step.finish && spentByChoice(s, id)) &&
        !copyCanReturn(s, id, layItemCopies(w, id)),
    ),
  ].find((id) => typeof id === "string" && neverBack(s, id));
}

const heldWant = (s, authored) => {
  const w = followBecome(s, authored);
  return {
    ...newWant(w.kind, w.target, s.turn),
    ...(w.kind === "item" && typeof w.lit === "boolean" ? { lit: w.lit } : {}),
    ...(w.step ? { step: { ...w.step } } : {}),
  };
};

function followOn(s, id, met) {
  const first = forest.people[id]?.want;
  if (!first?.then || questTerms(heldWant(s, first)) !== questTerms(met) ||
    s.crossings[first.then.before]?.discovered) return null;
  const want = heldWant(s, first.then);
  return validTarget(s, want.kind, want.target) && !lostOf(s, want) &&
    !questMet(s, id, want, null, null) ? want : null;
}

// A resident's staged wants (rules 133): of the entries of its `wants` list
// that can be taken now, the one with the lowest seeded hash of (resident,
// entry, day); the authored order only breaks a tie. Eligible means `when`
// holds in the world, the target is in this world, the want is not already
// met where the resident stands, and it is not the want just met or given up
// (`previous`). Nothing is saved: the pick is a function of the world and the
// run seed, and stays the same through the day. Null when none is eligible,
// and for a resident with no `wants` list.
// FNV keeps the order of two near strings from one day to the next, so the
// hash is mixed once more (murmur3's finalizer) before entries are compared.
const mixed = (h) => {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
};
export const stagedOrder = (a, b) => a.rank - b.rank || a.index - b.index;
export function shieldlessWant(s, id) {
  if (id !== shieldlessGuardId || !s.actors[id]) return null;
  const here = s.actors[id].place;
  const open = unclaimedShields(s)
    .map((f) => ({ f, at: placeOfItem(s, f.shield) }))
    .filter(({ at }) => entityActive(s, at))
    .sort((a, b) => hops(here, a.at) - hops(here, b.at) || a.f.shield.localeCompare(b.f.shield));
  return open.length ? newWant("item", open[0].f.shield, s.turn) : null;
}
export const stagedNext = (s, id, previous = null) =>
  withReads(() => readStagedNext(s, id, previous));
function readStagedNext(s, id, previous) {
  const shield = shieldlessWant(s, id);
  if (shield) return shield;
  const crown = crownWant(s, id) ?? heirloomWant(s, id);
  const fallback = crown && !(previous && questTerms(crown) === questTerms(previous)) &&
    !questMet(s, id, crown, null, null) ? crown : null;
  if (!packPeople[id]?.wants && !residentForm(s, id)?.want) return fallback;
  const day = Math.floor(s.turn / (2 * DAYLIGHT_TURNS));
  const entries = stagedChoices(s, id)
    .filter(
      ({ open, want }) =>
        open &&
        (!want.minTrust ||
          Object.entries(s.actors[id].trust || {}).some(
            ([who, trust]) => trust >= want.minTrust && controlledByHuman(s, who),
          )) &&
        validTarget(s, want.kind, want.target) &&
        !lostOf(s, want) &&
        !(previous && questTerms(heldWant(s, want)) === questTerms(previous)) &&
        !questMet(s, id, heldWant(s, want), null, null),
    )
    .map((entry) => ({
      ...entry,
      rank: packPeople[id]?.wantsInOrder ? entry.index : mixed(runHash(s, `staged:${id}:${entry.index}:${day}`)),
    }))
    .sort(stagedOrder);
  return entries.length ? heldWant(s, entries[0].want) : fallback;
}

export function installWants(s) {
  for (const [id, a] of Object.entries(s.actors)) {
    if (wantless(id)) a.want = null;
    else if (!("want" in a)) {
      // A player has no authored want: it takes its quests by a tap. A
      // resident with staged wants takes one of them, else its authored want.
      const w = humanAvatarIds.includes(id) ? null : authoredWant(id);
      a.want = humanAvatarIds.includes(id)
        ? null
        : (stagedNext(s, id) ??
          (w && validTarget(s, w.kind, w.target) && !lostOf(s, w)
            ? heldWant(s, w)
            : null));
    }
    a.xp ??= startXp(id);
    delete a.halfwayIssued;
    if (a.glimpse !== undefined && !validGlimpse(a.glimpse)) delete a.glimpse;
    if (humanAvatarIds.includes(id) && heldOf(a).some((w) => w.quest)) {
      const kept = heldOf(a).filter((w) => !w.quest);
      a.want = kept[0] ?? null;
      if (kept.length > 1) a.under = kept.slice(1);
      else delete a.under;
    }
    while (heldOf(a).length && slotsUsed(a) > MAX_HELD)
      releaseQuest(a, heldOf(a).at(-1));
    a.visited ??= [a.place];
    a.talked ??= [];
  }
}

// Candidates: obtainable held items worth more than the least valuable
// carried item, unvisited places, and people the actor has not talked with. An item nobody would
// part with stays out of the near pool, so an empty-handed avatar's curiosity
// can run dry and start over instead of circling a hoard (#1781). `api` supplies world reads owned by world.mjs.
// With `wide`, nothing near is left, so anyone known and anything they hold
// counts, seen or not and wherever they are: a want may be a mystery a while.
// A resident's pursuit needs a way there, so it keeps to the known.
export const wantCandidates = (s, actor, api, previous = null, wide = false, anywhere = false) =>
  withReads(() => readWantCandidates(s, actor, api, previous, wide, anywhere));
function readWantCandidates(s, actor, api, previous, wide, anywhere) {
  const a = s.actors[actor];
  const carried = api.carried(actor);
  // Something valued at the minimum is never wanted.
  const floor = Math.max(
    1,
    ...(carried.length
      ? [Math.min(...carried.map((id) => api.valueOf(actor, id)))]
      : []),
  );
  // Only what can be reached from here by the open routes. An item is never
  // wanted from the asker's own room: a resident who keeps to its scene wants
  // one held elsewhere in its world, for someone to bring.
  const roams = travels(actor, s) || Boolean(api.wanders?.(actor));
  const reach = roams ? api.reachable(actor) : [];
  const near = new Set([a.place, ...reach]);
  // A resident kept to a range wants within it (rules 100).
  const inRange = anywhere ? null : api.rangeTest?.(actor);
  const within = (place) =>
    (wide || near.has(place)) && (!inRange || inRange(place));
  const world = roams || anywhere ? null : api.worldOf?.(actor);
  const afield = (place) =>
    place !== a.place &&
    (roams ? within(place) : !world || api.worldOf(place) === world);
  const sought = new Set(
    Object.entries(s.actors).flatMap(([id, other]) =>
      id !== actor && other.want?.kind === "item" && !api.player?.(id)
        ? wantedItems(other.want)
        : [],
    ),
  );
  const free = Object.keys(s.items).filter((id) => {
    const owner = api.rootHolder(id);
    const person = Object.hasOwn(s.actors, owner);
    return (
      owner !== actor &&
      person &&
      afield(s.actors[owner].place) &&
      (!sought.has(id) || isContestedTarget(s, id)) &&
      entityActive(s, id) &&
      entityActive(s, owner) &&
      !shieldRecord(id) &&
      !isDoomCard(id) &&
      !heldCrown(s, owner, id) &&
      !matchesWantedItem(s.actors[owner].want, id) &&
      api.valueOf(actor, id) > floor &&
      (wide || !api.obtainable || api.obtainable(actor, id))
    );
  });
  const gated = free.filter((id) => {
    const owner = api.rootHolder(id);
    return s.actors[owner].want && !humanAvatarIds.includes(owner);
  });
  const items = gated.length ? gated : free;
  // A place is wanted only while a route to it is open.
  const places = reach.filter((id) => wide || !a.visited.includes(id));
  let known;
  // A distant guide can become a mystery once someone outside the temple has met them.
  const people = Object.keys(s.actors).filter((id) => {
    const place = s.actors[id].place;
    if (id === actor || !within(place) || (a.talked.includes(id) && (!wide || place === a.place))) return false;
    if (!entityActive(s, id)) return false;
    if (!humanAvatarIds.includes(id) && (!anywhere || !entranceGuides.has(id) ||
      near.has(place) || packPeople[id]?.packId === packPeople[actor]?.packId)) return true;
    known ??= new Set(knownActors(s, !wide && !reach.length ? a.place : undefined));
    return known.has(id);
  });
  return [
    ...items.map((target) => ["item", target]),
    ...places.map((target) => ["place", target]),
    ...people.map((target) => ["person", target]),
  ]
    .filter(
      ([kind, target]) =>
        !neverBack(s, target) &&
        (kind !== previous?.kind || target !== previous.target) &&
        !(
          a.gaveUp?.target === target && s.turn - a.gaveUp.turn < CONTENT_TURNS
        ),
    )
    .map(([kind, target]) => `${kind}:${target}`)
    .sort();
}
export function tasteWant(s, actor, previous = null) {
  const tags = packPeople[actor]?.tastes?.tags;
  if (!tags?.length) return null;
  const roll = runHash(s, `want:taste:${actor}:${s.turn}`);
  const order = tags.map((_, i) => tags[(roll + i) % tags.length]);
  for (const tag of order) {
    const pool = taggedItems(tag).filter(
      (id) =>
        Object.hasOwn(s.items, id) &&
        packOn(s, packThings[id].packId) &&
        !neverBack(s, id) &&
        rootHolder(s, id) !== actor &&
        !(previous?.tag === tag && previous.target === id),
    );
    if (pool.length)
      return { ...newWant("item", pool[(roll >>> 4) % pool.length], s.turn), tag };
  }
  return null;
}
export function nextWant(s, actor, api, previous = null) {
  if (wantless(actor) || elysiumResidentAnchored(s, actor)) return null;
  const a = s.actors[actor];
  const doomed = Boolean(a?.doom && !a.fate && !api.player(actor) && !humanAvatarIds.includes(actor));
  const errand = doomed ? null : api.burialErrand?.(actor);
  if (errand) return errand;
  const staged = doomed ? null : stagedNext(s, actor, previous);
  if (staged || (!doomed && packPeople[actor]?.watchItem)) return staged;
  const thick = !doomed && previous?.from === HEARD_FROM && authoredWant(actor);
  if (thick && validTarget(s, thick.kind, thick.target) && !lostOf(s, thick))
    return heldWant(s, thick);
  const tasted = doomed ? null : tasteWant(s, actor, previous);
  if (tasted) return tasted;
  const heard = doomed
    ? null
    : heardWant(
        s,
        actor,
        api,
        [previous?.target, s.turn - (a.gaveUp?.turn ?? -CONTENT_TURNS) < CONTENT_TURNS && a.gaveUp.target],
        travels(actor, s) || Boolean(api.wanders?.(actor)),
      );
  if (heard) return heard;
  const roll = runHash(s, `want:${actor}:${s.turn}`);
  let pool = wantCandidates(s, actor, api, previous);
  if (!pool.length) {
    a.visited = [a.place];
    a.talked = a.talked.filter((id) => s.actors[id]?.place === a.place);
    pool = wantCandidates(s, actor, api, previous);
  }
  if (!pool.length && doomed && (travels(actor, s) || Boolean(api.wanders?.(actor)))) {
    const reach = api.reachable(actor).filter((p) => p !== a.place && p !== previous?.target);
    pool = (reach.length ? reach : api.reachable(actor).filter((p) => p !== a.place))
      .map((p) => `place:${p}`)
      .sort();
  }
  if (!pool.length) pool = wantCandidates(s, actor, api, previous, true);
  if (!pool.length) pool = wantCandidates(s, actor, api, null, true, true);
  if (!pool.length) return null;
  const picked = pickWeightedWant(s, actor, pool, roll);
  const idx = picked.indexOf(":");
  const kind = picked.slice(0, idx);
  const target = picked.slice(idx + 1);
  return newWant(kind, target, s.turn);
}

// Two connected humans in the room where a Talk happens, with the connector.
export const introduced = (s, actor, talk) => {
  const here = s.actors[actor]?.place;
  return Boolean(
    talk &&
      here &&
      s.actors[talk.actor]?.place === here &&
      connectedHumans(s).filter((id) => s.actors[id].place === here).length >=
        2,
  );
};

// A person want needs a Talk between the two; a connect want needs any Talk
// in the connector's room while two connected humans are there with them.
// The other kinds read custody and place.
const placeOfItem = (s, item) => {
  const root = rootOf(s, item);
  return s.actors[root]?.place ?? root;
};
const anyWantedItem = (s, want, test) =>
  wantedItems(want).some(
    (id) =>
      Object.hasOwn(s.items, id) &&
      test(id) &&
      (id === want.target || entityActive(s, id)),
  );
const together = (s, a, b) =>
  Boolean(s.actors[b]) && s.actors[b].place === s.actors[a].place;
export function layItemCopies({ step, lit }, item) {
  if (lit) return [item];
  // A specific stock card named in another slot can meet only that slot.
  return itemCopies(item).filter(
    (id) => id === item || !step.items.includes(id),
  );
}
export function missingLayItems(world, want) {
  const { target, step, lit } = want;
  return step.items.filter(
    (item) =>
      !layItemCopies(want, item).some(
        (id) =>
          world.items[id]?.holder === target &&
          (id === item || entityActive(world, id)) &&
          (!lit || Boolean(world.items[id].lit)),
      ),
  );
}
export function layMet(world, want) {
  const { target, step } = want;
  if (step.finish)
    return world.packs?.[packOf(target)?.id]?.flags?.[step.finish] === true;
  return !missingLayItems(world, want).length;
}

function stepMet(s, actor, want, action) {
  const { verb, to, at } = want.step,
    me = s.actors[actor],
    by = (kind) =>
      action?.kind === kind &&
      action.actor === actor &&
      (verb === "give"
        ? matchesWantedItem(want, action.item) &&
          action.target === to &&
          action.accepted
        : action.target === want.target);
  if (verb === "call") return false; // settled with the crossing's exact predicate
  if (verb === "lay") return layMet(s, want) || Boolean(
    action?.kind === "give" && action.accepted && action.chosen &&
    action.decision?.authored && action.target === actor && me.place === want.target &&
    !want.step.finish && want.step.items.length === 1 && itemTypeMatches(want.step.items[0], action.item)
  );
  if (verb === "find")
    return anyWantedItem(s, want, (item) => placeOfItem(s, item) === me.place);
  // Eat (rules 102): this avatar eats the food, there and with that
  // companion if named, once the companion agrees; or the companion it
  // named eats it with this avatar.
  if (verb === "eat")
    return Boolean(
      !nextStop(actor, want) &&
      action?.kind === "eat" &&
        matchesMeal(want, action.item) &&
        action.accepted !== false &&
        (!at || me.place === at) &&
        ((action.actor === actor &&
          (!want.step.with ||
            action.target === want.step.with ||
            action.sharedWith?.includes(want.step.with))) ||
          (want.step.with &&
            action.actor === want.step.with &&
            (action.target === actor || action.sharedWith?.includes(actor)))),
    );
  if (verb === "give")
    return (by("give") || by("trade")) &&
      (want.lit === undefined || holdsAsWanted(s, to, want));
  // A person brought, as Talk asks (rules 99): to a place in your company,
  // or to the one they want to see.
  if (verb === "bring" && want.kind === "person" && to === actor)
    return action?.kind === "talk" && action.actor === actor && action.target === want.target;
  if (verb === "bring" && want.kind === "person")
    return at
      ? together(s, actor, want.target) && me.place === at
      : together(s, want.target, to);
  // Bring with no one to bring it to: home, as a homecoming wants.
  if (verb === "bring")
    return (
      anyWantedItem(s, want, (item) => rootOf(s, item) === actor) &&
      me.place === at &&
      (!to || together(s, actor, to))
    );
  if (verb === "meet")
    return together(s, actor, want.target) && (!at || me.place === at);
  if (verb === "rest") return false; // met only on waking there
  return verb === "threaten" && by(verb);
}
export const wantMet = (s, actor, talk = null, action = null) =>
  questMet(s, actor, wantOf(s, actor), talk, action);
function openCards(s, id, api) {
  const a = s.actors[id];
  return Object.entries(s.actors)
    .filter(([owner, o]) => owner !== id && o.want && !api.player(owner))
    .map(([owner, o]) => ({ ...api.card(owner, o.want), from: `quest:from:${owner}` }))
    .filter(
      (card) =>
        card.kind && !closedBy(a, card.from, card) &&
        !heldOf(a).some((w) => w.from === card.from),
    );
}
export const staleWants = (s, ids, actor, api) => ({
  met: ids.filter((id) => wantMet(s, id)),
  open: api.player(actor)
    ? openCards(s, actor, api).filter((card) => !questMet(s, actor, card))
    : [],
});
export function questMet(s, actor, want, talk, action) {
  if (!want) return false;
  if (want === s.actors[actor]?.want && sceneMet(s, actor, action)) return true;
  const conversation = want.step?.verb === "talk";
  if (want.step && !conversation) return stepMet(s, actor, want, action);
  if (want.kind === "connect") return introduced(s, actor, talk);
  if (want.kind === "item")
    return (
      holdsAsWanted(s, actor, want) ||
      (want.lit === undefined &&
        (action?.kind === "give" || (action?.kind === "trade" && action.chosen)) &&
        action.accepted === true &&
        action.target === actor &&
        matchesWantedItem(want, action.item))
    );
  if (want.kind === "place") return s.actors[actor].place === want.target;
  return Boolean(
    s.actors[want.target]?.place === s.actors[actor].place &&
      (talk
        ? (talk.actor === actor && talk.target === want.target) ||
          (talk.actor === want.target && talk.target === actor)
        : !conversation && action?.led?.includes(actor) && entityActive(s, want.target)),
  );
}
export const meetsItemWant = (s, actor, item, action = null) => {
  const w = wantOf(s, actor);
  return Boolean(
    matchesWantedItem(w, item) && questMet(s, actor, w, null, action),
  );
};
// A light-sensitive want needs the uncovered item in the actor's own hands at the specified light.
export function holdsAsWanted(s, actor, want) {
  if (want.lit === undefined)
    return anyWantedItem(s, want, (item) => rootOf(s, item) === actor);
  const item = s.items[want.target];
  return (
    item.holder === actor &&
    Boolean(item.lit) === want.lit &&
    !Object.values(s.items).some((i) => i.holder === want.target)
  );
}
function rootOf(s, id) {
  let holder = s.items[id].holder;
  const seen = new Set([id]);
  while (s.items[holder] && !seen.has(holder)) {
    seen.add(holder);
    holder = s.items[holder].holder;
  }
  return holder;
}

// A resident rests right where it met a want, holding the next one.
export const resting = (s, actor) => {
  const want = wantOf(s, actor);
  return Boolean(
    s.actors[actor].metTurn !== undefined &&
      s.turn - s.actors[actor].metTurn < REST_TURNS &&
      (!want || want.since >= s.actors[actor].metTurn),
  );
};

export function settleWants(s, actors, api, action = null, stale = {}, hands = null) {
  advanceWalks(s, actors);
  const talk =
    action?.kind === "talk"
      ? { actor: action.actor, target: action.target }
      : null;
  const met = [];
  for (const id of actors) {
    const a = s.actors[id];
    if (!a) continue;
    if (!a.visited.includes(a.place)) {
      a.visited.push(a.place);
      if (!humanAvatarIds.includes(id) && a.visited.length > 64) a.visited.shift();
    }
    if (api.sanctuaries.includes(a.place)) a.sanctuary = a.place;
    if (talk && [talk.actor, talk.target].includes(id)) {
      const other = talk.actor === id ? talk.target : talk.actor;
      if (s.actors[other] && !a.talked.includes(other))
        a.talked = [...a.talked, other].slice(-64);
      if (packPeople[other]?.prophesies && !s.actors[other]?.fate) learnHeirs(s, id);
    }
    const known =
      action?.actor === id && api.player(id)
        ? stale.open ?? openCards(s, id, api)
        : [];
    for (const held of api.player(id) ? [...heldOf(a), ...known] : a.want ? [a.want] : [])
      if (!(action?.pressured && held.from?.startsWith("quest:from:")) && questMet(s, id, held, talk, action)) {
        const beforeXp = a.xp ?? 0;
        // Preserve quest identity for rewards, but record the actual food for both diners.
        const award = held.walk !== undefined && action.item !== held.target
          ? { ...api, log: (who, w, owner) => api.log(who, { ...w, target: action.item }, owner) }
          : api;
        commitMet(s, id, award, met, held);
        if (stale.met?.includes(id)) continue;
        helped(s, id, award, action, met, held, beforeXp);
        if (a.content && !a.doom) setWant(a, stagedNext(s, id, held));
      }
  }
  shareWithHolder(s, action, met);
  const actor = action?.actor, player = s.actors[actor];
  const assist = hands && api.resolver === actor && actor === currentActor(s) && player.levelQuest?.assist;
  if (assist && (assist.kind === "item" || assist.kind === "place")) {
    const { want, source } = assist;
    const { verb, to, items } = want.step;
    const moved = verb === "bring" && ["move", "accompany"].includes(action.kind) &&
      hands[source] === actor && s.items[source].holder === actor;
    const given = verb === "give" && action.item === source && hands[source] === actor && s.items[source].holder === to;
    const laid = verb === "lay" && action.kind === "drop" && items.includes(action.item) &&
      player.place === source && s.items[action.item].holder === source;
    if ((moved || given || laid) && questMet(s, actor, want, talk, action)) {
      met.push({ actorId: actor, want });
      if (!laid || s.placeCard?.[source] !== action.item) {
        closeQuest(player, want, s.turn);
        api.log(actor, want, source);
        earnSeal(s, actor, want);
      }
    }
  }
  return met;
}
export function settleCrowns(s) {
  for (const r of rivalries())
    for (const id of r.members.map((m) => becameOf(s, m))) {
      const a = s.actors[id];
      if (!a || controlledByHuman(s, id)) continue;
      const want = crownWant(s, id);
      for (const held of heldOf(a).filter((w) => w.target === r.office && w.step?.verb === "give"))
        if (!want || !sameQuest(held, want)) releaseQuest(a, held);
      if (want?.step && !a.want && s.items[r.office] && rootHolder(s, r.office) === id) setWant(a, want);
    }
  settleHeirlooms(s);
}
export function settleHeirlooms(s) {
  for (const h of heirloomTable().heirs)
    for (const id of [h.heir, ...h.members].map((m) => becameOf(s, m))) {
      const a = s.actors[id];
      if (!a || controlledByHuman(s, id)) continue;
      const want = heirloomWant(s, id);
      for (const held of heldOf(a).filter((w) => w.kind === "item" && h.pieces.includes(w.target)))
        if (!want || !sameQuest(held, want)) releaseQuest(a, held);
    }
}
export function completeBoxQuest(s, actor, box, api, offered = null) {
  const from = `quest:box:${box}`,
    quest = heldOf(s.actors[actor]).find((held) => held.from === from) ??
      (offered && { ...offered, from });
  if (quest) commitMet(s, actor, api, [], quest, { openedBox: true });
}

function requestReceipt(s, actor, assist, start) {
  return {
    ...assist, actor, eventId: actor + ":" + s.revision, terms: questTerms(assist.want),
    start, place: s.actors[actor].place, turn: s.turn, revision: s.revision,
  };
}

export function earnSeal(s, actor, want) {
  const record = s.actors[actor].levelQuest;
  const assist = record?.assist, selected = assist?.want;
  if (!selected || selected.from !== want.from || !sameQuest(selected, want)) return;
  creditSeal(s, actor, assist, record.start);
}

export function creditSeal(s, actor, assist, start) {
  const record = s.actors[actor].levelQuest;
  const terms = questTerms(assist.want);
  if (record.version === 2) {
    const eventId = actor + ":" + s.revision;
    if (record.phase !== "helping" || record.earned.includes(terms) ||
        record.receipts.some(r => r.eventId === eventId)) return;
    record.receipts.push(requestReceipt(s, actor, assist, start));
    if (record.receipts.length === record.level) record.phase = "personal";
  }
  record.earned.push(terms);
  if (assist === record.assist) {
    delete record.assist;
    delete record.start;
  }
  recordQuestCompletion(s, actor);
}
export function creditPlayerQuest(s, id, api, want) {
  if (!humanAvatarIds.includes(id) || !api.player(id)) return;
  if (want.from?.startsWith("quest:from:")) rememberHelp(s, id, ownerOf(id, want));
  // After the introductory request only an explicitly chosen assist can
  // advance this traveler. Other requests still pay their owner's rewards.
  if (arcanaLevel(s, id) > 0) {
    if (id === currentActor(s) && api.resolver === id) earnSeal(s, id, want);
    return;
  }
  const a = s.actors[id];
  if (!a.levelQuest?.pendingRest && want.from && want.from !== DREAM_FROM && !fetching(want) &&
      !closedBy(a, want.from, want) && recordQuestCompletion(s, id) && a.arcana.questCount === 1) {
    a.levelQuest = { level: 1, since: s.turn, target: homeOf(id), earned: [], pendingRest: true };
    const [, type, source] = /^quest:(from|place|home|box):(.+)$/u.exec(want.from) ?? [];
    const kind = type === "from" ? "avatar" : type;
    if (kind && s.turn > 0 && validQuest(s, id, want) &&
        (kind !== "avatar" || (Object.hasOwn(s.actors, source) && !humanAvatarIds.includes(source))))
      a.levelQuest.receipts = [requestReceipt(s, id, { kind, source, want }, a.place)];
  }
}

export function completeCall(s, owner, by, api) {
  const a = s.actors[owner], want = a.want;
  if (!want || (a.completedQuest && sameQuest(a.completedQuest.want, want))) return false;
  const knew = Object.keys(s.actors).filter((id) => id !== owner && id !== by &&
    knowsFact(s, id, questFactId(owner, want)));
  a.completedQuest = { want: structuredClone(want), by, turn: s.turn };
  const met = [], quiet = { ...api, resolver: by, log: () => {} };
  const beforeXp = a.xp ?? 0;
  commitMet(s, owner, quiet, met, want);
  helped(s, owner, quiet, { kind: "call", actor: by }, met, want, beforeXp);
  api.log(by, want, owner);
  for (const id of knew) gainTrust(s, owner, id);
  if (by !== owner && s.actors[by]) {
    const card = { ...api.card(owner, want), from: `quest:from:${owner}` };
    if (api.player(by) && !closedBy(s.actors[by], card.from, card))
      commitMet(s, by, quiet, met, card);
  }
  return true;
}
const handedOver = (s, helper, action, card) =>
  card.kind !== "item" || Boolean(card.step) || (action.kind === "accompany" && s.items[card.target]?.holder === helper) || matchesWantedItem(card, action.item);
// A refused gift or trade meets nothing, and a handover under pressure is no
// help. A plain Give earns trust in `trustGiver`.
function helped(s, owner, api, action, met, card, beforeXp = s.actors[owner]?.xp ?? 0) {
  const own = action?.actor === owner,
    helper = own ? action.target : action?.actor,
    h = s.actors[helper];
  if (
    !h || helper === owner || action.accepted === false || action.pressured ||
    api.player(owner)
  )
    return;
  if (api.player(helper) && handedOver(s, helper, action, card)) credit(s, owner, helper, api, met, card);
  if (!own && api.player(helper) && !humanAvatarIds.includes(helper) && !h.fate) {
    grantTieredLevels(s, helper, questTierOf(s, card, owner));
  }
  const o = s.actors[owner];
  if (!own && api.player(helper) && humanAvatarIds.includes(helper) && !humanAvatarIds.includes(owner) && !o.fate) {
    const rank = levelFor(beforeXp);
    o.level ??= cappedRank(beforeXp);
    if (rank < rankOf(LEVEL_CAP)) o.xp = Math.max(o.xp, rankXp(rank + 1));
  }
  const diner = action.kind === "eat" && (own || action.target === owner || action.sharedWith?.includes(owner));
  if (!diner && (action.kind !== "give" || action.chosen)) gainTrust(s, owner, helper);
}
export function ownerOf(id, want) {
  const [, kind, source] = /^quest:(\w+):(.*)$/su.exec(want.from ?? "") ?? [];
  if (kind === "home") return want.target;
  return kind === "from" || kind === "place" ? source : kind ? null : id;
}
function credit(s, owner, helper, api, met, want) {
  const from = `quest:from:${owner}`,
    h = s.actors[helper],
    held = heldOf(h).find((w) => w.from === from),
    card = api.card(owner, want);
  if (held || (card && h.closed?.[from]?.[0] !== s.turn))
    commitMet(s, helper, api, met, held ?? { ...card, from });
}
function commitMet(s, id, api, met, held = null, { openedBox = false } = {}) {
  const a = s.actors[id],
    want = held ?? a.want,
    owner = ownerOf(id, want),
    traveler = humanAvatarIds.includes(id);
  if (!traveler && !a.fate && !want.from?.startsWith("quest:box:")) {
    grantTieredLevels(s, id, questTierOf(s, want, owner === id ? null : owner));
  }
  a.metTurn = s.turn;
  if (!traveler) shapeBeat(s, id);
  tickDoom(s, id);
  if (want.step?.verb === "give" && s.actors[want.step.to]) a.gift = want.step.to;
  rivalCurse(s, id, want);
  met.push({ actorId: id, want });
  api.log(id, want, owner);
  if (openedBox || !want.from?.startsWith("quest:box:"))
    creditPlayerQuest(s, id, api, want);
  if (owner !== id && api.kindOf(owner) === "place") {
    const done = s.placeMet?.[owner] ?? [],
      laid = want.step.items.filter((item) => !done.includes(item));
    if (laid.length) s.placeMet = { ...s.placeMet, [owner]: [...done, ...laid] };
  }
  if (api.player(id)) closeQuest(a, want, s.turn);
  if (api.player(id) || a.under) releaseQuest(a, want);
  else a.want = null;
  if (!api.player(id) && !a.want) {
    const staged = a.doom && !a.fate ? null : stagedNext(s, id, want) ?? followOn(s, id, want);
    if (staged) setWant(a, staged);
    else a.content = true;
  }
  return met;
}

export function tradePayment(s, owner) {
  const terms = authoredWant(owner), want = s.actors[owner]?.want;
  return terms?.tradeFor && want?.kind === "item" && !want.step &&
    want.target === terms.target && want.lit === terms.lit &&
    s.items[terms.tradeFor]?.holder === owner && s.items[want.target]?.holder !== owner
    ? terms.tradeFor : null;
}

export function refuseWant(s, actor, item, api) {
  const want = wantOf(s, actor);
  if (!matchesWantedItem(want, item) || api.player(actor)) return;
  if (want.refusals === 0 && !travels(actor, s)) want.since = s.turn;
  want.refusals = Math.min(REFUSAL_LIMIT, want.refusals + 1);
}
export const quietWant = (s, actor, item) => {
  const want = s.actors[actor]?.want;
  return matchesWantedItem(want, item) && want.refusals >= REFUSAL_LIMIT;
};
function giveUp(s, actor, api) {
  const a = s.actors[actor],
    want = a.want;
  a.gaveUp = { target: want.target, turn: s.turn };
  shapeBeat(s, actor);
  setWant(a, nextWant(s, actor, api, want));
}
const asleep = (s, id, want, api) =>
  api.metTurn(id) === undefined &&
  stagedWants(s, id).some((entry) => sameQuest(heldWant(s, entry.want), want));
const stallStart = (s, id, want, api) =>
  Math.max(
    want.since,
    api.metTurn?.(id) ?? 0,
    (s.actors[id].dwellUntil ?? 0) - MAX_DWELL,
  );
const anchoredHomeWant = (s, id, want) => {
  const anchor = homeAnchorOf(s, id);
  return Boolean(anchor && want?.kind === "place" && want.target === anchor.place);
};
export function reviseStalledWants(s, actors, api, before = s) {
  for (const [id, a] of Object.entries(s.actors)) {
    if (a.want && !api.player(id) && !entityActive(s, id))
      a.want.since = s.turn;
    const was = before.actors[id]?.want;
    if (
      a.want?.kind === "item" &&
      a.want.refusals &&
      wantedItems(a.want).some(
        (item) =>
          before.items[item] &&
          s.items[item] &&
          rootOf(before, item) !== rootOf(s, item),
      )
    )
      a.want.refusals -= Math.min(
        a.want.refusals,
        was?.kind === "item" && was.target === a.want.target ? was.refusals : 0,
      );
  }
  for (const id of actors) {
    if (vengeanceOf(s, id) || ransomOf(s, id)) continue;
    const want = wantOf(s, id);
    if (anchoredHomeWant(s, id, want)) continue;
    if (
      want &&
      (want.kind === "place" || want.kind === "person") &&
      want.step?.verb !== "call" &&
      !api.player(id) &&
      s.turn - stallStart(s, id, want, api) >= STALL_TURNS &&
      !accepted(s, id) &&
      (travels(id, s) || api.wanders?.(id)) &&
      (want.kind === "place"
        ? want.target !== s.actors[id].place &&
          !api.reachable(id).includes(want.target)
        : !entityActive(s, want.target) ||
          (humanAvatarIds.includes(id) &&
            s.actors[want.target].place !== s.actors[id].place &&
            !api.reachable(id).includes(s.actors[want.target].place))) &&
      !asleep(s, id, want, api)
    )
      giveUp(s, id, api);
  }
  for (const id of Object.keys(s.actors).sort()) {
    if (vengeanceOf(s, id) || ransomOf(s, id)) continue;
    const a = s.actors[id], want = a.want;
    if (!want || anchoredHomeWant(s, id, want)) continue;
    const doomed = Boolean(a.doom && !a.fate);
    const doomSince = doomed ? Math.max(stallStart(s, id, want, api), a.doom.turn ?? 0) : stallStart(s, id, want, api);
    const roams = doomed && (travels(id, s) || Boolean(api.wanders?.(id)));
    const unreachableDoom =
      roams &&
      want &&
      ((want.kind === "place" && want.target !== a.place && !api.reachable(id).includes(want.target)) ||
        (want.kind === "person" &&
          (!entityActive(s, want.target) ||
            (s.actors[want.target]?.place !== a.place &&
              !api.reachable(id).includes(s.actors[want.target]?.place)))));
    if (
      want &&
      want.step?.verb !== "call" &&
      (want.walk === undefined || doomed || s.actors[want.step.with]?.fate) &&
      !(want.step?.verb === "give" && rootHolder(s, want.target) === id && !doomed) &&
      !elysiumResidentAnchored(s, id) &&
      (doomed || (!packPeople[id]?.watchItem && !tradePayment(s, id))) &&
      !api.player(id) &&
      !humanAvatarIds.includes(id) &&
      ((doomed && want.step?.verb === "lay") ||
        unreachableDoom ||
        s.turn - doomSince >= (doomed && !asleep(s, id, want, api) ? 24 : STALL_TURNS)) &&
      entityActive(s, id) &&
      !accepted(s, id) &&
      (doomed || !asleep(s, id, want, api))
    )
      giveUp(s, id, api);
  }
}
const accepted = (s, id) =>
  Object.values(s.actors).some((a) =>
    heldOf(a).some((w) => w.from === `quest:from:${id}`),
  ) ||
  Boolean(s.actors[id]?.want?.step && humanAvatarIds.some((h) =>
    s.actors[h] && recalled(s, h).includes(questFactId(id, s.actors[id].want))));
export function settleLost(s, api, action = null) {
  for (const id of Object.keys(s.actors).sort()) {
    const a = s.actors[id];
    if (humanAvatarIds.includes(id) || api.player(id)) {
      for (const w of heldOf(a)) if (lostOf(s, w)) releaseQuest(a, w);
      continue;
    }
    const lost = lostOf(s, a.want);
    if (!lost || !entityActive(s, id)) continue;
    const by = sawLost(s, id, lost, action, api);
    if (by && a.trust) a.trust[by] = Math.max(0, (a.trust[by] || 0) - 1);
    api.lost(id, lost, by);
    setWant(a, nextWant(s, id, api, a.want));
  }
}
function sawLost(s, id, lost, action, api) {
  const by = action?.actor;
  const named =
    [action?.item, action?.receive].includes(lost) ||
    Boolean(
      packDefinition(action?.packId)
        ?.choices?.find((c) => c.id === action.choiceId)
        ?.effects.some((e) => e.item === lost),
    );
  return by &&
    by !== id &&
    api.player(by) &&
    s.actors[by]?.place === s.actors[id].place &&
    named
    ? by
    : null;
}
export function fillWants(s, api, now = false) {
  for (const [id, a] of Object.entries(s.actors)) {
    if (a.want) delete a.content;
    if (api.player(id) || wantless(id) || a.completedQuest || a.fate) continue;
    const waitTurns = a.doom ? REST_TURNS : CONTENT_TURNS;
    if (!a.want && entityActive(s, id) && !a.doom) {
      // A call to bury the dead doesn't wait out a resident's contentment.
      const errand = api.burialErrand?.(id);
      if (errand) { setWant(a, errand); continue; }
    }
    if (
      !a.want &&
      entityActive(s, id) &&
      (now || s.turn - (a.metTurn ?? 0) >= waitTurns)
    )
      setWant(a, nextWant(s, id, api));
  }
}
// Waking from Sleep ends a resident's contentment and can draw the next want.
export function renewWant(s, id, api) {
  const a = s.actors[id];
  if (!a?.content || api.player(id) || a.completedQuest || a.fate) return;
  delete a.content;
  if (!a.want) setWant(a, nextWant(s, id, api));
}

const STEP_CARDS = { give: ["to"], bring: ["to", "at"] };
function validStep(s, w, id) {
  const { verb, ...cards } = w.step;
  if (verb === "talk") return w.kind === "person" && !Object.keys(cards).length;
  if (verb === "call")
    return w.kind === "place" && Object.keys(cards).join() === "crossing" &&
      crossings.some((c) => c.id === cards.crossing && c.from === w.target && c.unlockWhen?.length);
  if (verb === "lay")
    return (
      w.kind === "place" &&
      Object.keys(cards).every((key) => ["items", "finish"].includes(key)) &&
      Array.isArray(cards.items) &&
      cards.items.length >= 1 &&
      cards.items.length <= 3 &&
      new Set(cards.items).size === cards.items.length &&
      cards.items.every((item) => Object.hasOwn(s.items, item)) &&
      (cards.finish === undefined ||
        (packOf(w.target)?.avatars &&
          Object.values(packOf(w.target).avatars).some(
            (resident) =>
              resident.want?.target === w.target &&
              resident.want?.step?.verb === "lay" &&
              resident.want.step.finish === cards.finish &&
              JSON.stringify(resident.want.step.items) ===
                JSON.stringify(cards.items),
          )))
    );
  const home = verb === "bring" && w.story && !cards.to;
  const gift = verb === "give" && w.story;
  // The quest to sleep at a sanctuary stands alone (rules 99).
  const slept = verb === "rest" && !w.story;
  const mad = verb === "attack" && w.kind === "person" && !w.story;
  // An eat quest, authored or drawn, names a food (rules 102).
  const eaten = verb === "eat" && w.kind === "item" && isFood(w.target);
  // Talk's quests (rules 99): give an item, or bring a person to a place or
  // to someone, never both.
  const asked =
    !w.story &&
    ((verb === "give" && w.kind === "item") ||
      (verb === "bring" && w.kind === "person"));
  const named = eaten
    ? ["at", "with"].filter((key) => cards[key] !== undefined)
    : home
      ? ["at"]
      : asked && w.kind === "person"
        ? [cards.at === undefined ? "to" : "at"]
        : STEP_CARDS[verb] || (verb === "meet" && cards.at ? ["at"] : []);
  return (
    (home || gift || slept || asked || eaten || mad) &&
    [
      ...(STEP_VERBS[w.kind] || []),
      ...(eaten ? ["eat"] : []),
      ...(w.kind === "person" ? SAVED_STEP_VERBS : []),
      ...(asked ? [verb] : []),
    ].includes(verb) &&
    Object.keys(cards).length === named.length &&
    named.every((key) => typeof cards[key] === "string") &&
    (!cards.to ||
      (Object.hasOwn(s.actors, cards.to) && cards.to !== w.target)) &&
    (!cards.with || (Object.hasOwn(s.actors, cards.with) && cards.with !== id))
  );
}
export function validWant(s, id) {
  const a = s.actors[id];
  const whole = (n) => Number.isSafeInteger(n) && n >= 0 && n <= s.turn;
  const list = (v, of) =>
    Array.isArray(v) &&
    v.length <= 64 &&
    new Set(v).size === v.length &&
    v.every((x) => Object.hasOwn(of, x));
  // Experience an avatar brought from its last world (#1846) raises the cap.
  // Each box it opened paid one (rules 133, world/boxes.mjs).
  const most =
    startXp(id) +
    (a.carried ?? 0) +
    s.turn * 8 +
    (humanAvatarIds.includes(id) ? 0 : rankXp(rankOf(LEVEL_CAP))) +
    Object.values(s.opened || {}).filter((who) => who.includes?.(id)).length;
  return (
    Number.isSafeInteger(a.xp) &&
    a.xp >= 0 &&
    (a.carried === undefined ||
      (Number.isSafeInteger(a.carried) && a.carried >= 0)) &&
    (a.level === undefined ||
      (Number.isSafeInteger(a.level) &&
        a.level >= 1 &&
        a.level <= levelFor(most))) &&
    a.xp <= most &&
    (a.metTurn === undefined || whole(a.metTurn)) &&
    (a.starSteps === undefined || (Number.isSafeInteger(a.starSteps) && a.starSteps >= 0)) &&
    validUnder(s, id) &&
    validClosed(s, a) &&
    (a.completedQuest === undefined || validCompletion(s, id, a.completedQuest)) &&
    a.questRewards === undefined &&
    (a.content === undefined || a.content === true) &&
    (a.glimpse === undefined || validGlimpse(a.glimpse)) &&
    a.halfwayIssued === undefined &&
    (a.gaveUp === undefined ||
      (a.gaveUp &&
        Object.keys(a.gaveUp).length === 2 &&
        typeof a.gaveUp.target === "string" &&
        whole(a.gaveUp.turn))) &&
    list(a.talked, s.actors) &&
    (a.foreseen === undefined || list(a.foreseen, s.actors)) &&
    (a.gift === undefined || (Object.hasOwn(s.actors, a.gift) && a.gift !== id)) &&
    a.heard === undefined &&
    validTold(s, id) &&
    validRecall(a.recall) &&
    validRumours(s, id) &&
    validOffered(s, id) &&
    !a.talked.includes(id) &&
    Array.isArray(a.visited) &&
    (a.want === null || validQuest(s, id, a.want))
  );
}
function validCompletion(s, id, done) {
  return Boolean(done && Object.keys(done).sort().join() === "by,turn,want" &&
    Object.hasOwn(s.actors, done.by) && Number.isSafeInteger(done.turn) &&
    done.turn >= done.want?.since && done.turn <= s.turn &&
    done.want?.step?.verb === "call" && validQuest(s, id, done.want));
}
function validTold(s, id) {
  const told = s.actors[id].told;
  return (
    told === undefined ||
    (Array.isArray(told) &&
      told.length > 0 &&
      told.every(
        (o, i) =>
          o !== id && Object.hasOwn(s.actors, o) && (!i || told[i - 1] < o),
      ))
  );
}
function validUnder(s, id) {
  const a = s.actors[id];
  if (a.under === undefined) return true;
  const held = heldOf(a);
  return Boolean(
    humanAvatarIds.includes(id) &&
      Array.isArray(a.under) &&
      a.want &&
      a.under.length >= 1 &&
      slotsUsed(a) <= MAX_HELD &&
      a.under.every((w) => validQuest(s, id, w)) &&
      new Set(held.map(closedKey)).size === held.length,
  );
}
function validClosed(s, a) {
  if (a.closed === undefined) return true;
  const entries =
    a.closed && typeof a.closed === "object" && !Array.isArray(a.closed)
      ? Object.entries(a.closed)
      : null;
  return Boolean(
    entries &&
      entries.length >= 1 &&
      entries.length <= MAX_CLOSED &&
      entries.every(
        ([from, rec]) =>
          OFFER_FROM.test(from) &&
          Array.isArray(rec) &&
          rec.length === 2 &&
          Number.isSafeInteger(rec[0]) &&
          rec[0] >= 0 &&
          rec[0] <= s.turn &&
          typeof rec[1] === "string" &&
          rec[1].length <= 400,
      ),
  );
}
const OFFER_FROM = /^quest:[\w:.-]{1,80}$/u;
export function validQuest(s, id, w) {
  const whole = (n) => Number.isSafeInteger(n) && n >= 0 && n <= s.turn;
  return Boolean(
    w &&
      typeof w === "object" &&
      Object.keys(w).length ===
        4 +
          (w.walk === undefined ? 0 : 1) +
          (w.step === undefined ? 0 : 1) +
          (w.lit === undefined ? 0 : 1) +
          (w.story === undefined ? 0 : 1) +
          (w.tag === undefined ? 0 : 1) +
          (w.from === undefined ? 0 : 1) &&
      (w.tag === undefined ||
        (w.kind === "item" && w.lit === undefined && w.step === undefined && typeof w.tag === "string" &&
          Boolean(packThings[w.target]?.tags?.includes(w.tag)))) &&
      (w.from === undefined ||
        (typeof w.from === "string" && OFFER_FROM.test(w.from))) &&
      (w.walk === undefined || validWalk(id, w)) &&
      (w.step === undefined || validStep(s, w, id)) &&
      (w.lit === undefined ||
        (w.kind === "item" && typeof w.lit === "boolean") ||
        (w.step?.verb === "lay" && w.lit === true)) &&
      w.quest === undefined &&
      (w.story === undefined || w.story === true) &&
      WANT_KINDS.includes(w.kind) &&
      typeof w.target === "string" &&
      validTarget(s, w.kind, w.target) &&
      !(w.kind === "person" && w.target === id) &&
      whole(w.since) &&
      Number.isInteger(w.refusals) &&
      w.refusals >= 0 &&
      w.refusals <= REFUSAL_LIMIT,
  );
}
