import { validThebanWitnesses } from "./theban-story.mjs";
import { validFirstLoaf } from "./first-loaf.mjs";
import { validLevelQuest } from "./level-quest.mjs";
import { validMinorChart } from "./minor-chart.mjs";
import { validArcMemory } from "./arc-memory.mjs";
import { validResponses } from "./grievance-response.mjs";
import { validRadioItem } from "../radio-item.mjs";
import {
  validElysiumEncounterEvent,
  validElysiumEncounters,
} from "../elysium-models.mjs";
import { validLampRoomFuel } from "../lamp-room-fuel.mjs";
import { validStationExitOrder } from "../station-exits.mjs";
import { validConversations } from "../conversation.mjs";
import { authoredKnowledgeTopics } from "./talk-knowledge.mjs";
import { validHandover, validThreatSource } from "../handover.mjs";
import { levelTier } from "../level-tiers.mjs";
import { authoredRouteEdges, validRouteKnowledge } from "../roaming-routes.mjs";
import { validHidden } from "../hidden-avatar.mjs";
import { validDoors } from "../homecoming.mjs";
import { humanAvatar, sharedEnabled } from "../human-cast.mjs";
import { validMotives } from "../motives.mjs";
import { validMemories } from "../memory.mjs";
import { validOffstageSchedule } from "./offstage.mjs";
import { validWatchItem } from "./watch.mjs";
import { validHeldItems } from "../held-item.mjs";
import { validKnowledge } from "../knowledge.mjs";
import { bookQuestId, savedClaim, validBookHolder } from "../claims.mjs";
import { CONNECT_TARGET, WANT_KINDS, validWant } from "../want.mjs";
import { validTrust } from "./company.mjs";
import { validLife } from "../life.mjs";
import {
  crossings,
  entityActive,
  packActorIds,
  packDefinition,
  packPeople,
  packStatesFault,
} from "../pack-registry.mjs";
import { validPackState } from "../pack-rules.mjs";
import { validPondLampLoan } from "../pond-lamp-loan.mjs";
import { laneEdges } from "../pack-transport.mjs";
import { SAVE_SCHEMA } from "../legacy-saves.mjs";
import { validVisitSpeech } from "../visit-speech.mjs";
import { validDisabledPacks } from "../pack-toggle.mjs";
import { validCraftEvent, validItemCycle } from "../pack-items.mjs";
import { validSeed } from "../pack-specials.mjs";
import forest from "../forest.json" with { type: "json" };
import { validHome } from "../resident-home.mjs";
import { validSleep } from "../resident-sleep.mjs";
import { validDwell } from "./dwell.mjs";
import { validDrawn } from "./drawn.mjs";
import { validGuard } from "../resident-guard.mjs";
import { places, sanctuaries, things } from "./catalog.mjs";
import { validFateCards, validShears } from "./fate-cards.mjs";
import { validAcademy } from "./academy.mjs";
import { validPolynicesRitual } from "./polynices-ritual.mjs";
import { validBurialLaw } from "./burial-law.mjs";
import { validSpiritOfferings } from "./spirit-offerings.mjs";
import { validAjaxGrave } from "./ajax-grave.mjs";
import { itemCapacity, rootHolder } from "./items.mjs";
import { sensesFor } from "./senses.mjs";
import { validOpened } from "./boxes.mjs";
import { validShapes } from "./story-shapes.mjs";
import { validArcana, validListenerEvent } from "./arcana.mjs";
import { validPlaceMet } from "./offers.mjs";
import { validPlaceCard } from "../quest-deck.mjs";
import { validEcosystem } from "./ecosystem.mjs";
import { validGuardShields } from "../guard-shields.mjs";
import { stationTargets } from "./station.mjs";
import { REFUSAL_REASONS, REFUSED_VERBS } from "./social.mjs";
import { laneFactText } from "./lanes.mjs";
import { DEFEATS_TO_SEND_HOME, fightersOf } from "./standoffs.mjs";
import { isPackHookVerb, validatePackHooks } from "./pack-hooks.mjs";
import { validGems } from "./gems.mjs";
import { validMythicOaths } from "./mythic-oaths.mjs";
import { validMythicWrath } from "./mythic-wrath.mjs";
import { validMythicOdyssey } from "./mythic-odyssey.mjs";
import { validMythicLabyrinth } from "./mythic-labyrinth.mjs";
const MYTHIC_KEYS = new Set(["oaths", "wrath", "odyssey", "labyrinth"]);

const homeGates = forest.homeGates;
const ids = Object.keys(things);
const actorIds = [...Object.keys(forest.people), ...packActorIds];
// Fixed at load, so validation compares against these instead of rebuilding.
const placeIds = Object.keys(places);
const sortedActorKeys = actorIds.slice().sort().join();
const sortedItemKeys = ids.slice().sort().join();
const castIds = new Set([...actorIds, ...ids]);
const entityIds = new Set([...castIds, ...placeIds]);
const holderIds = new Set([...actorIds, ...placeIds]);
const LOG_KINDS = ["action", "dialogue", "narration", "input", "hint"];
const OUTCOMES = ["hit", "guarded", "yield", "sent-home"];
// Rules read recent history, so generated words never shorten the authoritative
// window. Each kind keeps its own limit; the same plays leave the same events.
export const LOG_LIMIT = 100;
export const LAMP_FUEL = 12;
export const GENERATED_LOG_LIMIT = 100;
export const WAKE_REASONS = [
  "chose",
  "voice",
  "moved",
  "lamp",
  "dry",
  "arrival",
  "departure",
  "crossing",
  "threat",
  "dock",
  "dawn",
  "dusk",
  "rested",
];
export const SLEEP_TURNS = 24;
export const DREAMS = ["glimpse"];

export const openingPlace = (place) =>
  Boolean(homeGates[place]?.opening) || ["pond", "station"].includes(place);
// A crossing out of an opening home taken (a scarf's attic stair) crosses
// the opening without the pond, so Moth may be still unmet (rules 97).
const leftHome = (s) =>
  s.opening?.leftHome === true || crossings.some(
    (c) => homeGates[c.from]?.opening && s.crossings?.[c.id]?.discovered,
  );

function fail(check) {
  throw Object.assign(
    new Error(
      "This save needs a fresh start. Your previous save is kept until you choose New game.",
    ),
    { check },
  );
}

// Saves from before the first loaf have no incident or custom to reconstruct.
export function validateFirstLoaf(s) {
  if (s.firstLoaf !== undefined && !validFirstLoaf(s)) fail("first-loaf");
}

export function validateWorld(s) {
  if (
    !s ||
    s.schema !== SAVE_SCHEMA ||
    !Number.isSafeInteger(s.turn) ||
    s.turn < 0 ||
    !Number.isSafeInteger(s.revision) ||
    s.revision < s.turn ||
    (s.began !== undefined &&
      (!Number.isSafeInteger(s.began) || s.began < 0 || s.began > s.turn))
  )
    fail("turn");
  if (!validOffstageSchedule(s)) fail("offstage-schedule");
  if (!validStationExitOrder(s, stationTargets)) fail("station-exits");
  if (!validGuardShields(s)) fail("guard-shields");
  if (!validPondLampLoan(s)) fail("pond-lamp-loan");
  if (!validAcademy(s)) fail("academy");
  if (!validPolynicesRitual(s)) fail("polynices-ritual");
  if (!validBurialLaw(s)) fail("burial-law");
  if (!validAjaxGrave(s)) fail("ajax-grave");
  validateFirstLoaf(s);
  if (
    !validKnowledge(
      s,
      actorIds,
      Object.keys(places),
      authoredKnowledgeTopics(),
      laneFactText,
      (id, fact) => savedClaim(s, id, fact), bookQuestId,
    )
  )
    fail("knowledge");
  if (s.sharedMigration !== undefined) {
    const m = s.sharedMigration;
    if (
      !sharedEnabled(s) ||
      !m ||
      m.version !== 1 ||
      Object.keys(m).some(
        (key) =>
          !["version", "legacyTurn", "uses", "inventoryAllowances"].includes(
            key,
          ),
      ) ||
      !Number.isSafeInteger(m.legacyTurn) ||
      m.legacyTurn < 0 ||
      m.legacyTurn > 4294967295 ||
      !Array.isArray(m.uses) ||
      m.uses.length !== 8 ||
      m.uses.some((n) => !Number.isInteger(n) || n < 0 || n > 2147483647) ||
      (m.inventoryAllowances !== undefined &&
        (!m.inventoryAllowances ||
          Array.isArray(m.inventoryAllowances) ||
          typeof m.inventoryAllowances !== "object" ||
          Object.entries(m.inventoryAllowances).some(
            ([id, n]) =>
              !humanAvatar(id) || !Number.isInteger(n) || n < 4 || n > 8,
          )))
    )
      fail("shared-migration");
  }
  if (s.playerActorId !== undefined && !humanAvatar(s.playerActorId)) fail("player");
  for (const field of ["controlledActors", "presentActors", "heldActors"]) {
    if (
      s[field] !== undefined &&
      (!Array.isArray(s[field]) ||
        s[field].length > 8 ||
        new Set(s[field]).size !== s[field].length ||
        s[field].some((id) => !humanAvatar(id)))
    )
      fail(field);
  }
  if (
    s.presentActors &&
    (!s.controlledActors ||
      s.presentActors.some((id) => !s.controlledActors.includes(id)))
  )
    fail("present-actors");
  if (s.opening !== undefined) {
    const o = s.opening;
    if (
      !o ||
      ![1, 2].includes(o.version) ||
      typeof o.crossed !== "boolean" ||
      (o.leftHome !== undefined && typeof o.leftHome !== "boolean") ||
      !o.met ||
      o.met.vale !== 0 ||
      Object.keys(o.met).some((id) => !actorIds.includes(id)) ||
      Object.values(o.met).some(
        (turn) => !Number.isSafeInteger(turn) || turn < 0 || turn > s.turn,
      ) ||
      (!sharedEnabled(s) &&
        o.met.keeper !== undefined &&
        o.met.moth === undefined &&
        !leftHome(s)) ||
      (!o.crossed &&
        (!openingPlace(s.actors?.vale?.place) ||
          Object.keys(o.met).some((id) => id !== "vale"))) ||
      (o.version === 1 && o.crossed && !s.locations?.attic.anchored) ||
      (o.crossed && o.met.moth === undefined && !leftHome(s)) ||
      (o.version === 2 && !o.crossed)
    )
      fail("opening");
  }
  if (
    Object.keys(s.actors || {})
      .sort()
      .join() !== sortedActorKeys ||
    Object.keys(s.items || {})
      .sort()
      .join() !== sortedItemKeys
  )
    fail("cast");
  if (
    s.invitedPlaces !== undefined &&
    (!s.invitedPlaces ||
      typeof s.invitedPlaces !== "object" ||
      Array.isArray(s.invitedPlaces) ||
      Object.entries(s.invitedPlaces).some(
        ([actor, visits]) =>
          !actorIds.includes(actor) ||
          !Array.isArray(visits) ||
          visits.length > Object.keys(places).length ||
          new Set(visits).size !== visits.length ||
          visits.some((place) => !Object.hasOwn(places, place)),
      ))
  )
    fail("invited-places");
  if (
    s.run !== undefined &&
    (Object.keys(s.run || {}).join() !== "seed" || !validSeed(s.run.seed))
  )
    fail("run");
  if (!validPackState(s, sensesFor(s))) fail(packStatesFault(s) ?? "packs");
  const parts = {
    "item-cycle": () => validItemCycle(s),
    "elysium-encounters": () => validElysiumEncounters(s),
    conversations: () => validConversations(s, places),
    "held-items": () => validHeldItems(s),
    opened: () => validOpened(s),
    shapes: () => validShapes(s),
    "place-met": () => validPlaceMet(s) && validPlaceCard(s),
    ecosystem: () => validEcosystem(s),
    mythic: () => s.mythic === undefined || (Boolean(s.mythic) && typeof s.mythic === "object" && !Array.isArray(s.mythic) &&
      Object.keys(s.mythic).every((k) => MYTHIC_KEYS.has(k)) &&
      (s.mythic.oaths === undefined || validMythicOaths(s)) &&
      (s.mythic.wrath === undefined || validMythicWrath(s)) &&
      (s.mythic.odyssey === undefined || validMythicOdyssey(s)) &&
      (s.mythic.labyrinth === undefined || validMythicLabyrinth(s))),
    arcana: () => validArcana(s),
    "theban-witnesses": () => validThebanWitnesses(s),
    hidden: () =>
      validHidden(s) && !(s.hidden && !Object.hasOwn(places, s.hidden.place)),
    doors: () => validDoors(s),
    routes: () =>
      validRouteKnowledge(s, [...authoredRouteEdges(), ...laneEdges()]),
    memories: () => validMemories(s),
    motives: () => validMotives(s) && validResponses(s),
    life: () => validLife(s, Object.keys(places)),
    home: () => validHome(s),
    dwell: () => validDwell(s) && validDrawn(s),
    sleep: () => validSleep(s, places),
    guard: () => validGuard(s, places),
  };
  for (const [check, ok] of Object.entries(parts)) if (!ok()) fail(check);
  if (
    !s.locations ||
    typeof s.locations.attic?.anchored !== "boolean" ||
    ![null, "hush"].includes(s.locations.pond?.answer)
  )
    fail("locations");
  if (
    !s.peaceUntil ||
    Object.keys(s.peaceUntil).sort().join() !== sortedActorKeys ||
    Object.values(s.peaceUntil).some(
      (turn) => !Number.isSafeInteger(turn) || turn < 0 || turn > s.turn + 3,
    ) ||
    !Array.isArray(s.standoffs) ||
    s.standoffs.length > Math.floor(actorIds.length / 2)
  )
    fail("peace");
  if (
    s.defeats !== undefined &&
    (!s.defeats ||
      typeof s.defeats !== "object" ||
      Array.isArray(s.defeats) ||
      Object.entries(s.defeats).some(
        ([id, count]) =>
          !actorIds.includes(id) ||
          !Number.isInteger(count) ||
          count < 1 ||
          count >= DEFEATS_TO_SEND_HOME,
      ))
  )
    fail("defeats");
  const fighting = new Set();
  for (const c of s.standoffs) {
    if (
      !c ||
      !actorIds.includes(c.challenger) ||
      !actorIds.includes(c.defender) ||
      c.challenger === c.defender ||
      !Object.hasOwn(places, c.location) ||
      (c.item !== null && !ids.includes(c.item)) ||
      typeof c.answered !== "boolean" ||
      !Number.isSafeInteger(c.opened) ||
      c.opened < 1 ||
      c.opened > s.turn ||
      (c.duel !== undefined && (c.duel !== true || c.location !== "station" || !c.item || Object.keys(c.resolve ?? {}).length !== 2)) ||
      !validThreatSource(s, c)
    )
      fail("standoff");
    const pair =
      c.resolve && typeof c.resolve === "object" ? fightersOf(c) : [];
    if (
      pair.length < 2 ||
      pair.some((id) => !actorIds.includes(id) || fighting.has(id))
    )
      fail("standoff");
    for (const id of pair) fighting.add(id);
    if (
      pair.some(
        (id) => s.actors[id].place !== c.location || s.peaceUntil[id] > s.turn,
      ) ||
      (c.item && rootHolder(s, c.item) !== c.defender)
    )
      fail("standoff");
    for (const field of ["resolve", "guarding", "struck", "steppedBack"])
      if (
        !c[field] ||
        Object.keys(c[field]).sort().join() !== pair.slice().sort().join()
      )
        fail("standoff");
    // Guard and last-hit maps name combatants (absent before rules 84).
    for (const map of [c.covering, c.hitBy])
      if (
        map !== undefined &&
        (!map ||
          typeof map !== "object" ||
          Object.entries(map).some(
            ([id, other]) =>
              !pair.includes(id) || !pair.includes(other) || id === other,
          ))
      )
        fail("standoff");
    if (
      pair.some(
        (id) =>
          !Number.isInteger(c.resolve[id]) ||
          c.resolve[id] < 1 ||
          c.resolve[id] > 4 ||
          typeof c.guarding[id] !== "boolean" ||
          typeof c.struck[id] !== "boolean" ||
          typeof c.steppedBack[id] !== "boolean",
      )
    )
      fail("standoff");
  }
  const active = new Map();
  const inPlay = (id) => {
    if (!active.has(id)) active.set(id, entityActive(s, id));
    return active.get(id);
  };
  const offeringTurns = new Set();
  for (const [id, a] of Object.entries(s.actors)) {
    if (!validSpiritOfferings(s, id, offeringTurns)) fail(`actor:${id}:spirit-offerings`);
    if (!validFateCards(s, id)) fail(`actor:${id}:fate-cards`);
    if (!validVisitSpeech(a, s.turn)) fail(`actor:${id}:speech`);
    if (!validTrust(s.actors, id, a.trust, actorIds.length)) fail(`actor:${id}:trust`);
    if (
      !Object.hasOwn(places, a.place) ||
      (!inPlay(a.place) && inPlay(id)) ||
      !Number.isSafeInteger(a.crossed) ||
      a.crossed < 0 ||
      !Number.isSafeInteger(a.lastTalk) ||
      a.lastTalk > s.turn ||
      (a.sanctuary !== undefined && !sanctuaries.includes(a.sanctuary)) ||
      (a.sleeping !== undefined &&
        a.sleeping?.until === undefined &&
        (!a.sleeping ||
          Object.keys(a.sleeping).sort().join() !== "place,present,since" ||
          !Number.isSafeInteger(a.sleeping.since) ||
          a.sleeping.since < 0 ||
          a.sleeping.since > s.turn ||
          s.turn - a.sleeping.since >= SLEEP_TURNS ||
          !Object.hasOwn(places, a.sleeping.place) ||
          !Array.isArray(a.sleeping.present) ||
          a.sleeping.present.some(
            (x, i, all) => !actorIds.includes(x) || (i && all[i - 1] >= x),
          )))
    )
      fail(`actor:${id}:place`);
    if (!validLevelQuest(s, id)) fail(`actor:${id}:level-quest`);
    if ((a.minorChart !== undefined || a.minorCounts !== undefined) && !validMinorChart(s, id))
      fail(`actor:${id}:minor-chart`);
    if (!validArcMemory(s, id)) fail(`actor:${id}:arc-memory`);
    if (!validWant(s, id)) fail(`actor:${id}:want`);
    if (
      (a.returnTrail !== undefined && (!Array.isArray(a.returnTrail) || !a.returnTrail.length ||
        a.returnTrail.length > placeIds.length || new Set(a.returnTrail).size !== a.returnTrail.length ||
        a.returnTrail.some((place) => !Object.hasOwn(places, place)))) ||
      a.visited.length > placeIds.length ||
      a.visited.some((place) => !Object.hasOwn(places, place)) ||
      (a.want?.kind === "place" && !Object.hasOwn(places, a.want.target))
    )
      fail(`actor:${id}:visited`);
  }

  const itemCounts = Object.create(null);
  for (const [id, item] of Object.entries(s.items)) {
    if (
      !validWatchItem(s, id, item) ||
      !validBookHolder(id, item.holder) ||
      (!holderIds.has(item.holder) &&
        !(id === "cloth" && (item.holder === "lamp" || item.holder === "bell")))
    )
      fail(`item:${id}:holder`);
    const root = rootHolder(s, id);
    itemCounts[root] = (itemCounts[root] ?? 0) + 1;
    if (
      (!inPlay(item.holder) || !inPlay(s.actors[root]?.place ?? root)) &&
      inPlay(id)
    )
      fail(`item:${id}:active`);
    if (
      !Array.isArray(item.history) ||
      item.history.length > 12 ||
      item.history.some((t) => typeof t !== "string" || t.length > 400)
    )
      fail(`item:${id}:history`);
  }
  for (const actor of actorIds) {
    const allowance = s.sharedMigration?.inventoryAllowances?.[actor];
    const count = itemCounts[actor] ?? 0;
    if (count > (allowance || itemCapacity(s, actor)) || (allowance && allowance !== count)) fail(`actor:${actor}:carried`);
  }
  if (!validRadioItem(s) || !validShears(s) || !validGems(s))
    fail(!validRadioItem(s) ? "radio" : !validShears(s) ? "shears" : "gems");
  const lamp = s.items.lamp,
    oil = s.items.oil;
  if (
    !validLampRoomFuel(lamp) ||
    !Object.hasOwn(places, lamp.fuelPlace) ||
    lamp.fuel !== lamp.fuelRooms * 4 ||
    !Number.isInteger(lamp.fuel) ||
    lamp.fuel < 0 ||
    lamp.fuel > LAMP_FUEL ||
    typeof lamp.lit !== "boolean" ||
    (lamp.lit && lamp.fuel === 0)
  )
    fail("lamp");
  if (Object.hasOwn(oil, "doses")) fail("oil");
  const signal = s.locations.pond.shipSignal;
  if (
    signal !== undefined &&
    (!Number.isInteger(signal) || signal < 0 || signal > 4)
  )
    fail("signal");
  if (
    !Array.isArray(s.log) ||
    s.log.filter((e) => !e?.generated).length > LOG_LIMIT ||
    s.log.filter((e) => e?.generated).length > GENERATED_LOG_LIMIT ||
    s.log.some(
      (e) =>
        !Number.isSafeInteger(e.turn) ||
        e.turn < 0 ||
        e.turn > s.turn ||
        typeof e.text !== "string" ||
        e.text.length > 600 ||
        typeof e.speaker !== "string" ||
        e.speaker.length > 40,
    )
  )
    fail("log");
  if (
    s.eventSeq !== undefined &&
    (!Number.isSafeInteger(s.eventSeq) || s.eventSeq < s.log.length)
  )
    fail("event-seq");
  if (
    s.arrival !== undefined &&
    (!s.arrival ||
      !Number.isSafeInteger(s.arrival.seq) ||
      s.arrival.seq < 1 ||
      s.arrival.seq > s.eventSeq ||
      !Object.hasOwn(places, s.arrival.fromLocationId) ||
      !Object.hasOwn(places, s.arrival.locationId) ||
      s.arrival.fromLocationId === s.arrival.locationId)
  )
    fail("arrival");
  if (!validDisabledPacks(s.disabledPacks)) fail("disabled-packs");
  let seq = 0;
  const verbs = [
    "want_met",
    "accompany",
    "threaten",
    "guard",
    "intercept",
    "attack",
    "retreat",
    "sent-home",
    "move",
    "course",
    "take",
    "drop",
    "craft",
    "gate", "quest", // Rules 133 renamed the sealed card's quest.
    "pack",
    "give",
    "ask",
    "light",
    "snuff",
    "ring",
    "bury",
    "cut",
    "refuel",
    "eat",
    "cover",
    "talk",
    "wake",
    "wait",
    "trade",
    "accept",
    "assist",
    "help",
    "unassist",
    "choose",
    "use",
    "read",
  ];
  const cast = castIds,
    entities = entityIds;
  for (const e of s.log) {
    if (!validHandover(s, e)) fail(`log:${e.seq}:handover`);
    if (!validElysiumEncounterEvent(s, e, packPeople)) fail(`log:${e.seq}:elysium`);
    if (e.seq !== undefined) {
      if (!Number.isSafeInteger(e.seq) || e.seq <= seq || e.seq > s.eventSeq)
        fail(`log:${e.seq}:seq`);
      seq = e.seq;
    }
    if (e.kind !== undefined && !LOG_KINDS.includes(e.kind)) fail(`log:${e.seq}:kind`);
    if (
      e.witnesses !== undefined &&
      (!Array.isArray(e.witnesses) ||
        e.witnesses.length > actorIds.length + ids.length ||
        e.witnesses.some((id) => !cast.has(id)))
    )
      fail(`log:${e.seq}:witnesses`);
    if (e.entityId != null && !entities.has(e.entityId)) fail(`log:${e.seq}:entity`);
    if (e.fromLocationId != null && !Object.hasOwn(places, e.fromLocationId))
      fail(`log:${e.seq}:from`);
    if (e.generated !== undefined && e.generated !== true) fail(`log:${e.seq}:generated`);
    for (const field of ["departureTo", "arrivalFrom"])
      if (
        e[field] !== undefined &&
        (!e.generated ||
          e.kind !== "dialogue" ||
          !actorIds.includes(e.actorId) ||
          !Object.hasOwn(places, e[field]) ||
          e[field] === e.locationId)
      )
        fail(`log:${e.seq}:speech-move`);
    if (e.departureTo && e.arrivalFrom) fail(`log:${e.seq}:speech-move`);
    if (e.actorId != null && !actorIds.includes(e.actorId)) fail(`log:${e.seq}:actor`);
    if (e.locationId != null && !Object.hasOwn(places, e.locationId)) fail(`log:${e.seq}:location`);
    if (e.verb != null && !verbs.includes(e.verb) && !isPackHookVerb(e.verb))
      fail(`log:${e.seq}:verb`);
    if (!validCraftEvent(s, e)) fail(`log:${e.seq}:craft`);
    if (!validListenerEvent(s, e)) fail(`log:${e.seq}:listener-event`);
    if (
      e.verb === "craft" &&
      (!places[e.locationId] ||
        (!holderIds.has(e.holderId) && !ids.includes(e.holderId)))
    )
      fail(`log:${e.seq}:craft`);
    if (e.receipt !== undefined) fail(`log:${e.seq}:receipt`);
    if (
      (e.outcome !== undefined && !OUTCOMES.includes(e.outcome)) ||
      (e.droppedItemIds !== undefined &&
        (!Array.isArray(e.droppedItemIds) ||
          e.droppedItemIds.some((id) => !ids.includes(id))))
    )
      fail(`log:${e.seq}:outcome`);
    if (e.verb === "choose") {
      const pack = packDefinition(e.packId),
        choice = pack?.choices.find((c) => c.id === e.choiceId);
      if (
        !choice ||
        !humanAvatar(e.actorId) ||
        e.targetId !== choice.subject ||
        e.locationId !== choice.at ||
        s.packs[e.packId].receipts[e.choiceId] !== e.turn
      )
        fail(`log:${e.seq}:choose`);
    } else if (e.packId !== undefined || e.choiceId !== undefined) fail(`log:${e.seq}:choose`);
    if (e.destinationId != null && !Object.hasOwn(places, e.destinationId))
      fail(`log:${e.seq}:destination`);
    if (e.accepted !== undefined && typeof e.accepted !== "boolean") fail(`log:${e.seq}:accepted`);
    if (
      (e.rest !== undefined && (e.rest !== "long" || e.verb !== "wait")) ||
      (e.sleep !== undefined && (e.sleep !== true || e.verb !== "wait")) ||
      (e.dream !== undefined &&
        (e.dream === "reading"
          ? e.verb !== "accept" || !humanAvatar(e.actorId) || e.generated ||
            !Array.isArray(e.witnesses) || e.witnesses.length !== 1 || e.witnesses[0] !== e.actorId
          : !DREAMS.includes(e.dream) || e.rest !== "long")) ||
      (e.woke !== undefined &&
        (!WAKE_REASONS.includes(e.woke) || e.verb !== "wait")) ||
      (e.guards !== undefined &&
        (e.verb !== "wait" || !Object.hasOwn(places, e.guards)))
    )
      fail(`log:${e.seq}:rest`);
    if (
      e.reason !== undefined &&
      (!REFUSED_VERBS.includes(e.verb) ||
        e.accepted !== false ||
        !REFUSAL_REASONS.includes(e.reason))
    )
      fail(`log:${e.seq}:reason`);
    if (
      e.wantId !== undefined &&
      (e.reason !== "wants-something-else" ||
        ![ids, actorIds, Object.keys(places)].some((all) =>
          all.includes(e.wantId),
        ))
    )
      fail(`log:${e.seq}:wantId`);
    if (
      e.verb === "accompany" &&
      (!actorIds.includes(e.actorId) ||
        !actorIds.includes(e.targetId) ||
        e.targetId === e.actorId ||
        !Object.hasOwn(places, e.destinationId) ||
        !Object.hasOwn(places, e.fromLocationId) ||
        e.destinationId === e.fromLocationId ||
        typeof e.accepted !== "boolean" ||
        e.locationId !== (e.accepted ? e.destinationId : e.fromLocationId))
    )
      fail(`log:${e.seq}:accompany`);
    if (e.itemId != null && !ids.includes(e.itemId)) fail(`log:${e.seq}:item`);
    if (e.receiveId != null && !ids.includes(e.receiveId)) fail(`log:${e.seq}:receive`);
    if (
      e.sharedWithIds !== undefined &&
      (e.verb !== "eat" ||
        !Array.isArray(e.sharedWithIds) ||
        !e.sharedWithIds.length ||
        e.sharedWithIds.some((id) => !actorIds.includes(id) || id === e.actorId))
    )
      fail(`log:${e.seq}:shared-with`);
    if (
      (e.verb === "want_met") !== (e.wantMet !== undefined) ||
      (e.wantKey !== undefined &&
        (e.verb !== "want_met" ||
          typeof e.wantKey !== "string" ||
          e.wantKey.length > 600 ||
          !e.wantKey.startsWith(
            `${e.actorId}:${e.wantMet?.kind}:${e.wantMet?.target}:`,
          ))) ||
      (e.ownerId !== undefined &&
        (e.verb !== "want_met" || !entities.has(e.ownerId))) ||
      (e.questXp !== undefined &&
        (e.verb !== "want_met" ||
          !Number.isInteger(e.questXp) ||
          e.questXp < 2 ||
          e.questXp > levelTier(Infinity).rank + 1)) ||
      (e.wantMet !== undefined &&
        (!e.wantMet ||
          Object.keys(e.wantMet).length !== 2 ||
          !WANT_KINDS.includes(e.wantMet.kind) ||
          !actorIds.includes(e.actorId) ||
          (e.wantMet.kind === "connect"
            ? e.wantMet.target !== CONNECT_TARGET
            : !entities.has(e.wantMet.target))))
    )
      fail(`log:${e.seq}:want-met`);
    if (e.targetId != null && !entities.has(e.targetId)) fail(`log:${e.seq}:target`);
    if (e.light !== undefined && typeof e.light !== "boolean") fail(`log:${e.seq}:light`);
    if (
      e.cast !== undefined &&
      (!Array.isArray(e.cast) ||
        e.cast.length > actorIds.length ||
        new Set(e.cast).size !== e.cast.length ||
        e.cast.some((id) => !actorIds.includes(id)))
    )
      fail(`log:${e.seq}:cast`);
    if (
      e.items !== undefined &&
      (!Array.isArray(e.items) ||
        e.items.length > ids.length ||
        e.items.some(
          (item) =>
            !item || !ids.includes(item.id) || !entities.has(item.holder),
        ))
    )
      fail(`log:${e.seq}:items`);
  }
  validatePackHooks(s, fail);
  return s;
}
