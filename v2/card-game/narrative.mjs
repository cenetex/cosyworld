import { solarForm } from "./solar-forms.mjs";
import { LAMP_ROOM_LIMIT } from "./lamp-room-fuel.mjs";
import { houseOf, houses, soulBearer, spiritRequest, askPrice, firstLoafFacts, AJAX, firstTrust, aetherShade, ajaxOfferingReceipts, dreamAt, learningFacts, listenerDeal, knowledgeDisclosures, knowledgeFacts, nativeDisclosure, elysiumTalk, isElysiumModel, isLegacyElysiumLine, isLegacyElysiumSpeech, legacyElysiumName, validElysiumName, coordinateNarrative, coordinateTemperament, isCoordinateResident, expressionKind, validExpression, wantFact, wantHeard, BOARDY, boardyFacts, recitalContext, recitalFacts, hasMotives, motiveFacts, tastes, dialogueCast, sceneChanges, speechMemories, validReflection, saveReflection, locationWeather, profiles, entityActive, packEntity, packDefinitions, packFacts, packNarration, packPeople, packSceneFacts, observableStates, packOf, packThings, rumourWords, currentActor, addLog, carried, itemPlace, rootHolder, exits, nameOf, validateWorld, standoffFor, fightersOf, placeText, places, things, laneTalkFacts, sealedWays, REFUSED_VERBS, willingToGive, expects, hasSpace, isDoomCard, ownsGuardShield, packGiveChoice, canTrade, applyTalkDisclosure, controlledByHuman, residentAvatar, knownActors, wantOf, stepGoal, guardedFrom, hasTemperament, variantOf, reflectionDue, playedEntry, speechOccasions, heldItem, residentForm, fateTraits, canonicalFate, voiced, foresight, itemDesireOf, placeDesireOf, itemRoleKey, placeRoleKey, oathNarrativeFacts, wrathNarrativeFacts, odysseyNarrativeFacts, labyrinthNarrativeFacts, wantWords, sceneOf, drawnTo, asideWant, withReads } from "./rules.mjs";
import { locationDaylight, nightLightDescription } from "./daylight.mjs";
import { waySaid } from "./branch-ways.mjs";
import {
  forgetCovered,
  forgetUnfound,
  groundedInner,
  knowsPackChoice,
} from "./speech-knowledge.mjs";
import { found } from "./world/found.mjs";
import { betweenUs } from "./between-us.mjs";
import { listenerOf, perception } from "./perception.mjs";
import { placeEvidence } from "./place-evidence.mjs";
import { battleEvents, battleFacts } from "./battle-context.mjs";
import { moodFact } from "./mood.mjs";
import { bondsOf, keepFeeling } from "./feelings.mjs";

const SENSES = ["blind"];
export function sensesOf(world, id) {
  const senses = fateTraits(world, id).senses ?? packPeople[id]?.senses ?? [];
  return senses.filter((sense) => SENSES.includes(sense));
}
const cursesOf = (world, id) => [...new Set([...sensesOf(world, id),
  ...Object.keys(world.actors[id]?.curses ?? {}).map(canonicalFate)])];
export const seedOf = (world, id) => {
  const form = solarForm(world, id);
  if (form?.name) return `In this mortal form I am ${form.name === "Helen" ? "Helen of Troy, also called Helena" : form.name}.`;
  return residentForm(world, id)?.seed ?? null;
};

function refusalFact(played) {
  const asked =
    played.verb === "ask"
      ? `request for ${nameOf(played.itemId)}`
      : played.verb === "accompany"
        ? `invitation to ${nameOf(played.destinationId)}`
        : `offer of ${nameOf(played.itemId)}`;
  return `${nameOf(played.targetId)} refused ${nameOf(played.actorId)}'s ${asked} (refusal: ${played.reason || "wants-something-else"}). Nothing changed.`;
}

// Capture the resolved turn separately from wishes and remembered speech.
export function turnOutcome(world, talkFrom = null) {
  const hand = (id) => world.actors[id]?.sleeping ? null : heldItem(world, id);
  const events = world.log.filter(
    (entry) => entry.turn === world.turn && !entry.generated,
  );
  const played = playedEntry(world);
  // A want met by this play reaches the scene as an outcome of the card.
  const wantMet =
    played &&
    events.find(
      (entry) => entry.verb === "want_met" && entry.actorId === played.actorId,
    )?.wantMet;
  const here = world.actors[currentActor(world)].place;
  const shade = aetherShade(world, currentActor(world));
  const known = knownActors(world);
  // The original table has a small, fixed cast. Packs can contain a whole
  // repertoire: send only local witnesses, the chosen partner and travellers.
  const actorIds = [
    ...new Set([
      currentActor(world),
      played?.targetId,
      shade,
      ...known.filter((id) => world.actors[id].place === here),
      ...sceneChanges(world).map((change) => change.actorId),
      ...(!packEntity(here) ? known.filter((id) => !packEntity(id)) : []),
    ]),
  ]
    .filter(
      (id) =>
        (id === shade || (known.includes(id) && entityActive(world, id))) &&
        Boolean(world.actors[id]) &&
        (id === currentActor(world) ||
          !world.controlledActors?.includes(id) ||
          world.presentActors?.includes(id)),
    )
    .slice(0, 8);
  const relevantItems = [
    ...new Set([
      played?.itemId,
      played?.receiveId,
      ...actorIds.map(hand),
      ...Object.keys(world.items).filter((id) =>
        actorIds.includes(rootHolder(world, id)),
      ),
      ...Object.keys(world.items).filter((id) => itemPlace(world, id) === here),
      ...(!world.opening && !packEntity(here)
        ? Object.keys(world.items).filter((id) => !packEntity(id))
        : []),
    ]),
  ]
    .filter((id) => world.items[id] && entityActive(world, id))
    .slice(0, 24);
  const last = played?.verb === "wait" && !played.sleep && world.log.findLast(e =>
    !e.generated && e.kind === "action" && e.actorId === played.actorId && e.turn < world.turn);
  const refusedAsk = last?.verb === "ask" && last.accepted === false &&
    last.turn === world.turn - 1 && last.locationId === here &&
    actorIds.includes(last.targetId) && world.actors[last.targetId].place === here &&
    relevantItems.includes(last.itemId) && world.items[last.itemId].holder === last.targetId &&
    { requester: last.actorId, holder: last.targetId, item: last.itemId };
  const observations = observableStates(world, [...actorIds, ...relevantItems]);
  const lampFuel = observations.some(o => o.id === "lamp-flame") &&
    Number.isInteger(world.items.lamp.fuelRooms) &&
    visibleItem(world, currentActor(world), "lamp", here) &&
    { charges: world.items.lamp.fuelRooms, capacity: LAMP_ROOM_LIMIT };
  const blindTalk = actorIds.includes(talkFrom) &&
    [currentActor(world), talkFrom].some(id => sensesOf(world, id).includes("blind"));
  return {
    ...(blindTalk && { talkFrom }),
    ...(refusedAsk && { refusedAsk }),
    card: {
      kind: played?.verb || (world.turn ? "wait" : "arrive"),
      target: played?.targetId || null,
      item: played?.itemId || null,
      receive: played?.receiveId || null,
      destination: played?.destinationId || null,
      accepted: played?.accepted ?? null,
      ...(wantMet ? { wantMet: structuredClone(wantMet) } : {}),
    },
    avatars: actorIds.map((id) => {
      const actor = world.actors[id];
      const movement = events.findLast(
        (entry) =>
          entry.fromLocationId &&
          entry.fromLocationId !== entry.locationId &&
          entry.locationId === actor.place &&
          (entry.actorId === id ||
            (entry.verb === "accompany" &&
              entry.accepted &&
              entry.targetId === id)),
      );
      const shared = movement?.verb === "accompany" && movement.accepted;
      return {
        id,
        location: id === shade ? here : actor.place,
        holding: carried(world, id),
        heldItem: hand(id),
        travel: movement
          ? {
              from: movement.fromLocationId,
              to: movement.locationId,
              companions: shared
                ? [movement.actorId, movement.targetId].filter(
                    (other) => other !== id,
                  )
                : [],
            }
          : null,
      };
    }),
    items: relevantItems.map((id) => ({
      id,
      holder: world.items[id].holder,
      location: itemPlace(world, id),
    })),
    observations,
    ...(lampFuel && { lampFuel }),
  };
}

function relevantToDialogue(world, listener, played, desire) {
  const subjects = new Set([listener, played.itemId, played.receiveId,
    ...desire.items, ...desire.avatars, desire.location].filter(Boolean));
  const events = new Map(world.log.map((entry) => [entry.seq, entry]));
  return (fact) => {
    const source = fact.source;
    if (source.kind === "claim")
      return [source.about, source.book, source.author].some((id) => subjects.has(id));
    const event = source.kind === "event" || source.kind === "repair"
      ? events.get(source.eventSeq) : null;
    return [source.actorId, event?.targetId, event?.itemId, event?.receiveId]
      .some((id) => subjects.has(id));
  };
}

// An avatar does not retell its own earlier deed ("I threatened the Keeper
// over the Bell") unless this Talk tells it (#1850). A fact "Between us"
// retells in the speaker's own words is not said twice either.
function pastDeedsAside(world, id, telling, retold = [], relevant) {
  const known = world.knowledge?.known?.[id];
  if (!known) return world;
  const keep = Object.fromEntries(
    Object.entries(known).filter(([factId]) => {
      const fact = world.knowledge.facts[factId];
      const source = fact?.source;
      return (
        telling.includes(factId) ||
        (source?.kind !== "quest" && !retold.includes(factId) && (!relevant || (fact && relevant(fact))) &&
          (source?.kind !== "event" ||
            source.actorId !== id ||
            source.turn >= world.turn))
      );
    }),
  );
  const knowledge = {
    ...world.knowledge,
    known: { ...world.knowledge.known, [id]: keep },
  };
  return { ...world, knowledge };
}

// A persona that names an item its avatar was never near stays out.
function groundedLife(world, id) {
  const life = world.memories[id].innerLife;
  if (!life) return null;
  return {
    ...life,
    persona: life.persona && groundedInner(world, id, life.persona) ? life.persona : null,
    dreams: life.dreams.filter(({ text }) => text !== null)
      .map(({ turn, text, signed }) => ({ turn, text, ...(signed ? { signed } : {}) })),
  };
}

function wayFacts(world, place) {
  const actor = currentActor(world);
  if (world.actors[actor]?.place !== place) return [];
  const shut = sealedWays(world, actor).map((r) => r.to);
  const open = exits(world, place, actor);
  // A guarded way (rules 100) is told the same way from both sides: shut
  // while its guard bars it, open once lifted or while he is away.
  const ways = [
    ...packDefinitions
      .flatMap((pack) => pack.routes || [])
      .filter((r) => r.sealed && r.from === place)
      .map((r) => r.to),
    ...guardedFrom(place),
  ];
  return [...new Set(ways)]
    .filter((to) => shut.includes(to) || open.includes(to))
    .map((to) => ({
      to,
      line: shut.includes(to)
        ? `The way to ${nameOf(to)} is shut.`
        : `The way to ${nameOf(to)} is open.`,
    }));
}

function visibleItem(world, observer, item, location) {
  const here = world.actors[observer]?.place ?? location;
  const owner = rootHolder(world, item);
  return itemPlace(world, item) === here && (owner === observer || owner === here ||
    (!world.actors[owner]?.sleeping && world.items[item].holder === owner && heldItem(world, owner) === item));
}

// A resident knows its own answer, not someone else's private inventory.
function exchangeFacts(world, speaker, played) {
  const partner = played?.targetId === speaker ? played.actorId : currentActor(world);
  const here = world.actors[speaker]?.place;
  if (
    !world.actors[partner] || partner === speaker ||
    world.actors[partner].place !== here ||
    controlledByHuman(world, speaker) || residentAvatar(world, speaker) ||
    world.actors[speaker]?.sleeping || world.actors[partner]?.sleeping
  ) return [];
  const owned = carried(world, speaker).filter(
    (item) => world.items[item].holder === speaker && entityActive(world, item),
  );
  const items = [...new Set([
    played?.itemId, played?.receiveId, heldItem(world, speaker), ...owned,
  ])].filter((item) => owned.includes(item)).slice(0, 3);
  const payments = carried(world, partner).filter(
    (item) => world.items[item].holder === partner && entityActive(world, item) &&
      visibleItem(world, speaker, item, here),
  );
  return items.flatMap((item) => {
    const price = askPrice(world, speaker, partner, item);
    const given = willingToGive(world, speaker, item, partner);
    const facts = [given
      ? `If ${nameOf(partner)} asked me for ${nameOf(item)}, I would agree to give it.`
      : `If ${nameOf(partner)} asked me for ${nameOf(item)}, I would refuse to give it.`];
    if (price && !given)
      facts.push(`I would trade my ${nameOf(item)} for ${nameOf(price)}.`);
    const offers = payments.filter((payment) => canTrade(world, partner, payment, item));
    for (const payment of offers)
      facts.push(`I would accept ${nameOf(payment)} from ${nameOf(partner)} in trade for my ${nameOf(item)} now.`);
    if (payments.length && !offers.length)
      facts.push(`No item ${nameOf(partner)} is showing me would make me trade ${nameOf(item)} now.`);
    return facts;
  });
}

function takeFacts(world, speaker, played) {
  const player = currentActor(world);
  const partner = played?.targetId === speaker ? played.actorId
    : speaker === player ? played?.targetId : player;
  const here = world.actors[speaker]?.place;
  if (
    !world.actors[partner] || partner === speaker || world.actors[partner].place !== here ||
    world.actors[speaker]?.sleeping || world.actors[partner].sleeping
  ) return [];
  const item = heldItem(world, partner);
  if (!item || world.items[item].holder !== partner || !entityActive(world, item) ||
      isDoomCard(item) || ownsGuardShield(partner, item) ||
      world.standoffs.some((fight) => fight.location === here)) return [];
  const give = { kind: "give", actor: partner, item, target: speaker };
  const choice = packGiveChoice(world, give);
  if (!choice && !hasSpace(world, speaker, item))
    return [`My hands are full, so I can't take ${nameOf(item)} from ${nameOf(partner)} now.`];
  if (controlledByHuman(world, speaker) || residentAvatar(world, speaker)) return [];
  return [choice || expects(world, give)
    ? `If ${nameOf(partner)} offered me ${nameOf(item)}, I would take it.`
    : `If ${nameOf(partner)} offered me ${nameOf(item)}, I would not take it.`];
}

function quietAlone(world, cast, state) {
  const actor = currentActor(world);
  const { played, present, location } = cast;
  if (
    state.scenery ||
    state.speakers.length !== 1 ||
    state.speakers[0] !== actor ||
    state.occasion !== "first_wait" ||
    played?.verb !== "wait"
  )
    return false;
  const last = world.log.findLast(
    (entry) =>
      entry.generated &&
      entry.kind === "dialogue" &&
      !isLegacyElysiumLine(entry) &&
      profiles[entry.actorId]?.kind === "avatar",
  );
  if (last?.actorId !== actor) return false;
  const noticed = perception(world, actor, {
    speakers: [actor],
    entries: [],
    actor,
    present,
    desire: null,
    location,
  }).arrival;
  return !(noticed?.gone || noticed?.came || noticed?.first);
}

function moodNote(world, id) {
  const state = world.actors[id],
    mood = variantOf(world, id);
  return state.awake
    ? `Awake.${state.wakeCause ? ` First woken by ${state.wakeCause}.` : ""} ${mood.note}`
    : mood.note;
}
function favourFact(world, id, among = null) {
  const helpers = Object.entries(world.actors[id].trust)
    .filter(([other, n]) => n > firstTrust(id, other) && (!among || among.includes(other)))
    .map(([other]) => nameOf(other));
  return helpers.length
    ? `Owes a favour to ${helpers.join(" and ")}; willing to share a spare or take a detour with them.`
    : null;
}
export const talkKnowledge = (world, id, telling, retold, limit, scene, relevant) =>
  knowledgeFacts(pastDeedsAside(world, id, telling, retold, relevant), id, nameOf, telling, limit, scene);
export function residentKnowledge(world, id) {
  const place = world.actors[id].place;
  const scene = [
    place,
    ...Object.keys(world.actors).filter((other) => world.actors[other].place === place),
    ...Object.keys(world.items).filter((item) => itemPlace(world, item) === place),
  ];
  return talkKnowledge(world, id, [], [], Math.max(2, 16 - ownFacts(world, id).length), scene);
}
export function residentScene(world, id) {
  const place = world.actors[id].place;
  const live = (all, key, at) =>
    Object.keys(all).filter((other) => other !== id && all[other][key] === at && entityActive(world, other));
  return { here: live(world.actors, "place", place), holds: live(world.items, "holder", id), items: live(world.items, "holder", place) };
}
export function ownFacts(world, id) {
  const place = world.actors[id].place;
  const here = Object.keys(world.actors).filter(
    (other) => other !== id && world.actors[other].place === place,
  );
  return [
    wantFact(world, id, nameOf, id),
    favourFact(world, id, here),
    hasTemperament(id) ? moodNote(world, id) : null,
  ].filter(Boolean);
}
const roleCap = (role) =>
  role && role !== "natural" ? `${role[0].toUpperCase()}${role.slice(1)}` : "";
const actorSeen = (world, viewer, location, target) =>
  target === viewer || world.actors[target]?.place === location ||
  (world.actors[viewer]?.talked ?? []).includes(target);

function itemDesireFact(world, id, viewer, location, isCovered) {
  const d = itemDesireOf(world, id);
  if (!d?.target || isCovered?.(d.target)) return "";
  const visited = world.actors[viewer]?.visited ?? [];
  const seen = d.kind === "holder"
    ? actorSeen(world, viewer, location, d.target)
    : d.kind === "visit" && visited.includes(d.target);
  if (!seen) return "";
  const role = roleCap(itemRoleKey(world, id));
  return `Pulls toward ${nameOf(d.target)}${role ? ` (${role})` : ""}.`;
}

function itemStateFacts(world, id) {
  const item = world.items[id], facts = [];
  if (id === "lamp")
    facts.push(
      `${item.fuel === 0 ? "Empty" : (item.fuelRooms === 1 || (item.fuelRooms === undefined && item.fuel <= 3)) ? "Running low on oil" : "Has oil"}; ${item.lit ? "lit" : "unlit"}.`,
    );
  if (things[id]?.refuels)
    facts.push(
      `Full. Held with an empty ${nameOf(things[id].refuels)}, it fills it and ${!packThings[id] && things[id].home ? `goes back to ${nameOf(things[id].home)}` : "is used up"}.`,
    );
  if (id === "cloth") facts.push(`Touches: ${nameOf(item.holder)}.`);
  return facts;
}

function carriedFacts(world, speaker, isCovered, knownFacts) {
  const actor = world.actors[speaker];
  if (actor.sleeping) return [];
  const hand = heldItem(world, speaker);
  const active = [], pulls = [], state = [];
  for (const id of new Set([hand, ...carried(world, speaker)])) {
    if (!id || isCovered?.(id) || !entityActive(world, id) || packPeople[speaker]?.doomCard === id) continue;
    const cue = (text) => `${nameOf(id)}: ${text}`;
    const maze = labyrinthNarrativeFacts(world, id);
    active.push(...oathNarrativeFacts(world, id, nameOf).map(cue), ...maze.map(cue));
    const pull = !maze.length && itemDesireFact(world, id, speaker, actor.place, isCovered);
    if (pull) pulls.push(cue(pull));
    if (id === hand) {
      const past = world.items[id].history?.findLast((line) => line.trim() && !/ carried it to /.test(line));
      if (past && !knownFacts.some((fact) => fact.includes(past.replace(/^Turn \d+: /, ""))))
        active.unshift(cue(past));
      state.push(...itemStateFacts(world, id).map(cue));
    }
  }
  const facts = [...active, ...pulls, ...state].slice(0, 2);
  if (!facts.length) return [];
  const hidden = (id) => {
    if (isCovered?.(id)) return true;
    if (id === speaker || id === actor.place || world.actors[id]?.place === actor.place) return false;
    if (world.items[id]) {
      const place = itemPlace(world, id);
      return place !== actor.place && actor.visited && !actor.visited.includes(place);
    }
    return !found(world, speaker, id);
  };
  return forgetCovered(world, {
    location: actor.place, speakers: [speaker], events: [], conversation: [],
    entities: [{ id: speaker, facts, memories: [] }],
  }, hidden).entities[0]?.facts ?? [];
}

function placeDesireFact(world, id, viewer, location, isCovered) {
  const d = placeDesireOf(world, id);
  const role = roleCap(placeRoleKey(world, id));
  const visited = world.actors[viewer]?.visited ?? [];
  if (d && !d.classic && d.target && !isCovered?.(d.target)) {
    const at = d.kind === "item" ? itemPlace(world, d.target) : null;
    const seen = d.kind === "visitor"
      ? actorSeen(world, viewer, location, d.target)
      : d.kind === "item" && Boolean(at) && (at === location || visited.includes(at));
    if (seen) return `Longs for ${nameOf(d.target)}${role ? ` (${role})` : ""}.`;
  }
  return role ? `${role} ground.` : "";
}

function talkGoal(world, id, heard) {
  const want = world.actors[id]?.want;
  if (!heard) return null;
  if (want?.from?.startsWith("quest:")) return { kind: "taken", text: wantWords(want) };
  const scene = sceneOf(world, id), drawn = drawnTo(world, id);
  const said = wantFact({ ...world, actors: { ...world.actors, [id]: { ...world.actors[id], want: scene } } }, id, nameOf);
  if (typeof said !== "string" || !said.startsWith("I want ")) return null;
  const text = said.slice("I want ".length).replace(/\.$/u, "").replace(/^you to /u, "for you to ") +
    (scene?.step?.verb === "eat" && scene.step.with ? ` with ${nameOf(scene.step.with)}` : "") +
    (drawn ? `; ${nameOf(drawn)} has it in hand, and I go where it goes` : "");
  const later = asideWant(world, id);
  const after = later && wantFact({ ...world, actors: { ...world.actors,
    [id]: { ...world.actors[id], want: later } } }, id, nameOf);
  return { kind: "want", text,
    ...(typeof after === "string" && after.startsWith("I want ") && { after: after.replace(/\.$/u, "") }) };
}

function goalField(world, id, heard) {
  const goal = talkGoal(world, id, heard);
  return goal ? { goal } : {};
}

function talkQuestion(world, id, listener, desire, noticed, rumour, isCovered) {
  const target = desire.avatars[0] ?? desire.items[0];
  if (!target || isCovered?.(target) || !found(world, id, target) || noticed.pull) return null;
  const here = world.actors[id].place;
  if (world.actors[target] ? world.actors[target].place === here : visibleItem(world, id, target, here)) return null;
  const report = rumour?.subject === target && rumour;
  if (report?.teller === listener || report?.kind === "gone") return null;
  if (noticed.seen || report) return `I can ask ${nameOf(listener)} for more recent news of ${nameOf(target)}.`;
  return `I can ask ${nameOf(listener)} where to find ${nameOf(target)}.`;
}

const LISTENER_READING = "The Listener gives a short reading and offers a face-down card. Its face stays hidden.";

export function narrativeContext(world, action = null, isCovered = null, remaining = false) {
  const cast = dialogueCast(world, action);
  const original = typeof remaining === "object" ? remaining : null;
  if (original) cast.ids = [...new Set([cast.location,
    ...original.speakers.filter((id) => cast.audience.includes(id)),
    ...(cast.localItems.includes(original.focus) ? [original.focus] : []),
    ...cast.ids])].slice(0, 8);
  const {
    location,
    beforeFirstLight,
    known,
    present,
    localItems,
    changes,
    played,
    ids,
  } = cast;
  const shade = aetherShade(world, currentActor(world));
  const occasionState = speechOccasions(world, cast);
  const { occasion } = occasionState;
  const speakers = original
    ? original.speakers.filter((id) => ids.includes(id))
    : quietAlone(world, cast, occasionState)
      ? []
      : occasionState.speakers;
  const { scenery, focus } = original || occasionState;
  const battle = battleEvents(world, played);
  const resting =
    played?.verb !== "claim" &&
    ((!speakers.length && !scenery && !focus) || speakers[0] === cast.resting)
      ? cast.resting
      : null;
  const rest = resting ? cast.rest : null;
  const defeated =
    cast.defeat &&
    `${nameOf(currentActor(world))} was beaten by ${nameOf(cast.defeat)} and came to at ${nameOf(location)}.`;
  const actionEntry = playedEntry(world);
  const disclosures = knowledgeDisclosures(
    world,
    speakers,
    ids,
    location,
    actionEntry?.seq,
  );
  const told = (id) =>
    disclosures.filter((d) => d.speaker === id).map((d) => d.factId);
  const eventEntries = world.log
    .filter(
      (entry) =>
        entry.turn === world.turn &&
        !entry.generated &&
        !nativeDisclosure(entry) &&
        (!entry.consequence ||
          entry.witnesses?.includes(currentActor(world))) &&
        (entry.locationId === location ||
          entry.fromLocationId === location ||
          entry.witnesses?.includes(currentActor(world))),
    )
    .slice(-8);
  const deal = listenerDeal(world, currentActor(world));
  const events = eventEntries.map((entry) => entry === deal
    ? `${entry.text} ${LISTENER_READING}` : entry.text);
  const wayLines = wayFacts(world, location);
  const ways = (id) =>
    wayLines.filter(({ to }) => waySaid(world, id, to)).map(({ line }) => line);
  // The server still verifies a saved introduction as proof of learning the name.
  // Other scripted replies have no place in recent conversation.
  const pair = played?.verb === "talk" ? [played.actorId, played.targetId] : null;
  const otherTalks = pair && new Set(world.log
    .filter(e => e.kind === "action" && e.verb === "talk" &&
      !(pair.includes(e.actorId) && pair.includes(e.targetId)))
    .flatMap(e => [`${e.turn}:${e.actorId}`, `${e.turn}:${e.targetId}`]));
  const conversation = beforeFirstLight
    ? []
    : world.log
        .filter(
          (entry) =>
            entry.generated &&
            entry.kind === "dialogue" &&
            !entry.silent &&
            !otherTalks?.has(`${entry.turn}:${entry.actorId}`) &&
            (!pair || pair.every(id => id === entry.actorId || (entry.witnesses ?? entry.cast)?.includes(id))) &&
            (!isLegacyElysiumLine(entry) || legacyElysiumName(entry.text)) &&
            profiles[entry.actorId]?.kind === "avatar" &&
            entry.locationId === location &&
            (entry.turn < world.turn || (remaining && entry.turn === world.turn)),
        )
        .slice(pair ? -16 : -6)
        .map(({ actorId, text, cast, witnesses, elysiumName }) => ({
          actorId,
          text,
          ...(elysiumName !== undefined && { elysiumName }),
          witnesses: [
            ...new Set([actorId, ...(witnesses ?? cast ?? [])]),
          ],
        }));
  const elysiumCoordinate = coordinateNarrative(world, location);
  const context = {
    revision: world.revision,
    turn: world.turn,
    outcome: turnOutcome(world, occasionState.talkFrom),
    location,
    scenery,
    focus: ids.includes(focus) ? focus : null,
    speakers,
    ...(occasion ? { occasion } : {}),
    resting,
    ...(rest ? { rest } : {}),
    // What the long rest dreamed by the rules, the only time a dream is due.
    ...(rest && cast.dream ? { dream: cast.dream } : {}),
    ...(disclosures.length ? { disclosures } : {}),
    action:
      played?.text ||
      (world.turn
        ? `${nameOf(currentActor(world))} waits and watches the cast.`
        : null),
    events,
    conversation,
    ...(speakers.length && { bonds: bondsOf(world, [...new Set([currentActor(world), played?.targetId, ...speakers])]
      .filter((id) => world.actors[id]), cursesOf) }),
    ...(elysiumCoordinate && { elysiumCoordinate }),
    ...(played?.verb === "talk" && world.elysiumEncounters?.[played.targetId]?.scatteredAt
      ? { elysiumTokenScattered: true }
      : {}),
    entities: ids.map((id) => {
      const kind = profiles[id].kind;
      if (kind === "location" && isCovered?.(id))
        return { id, facts: [], desire: null, memories: [], previous: null };
      const knownChoice = kind === "avatar"
        ? (pack, choice) => knowsPackChoice(world, id, pack, choice)
        : undefined;
      // The place keeps the established account. A traveler needs evidence.
      const continuity =
        !isCovered?.(location) &&
        (kind === "location" || id === currentActor(world))
          ? packSceneFacts(world, location, knownChoice)
          : [];
      const listener = listenerOf(speakers, id, currentActor(world));
      const partner = pair?.includes(id) ? pair.find(other => other !== id) : null;
      const heard = kind === "avatar" && wantHeard(world, played, id, currentActor(world));
      const want = heard ? wantOf(world, id) : null;
      const cause = want && world.actors[id]?.rumours?.find((r) => r.subject === want.target);
      const dreamCard = cast.dream === "glimpse" && id === resting
        ? dreamAt(world, id, cast.dreamTurn)?.card ?? world.actors[id]?.glimpse?.id
        : null;
      const glimpsed = dreamCard ? `In a dream, a glimpse: ${nameOf(dreamCard)}.` : null;
      const between = beforeFirstLight
        ? { entries: [], retold: [] }
        : betweenUs(world, id, speakers, nameOf, otherTalks);
      const temperament = coordinateTemperament(world, id);
      const bearer = id === shade && world.actors[id]?.fate && soulBearer(world, id);
      const facts = [
        ...firstLoafFacts(world, id, nameOf),
        ...(id === AJAX && id === shade ? ajaxOfferingReceipts(world) : []),
        ...(bearer && bearer !== id ? [`My star shines in the ${houses[houseOf(world, id)]} with ${nameOf(bearer)}.`] : []),
        ...(id === shade ? [spiritRequest(world, id, nameOf)].filter(Boolean) : []),
        ...(glimpsed ? [glimpsed] : []),
        ...foresight(world, id, nameOf, played?.verb === "talk" && played.targetId === id ? played.actorId : null),
        ...(cause
          ? [rumourWords(world, cause, {
              name: nameOf,
              world: (thing) => packOf(thing)?.name,
              legend: (thing) => packThings[thing]?.legend,
            })]
          : []),
        ...(world.mythic?.oaths ? oathNarrativeFacts(world, id, nameOf) : []),
        ...odysseyNarrativeFacts(world, id, nameOf),
        ...labyrinthNarrativeFacts(world, id),
        ...wrathNarrativeFacts(world, id, nameOf),
        ...(kind === "avatar" && !beforeFirstLight ? exchangeFacts(world, id, played) : []),
        ...(kind === "avatar" && !beforeFirstLight && speakers.includes(id) ? takeFacts(world, id, played) : []),
        null,
        ...(id === BOARDY ? boardyFacts(world, nameOf) : []),
        ...(temperament ? [temperament] : []),
        ...recitalFacts(world, packDefinitions, id),
        ...(kind === "avatar" ? laneTalkFacts(world, id) : []),
        ...learningFacts(world, id, nameOf),
        ...[...packFacts(world, id, knownChoice), ...continuity]
          .filter((fact, index, all) => all.indexOf(fact) === index)
          .slice(-4),
        ...(kind === "location" ? packNarration(world, id) : []),
      ];
      let desire = null;
      if (kind === "avatar") {
        facts.unshift(...battleFacts(world, id, battle, nameOf));
        if (hasTemperament(id)) facts.push(moodNote(world, id));
        if (
          REFUSED_VERBS.includes(played?.verb) &&
          played.accepted === false &&
          [played.actorId, played.targetId].includes(id)
        )
          facts.unshift(refusalFact(played));
        else if (
          played?.verb === "trade" &&
          [played.actorId, played.targetId].includes(id)
        ) {
          const giving =
            id === played.actorId ? played.itemId : played.receiveId;
          const receiving =
            id === played.actorId ? played.receiveId : played.itemId;
          const other =
            id === played.actorId ? played.targetId : played.actorId;
          facts.unshift(
            `Your completed exchange: you gave ${nameOf(giving)} to ${nameOf(other)} and received ${nameOf(receiving)} from them. The item you gained was ${nameOf(receiving)}.`,
          );
        }
        facts.push(
          `Holding: ${carried(world, id).map(nameOf).join(", ") || "empty hands"}.`,
        );
        // A mood is a world fact, said once in the character's own words.
        const mood = moodFact(world, id);
        if (mood) facts.push(mood);
        if (
          played?.verb === "accompany" &&
          [played.actorId, played.targetId].includes(id)
        )
          facts.unshift(
            `${nameOf(played.targetId)} ${played.accepted ? "agreed to" : "declined"} ${nameOf(played.actorId)}'s invitation to ${nameOf(played.destinationId)}. This is the recorded answer for this play.`,
          );
        const player = currentActor(world);
        if (
          id !== player &&
          world.log.some(
            (e) =>
              e.turn === world.turn &&
              !e.generated &&
              e.verb === "want_met" &&
              e.actorId === player &&
              e.ownerId === id,
          )
        )
          facts.unshift(`${nameOf(player)} did what I asked.`);
        const here = id === shade ? location : world.actors[id].place;
        const company = shade && here === location ? present.filter(other => other !== id) : Object.keys(world.actors).filter(
          (other) =>
            other !== id &&
            known.includes(other) &&
            entityActive(world, other) &&
            world.actors[other].place === world.actors[id].place &&
            (!world.controlledActors?.includes(other) ||
              world.presentActors?.includes(other)),
        );
        facts.push(
          `Location now: ${nameOf(here)}. Company now: ${company.map(nameOf).join(", ") || "alone"}.`,
        );
        if (world.actors[id].place === location) facts.push(...ways(id));
        const movement = changes.find((change) => change.actorId === id);
        if (defeated && id === speakers[0]) facts.unshift(defeated);
        else if (movement && speakers.includes(id))
          facts.push(
            movement.leaving
              ? `Leaving ${nameOf(movement.from)} for ${nameOf(movement.to)} now.`
              : `Just arrived from ${nameOf(movement.from)}.`,
          );
        const conflict = standoffFor(world, id);
        if (conflict)
          facts.push(
            `In a battle with ${fightersOf(conflict)
              .filter((other) => other !== id)
              .map(nameOf)
              .join(
                ", ",
              )}${conflict.item ? ` over ${nameOf(conflict.item)}` : ""}: ${conflict.guarding[id] ? "braced" : "open stance"}. Guard, strike or wait are available.`,
          );
        const goal = want && stepGoal(world, want, id);
        desire = {
          items: goal?.kind === "item" ? [goal.target] : [],
          ...(partner && goal?.kind === "item" && goal.target === "lamp" && typeof goal.lit === "boolean" && { lit: goal.lit }),
          location: goal?.kind === "place" ? goal.target : null,
          avatars:
            goal?.kind === "person" && goal.target !== id && known.includes(goal.target)
              ? [goal.target]
              : [],
        };
        if (hasMotives(world)) {
          const personal = motiveFacts(world, id, 2, partner);
          facts.push(
            ...(world.opening && !world.opening.crossed
              ? personal.slice(0, 1)
              : personal),
          );
        }
        if (world.opening?.met[id] === world.turn && id !== currentActor(world))
          facts.push(
            `This is your first meeting with ${nameOf(currentActor(world))}. You were already here when ${nameOf(currentActor(world))} arrived.`,
          );
        const favour = favourFact(world, id);
        if (favour) facts.push(favour);
      } else if (kind === "item") {
        facts.push(`Held by or resting at: ${nameOf(rootHolder(world, id))}.`);
        facts.push(...itemStateFacts(world, id));
        const pull = !isCovered?.(id) && itemDesireFact(world, id, currentActor(world), location, isCovered);
        if (pull) facts.push(pull);
      } else {
        if (places[id] && placeText(world, id))
          facts.push(placeText(world, id));
        const weather = locationWeather(world, id);
        if (weather) facts.push(`Weather: ${weather.condition}.`);
        const daylight = locationDaylight(world, id);
        if (daylight) facts.push(daylight.description);
        const lighting = nightLightDescription(world, id);
        if (lighting) facts.push(lighting);

        const paths = exits(world, id, currentActor(world)).filter((to) => waySaid(world, id, to));
        facts.push(`Paths visible now: ${paths.map(nameOf).join(", ") || "none"}.`);
        if (id === location) facts.push(...ways(id));
        if (
          (id === "attic" || id === "pond") &&
          exits(world, id).includes(id === "attic" ? "pond" : "attic")
        )
          facts.push("An open passage is visible in the reflection.");
        if (id === "pond" && world.locations.pond.answer === "hush")
          facts.push("The wrapped bell rests beside the quiet water.");
        const longing = placeDesireFact(world, id, currentActor(world), location, isCovered);
        if (longing) facts.push(longing);
      }
      facts.push(
        `At the dialogue scene: ${present.map(nameOf).join(", ")}. Items here: ${localItems.filter((item) => visibleItem(world, id, item, location)).map(nameOf).join(", ") || "none"}.`,
      );
      const scene = [location, ...present, ...localItems];
      const noticed = kind === "avatar" && speakers.includes(id) && perception(world, id, {
        speakers, entries: eventEntries, actor: currentActor(world), present, desire, location, isCovered,
      });
      if (partner && noticed && want && !beforeFirstLight) {
        const question = talkQuestion(world, id, partner, desire, noticed, cause, isCovered);
        if (question) facts.unshift(question);
      }
      const relevant = played && listener && !resting
        ? relevantToDialogue(world, listener, played, desire) : null;
      const knowledgeIndex = facts.indexOf(null);
      facts.splice(
        knowledgeIndex,
        1,
        ...talkKnowledge(world, id, told(id), between.retold, Math.max(2, 17 - facts.length), scene, relevant),
      );
      if (kind === "avatar" && speakers.includes(id))
        facts.splice(knowledgeIndex, 0, ...carriedFacts(world, id, isCovered, facts));
      return {
        id,
        poem: recitalContext(world, packDefinitions, id),
        facts: facts.slice(0, 16).map((text) => text.slice(0, 240)),
        desire,
        memories: speechMemories(world, id, {
          expressions: !beforeFirstLight,
        }),
        previous: beforeFirstLight || isLegacyElysiumSpeech(id, world.memories[id].text)
          ? null : world.memories[id].text,
        ...(kind === "avatar"
          ? {
              inner_life: groundedLife(world, id),
              ...(sensesOf(world, id).length ? { senses: sensesOf(world, id) } : {}),
              ...(seedOf(world, id) ? { seed: seedOf(world, id) } : {}),
              ...(fateTraits(world, id).expression ? { expression: fateTraits(world, id).expression } : {}),
            }
          : {}),
        ...(between.entries.length ? { between: between.entries } : {}),
        ...(noticed
          ? {
              placeEvidence: isCovered?.(location) ? [] :
                placeEvidence(world, id, location, { talking: played?.verb === "talk" ? played.seq : null }),
              perception: noticed,
            }
          : {}),
      };
    }),
  };
  if (played?.verb === "talk")
    for (const entity of context.entities)
      if (profiles[entity.id].kind === "avatar" && speakers.includes(entity.id))
        Object.assign(entity, goalField(world, entity.id,
          wantHeard(world, played, entity.id, currentActor(world))));
  if (remaining) {
    // Published lines are immutable: ask only voices that have not spoken.
    // Current-turn conversation above lets a Talk answer the original words.
    const spoken = new Set(world.log.filter((entry) => entry.generated &&
      entry.turn === world.turn && entry.entityId &&
      ["dialogue", "narration"].includes(entry.kind)).map((entry) => entry.entityId));
    context.speakers = context.speakers.filter((id) => !spoken.has(id));
    if (spoken.has(context.location)) context.scenery = false;
    if (spoken.has(context.focus)) context.focus = null;
    context.disclosures = (context.disclosures || []).filter((d) => !spoken.has(d.speaker));
    if (spoken.has(context.resting)) {
      context.resting = null;
      delete context.rest;
      delete context.dream;
    }
  }
  const visible = isCovered
    ? forgetCovered(world, context, isCovered)
    : forgetUnfound(world, context);
  const residents = cast.residents.filter((id) =>
    !visible.speakers.includes(id) && visible.entities.some((e) => e.id === id));
  if (residents.length) visible.residents = residents;
  const talk = actionEntry?.verb === "talk" ? actionEntry :
    eventEntries.find(e => e.verb === "talk" && e.targetId === currentActor(world));
  const cardExchange = cardExchangeOf(talk);
  const item = occasionState.placeRequest;
  if (item && visible.scenery && !visible.covered?.includes(item) && !visible.concealed?.includes(item)) {
    cardExchange.unshift({ from: location, to: currentActor(world), kind: "want", id: item,
      owner: location, targetKind: "item" });
    cardExchange.length = Math.min(cardExchange.length, 6);
  }
  return cardExchange.length ? { ...visible, cardExchange } : visible;
}

const EXCHANGE_FIELDS = ["from", "to", "kind", "id", "owner", "targetKind", "at", "holder"];
function cardExchangeOf(talk) {
  const sent = {};
  return (talk?.exchanged || [])
    .flatMap(({ from, to, cards }) => (cards || []).map((card) => ({ ...card, from, to })))
    .filter(card => card.fresh !== false && card.kind !== "boundary")
    .map((card) => Object.fromEntries(EXCHANGE_FIELDS
      .filter((key) => typeof card[key] === "string" && card[key]).map((key) => [key, card[key]])))
    .filter((card) => card.from && card.to && card.kind && card.id &&
      (sent[card.from] = (sent[card.from] || 0) + 1) <= 3)
    .slice(0, 6);
}

export function applyGeneratedReflections(world, context, response) {
  if (
    world.revision !== context.revision ||
    world.turn !== context.turn ||
    response?.revision !== context.revision
  )
    return null;
  const entries = response.reflections;
  if (
    !Array.isArray(entries) ||
    entries.length > context.entities.length ||
    new Set(entries.map((entry) => entry?.id)).size !== entries.length ||
    entries.some(
      (entry) =>
        !context.entities.some((entity) => entity.id === entry?.id) ||
        !entry.reflection ||
        entry.reflection.shift !== undefined ||
        !validReflection(entry, world, context),
    )
  )
    throw new Error("The character update needs another try.");
  const next = structuredClone(world);
  for (const entry of entries)
    saveReflection(next, context, entry, entry.model || "local-reflection");
  return validateWorld(next);
}

// A silent play voices nobody, so it sends no request.
export function voicesNobody(context) {
  return !context.speakers.length && !context.scenery && !context.focus;
}

export function applyGeneratedText(
  world,
  context,
  response,
  { incremental = false, preservePublished = false } = {},
) {
  if (
    world.revision !== context.revision ||
    world.turn !== context.turn ||
    response?.revision !== context.revision
  )
    return null;
  const ids = context.entities.map((entity) => entity.id);
  // One bad line is left out and stays "…"; the good lines are published.
  const entries = (Array.isArray(response.entries) ? response.entries : []).filter(
    (entry, index, all) =>
      ids.includes(entry?.id) &&
      all.findIndex((other) => other?.id === entry.id) === index &&
      typeof entry.text === "string" &&
      entry.text.trim() &&
      entry.text.length <= 400 &&
      !/[\u0000-\u001f\u007f]/u.test(entry.text) &&
      validExpression(voiced(world, entry.id, profiles[entry.id]), entry.text) &&
      (entry.model === undefined ||
        (typeof entry.model === "string" &&
          entry.model.trim() &&
          entry.model.length <= 160)),
  );
  const omitted = ids.filter((id) => !entries.some((entry) => entry.id === id));
  if (
    !entries.length ||
    typeof response.model !== "string" ||
    response.model.length > 160
  )
    throw new Error("The story response was incomplete.");
  const next = structuredClone(world);
  for (const entry of entries) {
    if (preservePublished && world.log.some((line) => line.generated &&
      line.turn === world.turn && line.entityId === entry.id)) continue;
    if (entry.id === context.location && context.scenery === false) continue;
    Object.assign(next.memories[entry.id], {
      text: entry.text.trim(),
      turn: next.turn,
      model: entry.model || response.model,
    });
    if (entry.reflection && entry.reflection.shift === undefined && validReflection(entry, world, context))
      saveReflection(next, context, entry, entry.model || response.model);
  }
  const changes = sceneChanges(next);
  // Words are written after the play commits, so a speaker who left this turn
  // already stands at the destination. The line belongs to that scene's cast.
  const castAt = (place) =>
    Object.keys(next.actors).filter(
      (id) => entityActive(next, id) && next.actors[id].place === place,
    );
  const cast = castAt(context.location);
  const shade = aetherShade(next, currentActor(next));
  if (shade && !cast.includes(shade)) cast.push(shade);
  // Descriptions stay on cards; the current place, played item and speakers also
  // become scene beats, with the same cast and item snapshot as other events.
  for (const id of [
    context.scenery === false ? null : context.location,
    context.focus,
    ...context.speakers,
  ].filter((id) => id && !omitted.includes(id))) {
    const movement = changes.find((change) => change.actorId === id);
    const place = movement ? movement.to : context.location;
    const entry = entries.find((line) => line.id === id);
    const published = incremental && next.log.find(
      (line) => line.generated && line.turn === next.turn &&
        line.entityId === id && line.locationId === place,
    );
    if (published) {
      if (published.text === entry.text.trim())
        applyTalkDisclosure(next, entry.disclosed, published);
      continue;
    }
    const text = next.memories[id].text;
    const avatar = profiles[id].kind === "avatar";
    const typed = (isElysiumModel(id) || isCoordinateResident(id)) && Object.hasOwn(entry, "elysiumName");
    const learned = typed && place === packPeople[id]?.home &&
      validElysiumName(entry.elysiumName) &&
      elysiumTalk(next, currentActor(next), id, place, next.turn);
    addLog(next, profiles[id].name, text, {
      kind: avatar ? expressionKind(voiced(next, id, profiles[id])) : "narration",
      actorId: avatar ? id : null,
      entityId: id,
      generated: true,
      locationId: place,
      cast: place === context.location ? [...cast] : castAt(place),
      ...(typed && { elysiumName: learned ? entry.elysiumName : null }),
      ...(movement ? { arrivalFrom: movement.from } : {}),
    });
    if (avatar) applyTalkDisclosure(next, entry.disclosed, next.log.at(-1));
  }
  return validateWorld(next);
}

// A speaker whose words did not come stays visibly quiet with "…". These
// lines are shown, never voiced or saved.
export const SILENT_TEXT = "…";
export function silentSpeakers(context, world) {
  const spoke = (id) => world.log.some((line) => line.generated &&
    line.turn === world.turn && line.entityId === id);
  const avatars = context.speakers.filter((id) => profiles[id]?.kind === "avatar");
  const missing = avatars.filter((id) => !spoke(id));
  const played = world.log.findLast((e) => e.turn === world.turn && e.kind === "action");
  const partner = played?.verb === "talk" && missing.includes(played.targetId) ? played.targetId : null;
  if (avatars.some(spoke)) return partner ? [partner] : [];
  const pick = partner ?? [played?.targetId, played?.actorId].find((id) => missing.includes(id)) ?? missing[0];
  return pick ? [pick] : [];
}
export function silentLines(world, ids) {
  const base = world.eventSeq ?? world.log.length;
  return ids
    .filter((id) => world.actors[id] && entityActive(world, id))
    .map((id, index) => {
      const place = world.actors[id].place;
      return {
        seq: base + (index + 1) / 10,
        turn: world.turn,
        speaker: profiles[id].name,
        text: SILENT_TEXT,
        kind: "dialogue",
        actorId: id,
        entityId: id,
        generated: true,
        silent: true,
        locationId: place,
        cast: Object.keys(world.actors).filter(
          (other) =>
            entityActive(world, other) && world.actors[other].place === place,
        ),
      };
    });
}

const SCENE_CONTEXT_REJECTED = "scene_context_rejected";

export async function requestNarrative(
  context,
  signal,
  progress = () => {},
  feel = null,
  path = "/card-game/text",
) {
  const stream = new AbortController();
  const stop = () => stream.abort(signal.reason);
  signal?.addEventListener("abort", stop, { once: true });
  if (signal?.aborted) stop();
  const response = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(context),
    signal: stream.signal,
  });
  if (!response.ok) {
    const wait = Number(response.headers.get("retry-after"));
    const detail =
      response.status === 400 ? await response.json().catch(() => null) : null;
    throw Object.assign(
      new Error(`Story service returned ${response.status}.`),
      {
        ...(response.status === 429
          ? { retryAfter: Number.isFinite(wait) && wait > 0 ? wait * 1000 : 0 }
          : {}),
        ...(detail?.code === SCENE_CONTEXT_REJECTED && { code: detail.code }),
      },
    );
  }
  if (!response.headers.get("content-type")?.includes("text/event-stream"))
    return response.json();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "",
    text = "",
    bytes = 0;
  const spoken = () => text.split("\n").slice(0, -1).map((line) => JSON.parse(line));
  const next = async () => {
    while (true) {
      let end;
      while ((end = buffer.indexOf("\n\n")) >= 0) {
        const frame = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const data = frame
          .split("\n")
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart())
          .join("\n");
        if (!data) continue;
        const event = JSON.parse(data);
        if (event.type === "error")
          throw new Error("Story generation was interrupted.");
        if (event.type === "complete") return event;
        if (event.type === "feeling") {
          const said = spoken().find((entry) => entry.id === event.id);
          if (said) feel?.({ id: said.id, turn: context.turn, text: said.text.trim(), pick: event.pick });
        }
        if (event.type === "delta" && typeof event.text === "string") {
          text += event.text;
          if (text.length > 16 * 1024)
            throw new Error("Story text exceeded its limit.");
          // The service sends a whole validated line followed by a newline.
          progress(
            spoken().filter((entry) => context.speakers.includes(entry.id)),
          );
        }
      }
      const { value, done } = await reader.read();
      if (done) throw new Error("Story stream ended early.");
      bytes += value.length;
      if (bytes > 256 * 1024)
        throw new Error("Story stream exceeded its limit.");
      buffer = (buffer + decoder.decode(value, { stream: true })).replace(
        /\r\n/g,
        "\n",
      );
    }
  };
  const close = () => void reader.cancel().catch(() => {});
  let late = false;
  try {
    const complete = await next();
    late = Boolean(feel);
    return complete;
  } finally {
    if (late) {
      signal?.removeEventListener("abort", stop);
      const timer = setTimeout(close, 4_000);
      void next().catch(() => {}).finally(() => {
        clearTimeout(timer);
        close();
      });
    } else close();
  }
}

// Bound each transport even when an aborted stream takes time to settle.
async function boundedRequest(request, context, signal, progress, timeout, onAttempt, feel) {
  const timeoutError = new Error("Story request timed out.");
  if (timeout <= 0) throw timeoutError;
  const attempt = new AbortController();
  const abort = () => attempt.abort(signal.reason);
  let timer;
  const stopped = new Promise((_, reject) => {
    attempt.signal.addEventListener(
      "abort",
      () =>
        reject(attempt.signal.reason || new Error("Story request stopped.")),
      { once: true },
    );
    timer = setTimeout(() => attempt.abort(timeoutError), timeout);
  });
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  try {
    onAttempt?.(attempt.signal);
    return await Promise.race([
      stopped,
      request(context, attempt.signal, (entries) => {
        if (!attempt.signal.aborted) progress(entries);
      }, feel),
    ]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
    attempt.abort();
    onAttempt?.(null);
  }
}
// A busy 429 waits its Retry-After plus jitter within the visible thinking grace.
const BUSY_RETRIES = 2;
const BUSY_GRACE = 5_000;
const BUSY_JITTER = 400;
function retryPause(signal, delay) {
  return new Promise((resolve, reject) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      if (signal.aborted) reject(signal.reason);
      else resolve();
    };
    const abort = () => finish();
    const timer = setTimeout(finish, delay);
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) finish();
  });
}

function currentSceneOnly(context) {
  return {
    ...context,
    action: null,
    events: context.events.filter((event) => event === LISTENER_READING),
    conversation: [],
    disclosures: [],
    entities: context.entities.map(({ id, desire }) => ({
      id,
      desire,
      facts: [],
      memories: [],
      previous: null,
    })),
  };
}

// Keep one active scene request and coalesce quick plays to the newest world.
export function createNarrator({
  getWorld,
  apply,
  status,
  started = () => {},
  replyChanged = () => {},
  // A silent play: nothing to show beyond its caption.
  silent = () => {},
  request = requestNarrative,
  preview = () => {},
  early = false,
  reflect = null,
  // Narrows a request to what the player's avatar knows (speech-knowledge.mjs).
  isCovered = null,
  limit = (context) => context,
  budget = Number(
    globalThis.document?.querySelector('meta[name="cosy-story-budget-ms"]')
      ?.content,
  ) || 30_000,
  random = Math.random,
}) {
  let ticket = 0,
    pending = null,
    running = false,
    // A 429's Retry-After: no request leaves before this time.
    holdUntil = 0,
    asking = null,
    replyAttempt = null,
    controller,
    reflectionController;
  const feel = (said) => {
    const next = keepFeeling(getWorld(), said);
    if (next) apply(next, { reflection: true });
  };

  function reflectScene(context, version) {
    if (reflect) {
      reflectionController = new AbortController();
      void boundedRequest(
        reflect,
        context,
        reflectionController.signal,
        () => {},
        60_000,
      )
        .then((value) => {
          // Most scenes have no one due a reflection.
          if (version !== ticket || !value?.reflections?.length) return;
          const updated = applyGeneratedReflections(getWorld(), context, value);
          if (updated) apply(updated, { reflection: true });
        })
        .catch(() => {});
    }
  }
  async function write(context, version, signal, remaining) {
    const graceEnd = Date.now() + BUSY_GRACE;
    let deadline = Date.now() + Math.max(30_000, Math.min(budget, 1_900_000));
    let busy = 0;
    let requestContext = context;
    const published = new Map();
    for (;;) {
      try {
        const response = await boundedRequest(
          request,
          requestContext,
          signal,
          (entries) => {
            if (
              version === ticket &&
              getWorld().revision === context.revision
            ) {
              preview({ context, entries });
              if (early && entries.length) {
                for (const entry of entries)
                  if (!published.has(entry.id)) published.set(entry.id, entry);
                const value = {
                  revision: context.revision,
                  model: "card-voices-v1",
                  entries: [...published.values()],
                  omitted: context.entities
                    .filter(({ id }) => !published.has(id))
                    .map(({ id }) => id),
                };
                const next = applyGeneratedText(getWorld(), context, value, {
                  incremental: true, preservePublished: remaining,
                });
                if (next) apply(next, { pending: true });
              }
            }
          },
          Math.max(0, deadline - Date.now()),
          attempt => {
            replyAttempt = attempt;
            replyChanged();
          },
          feel,
        );
        if (version !== ticket) return;
        if (early)
          response.entries = response.entries.map((entry) =>
            published.has(entry.id)
              ? { ...entry, ...published.get(entry.id) }
              : entry,
          );
        const next = applyGeneratedText(getWorld(), context, response, {
          incremental: early || remaining, preservePublished: remaining,
        });
        // `code` lets the table count a reply the scene had outgrown.
        if (!next)
          throw Object.assign(
            new Error("The story response did not match this scene."),
            { code: "mismatch" },
          );
        preview(null);
        apply(next, { silent: silentSpeakers(context, next) });
        status("ready");
        reflectScene(context, version);
        return;
      } catch (error) {
        if (error?.retryAfter !== undefined)
          holdUntil = Math.max(holdUntil, Date.now() + error.retryAfter);
        if (signal.aborted || version !== ticket) return;
        preview(null);
        if (requestContext !== context) throw error;
        if (
          error?.code === SCENE_CONTEXT_REJECTED &&
          getWorld().revision === context.revision &&
          getWorld().turn === context.turn
        ) {
          requestContext = currentSceneOnly(context);
          continue;
        }
        const wait =
          (error?.retryAfter || 0) + Math.floor(random() * BUSY_JITTER);
        if (
          error?.retryAfter === undefined ||
          busy >= BUSY_RETRIES ||
          Date.now() + wait > graceEnd
        )
          throw error;
        busy++;
        deadline += wait;
        await retryPause(signal, wait);
      }
    }
  }
  async function drain() {
    if (running) return;
    running = true;
    try {
      while (pending) {
        const { action, version, remaining } = pending;
        pending = null;
        const beheldWorld = getWorld();
        const quiet = withReads(() => limit(narrativeContext(beheldWorld, action, isCovered, remaining)));
        const cast = typeof remaining === "object" ? remaining : {
          speakers: quiet.speakers, scenery: quiet.scenery, focus: quiet.focus,
        };
        if (version === ticket && asking) asking.cast = cast;
        if (voicesNobody(quiet)) {
          started(quiet);
          preview(null);
          if (getWorld().log.some((entry) => entry.generated &&
            entry.turn === getWorld().turn && entry.entityId)) apply(getWorld());
          else silent(quiet);
          status("ready");
          if (quiet.resting || quiet.residents?.length) reflectScene(quiet, version);
          continue;
        }
        controller = new AbortController();
        status("pending");
        try {
          const held = Date.now() < holdUntil;
          if (held)
            await retryPause(controller.signal, holdUntil - Date.now());
          if (version !== ticket) continue;
          const context = !held && getWorld() === beheldWorld ? quiet : limit(
            narrativeContext(getWorld(), action, isCovered, remaining),
          );
          started(context);
          await write(context, version, controller.signal, remaining);
        } catch (error) {
          // Words that never came leave the scene's speakers silent: the
          // table shows "…" and play goes on.
          if (version === ticket) {
            preview(null);
            status("failed", error);
          }
        }
      }
    } finally {
      running = false;
      asking = null;
    }
  }
  function changed(action = null, { remaining = false } = {}) {
    // One request per turn: the same unchanged scene is already being asked.
    const revision = getWorld().revision;
    if (asking?.revision === revision && asking.action === action) return;
    asking = { revision, action, turn: getWorld().turn, cast: typeof remaining === "object" ? remaining : null };
    reflectionController?.abort();
    pending = { action, version: ++ticket, remaining };
    preview(null);
    controller?.abort();
    void drain();
  }
  return {
    changed,
    pendingCast: () => asking?.cast || null,
    get awaitingReply() {
      return Boolean(replyAttempt && !replyAttempt.aborted);
    },
    continuePending() {
      if (asking?.turn === getWorld().turn) changed(asking.action, { remaining: asking.cast || true });
    },
    invalidate() {
      reflectionController?.abort();
      asking = null;
      ticket += 1;
      pending = null;
      controller?.abort();
      preview(null);
      status("ready");
    },
  };
}

// Rules halves kept under their earlier names for browser callers.
export { speechMemories, SPEECH_OCCASIONS, speechOccasions, THOUGHT_GAP, reflectionDue, applySharedReflections } from "./rules.mjs";
