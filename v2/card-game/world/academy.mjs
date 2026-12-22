import {
  entityActive,
  packOn,
} from "../pack-registry.mjs";
import { runHash } from "../pack-rules.mjs";
import { wantOf } from "../want-talk.mjs";

import {
  ACADEMY,
  academyRooms as rooms,
  academyHomes,
  academyOpen,
  academyDoor,
} from "./academy-layout.mjs";

const approaches = [ACADEMY, ...rooms.slice(0, -1)];
const PACK = "greek-drama";

const accompany = (targetId, destinationId) => ({
  verb: "accompany",
  targetId,
  destinationId,
  accepted: true,
});
const share = (fromLocationId) => ({
  verb: "eat",
  fromLocationId,
  accepted: true,
});

const quests = {
  "pip-to-station": {
    tier: 0,
    text: "Accompany Pip to Empty station. Look for Pip at Black pond.",
    event: accompany("moth", "station"),
  },
  "neighbor-to-avenue": {
    tier: 0,
    text: "Accompany the Agora Neighbor to Civic Avenue. Look for the potter at the Athenian Agora.",
    event: accompany("greek-market-neighbor", "greek-civic-avenue"),
  },
  "ferryman-to-farm": {
    tier: 0,
    text: "Accompany the Lower Ferryman from Colonus Grove to the Attic Farm.",
    event: {
      ...accompany("greek-ferryman", "greek-attic-farm"),
      fromLocationId: "greek-colonus",
    },
  },
  "rati-to-garden": {
    tier: 0,
    text: "Accompany RATi to the Rain-Soft Garden. Look for RATi at Cosy Cottage.",
    event: accompany("rati", "forest-garden"),
  },
  "elder-to-courtyard": {
    tier: 0,
    text: "Accompany the Chorus Elder from the Theban Market Well to the Theban Courtyard.",
    event: {
      ...accompany("greek-elder", "greek-courtyard"),
      fromLocationId: "greek-well",
    },
  },
  "dione-to-well": {
    tier: 0,
    text: "Accompany Dione the Baker from the Theban Courtyard to the Theban Market Well.",
    event: {
      ...accompany("greek-baker", "greek-well"),
      fromLocationId: "greek-courtyard",
    },
  },
  "meal-at-marathon": {
    tier: 1,
    text: "Share food or a drink with someone at Marathon Altar.",
    event: share("greek-marathon"),
  },
  "cover-at-agora": {
    tier: 1,
    text: "Use Cover to shield someone during a standoff in the Athenian Agora.",
    event: { verb: "intercept", fromLocationId: "greek-athens" },
  },
  "meal-in-clearing": {
    tier: 1,
    text: "Share food or a drink with someone in the Forest Clearing.",
    event: share("clearing"),
  },
  "meal-in-tea-garden": {
    tier: 1,
    text: "Share food or a drink with someone in Halfway Tea Garden.",
    event: share("hoppycat-halfway-tea-garden"),
  },
  "glim-to-tea": {
    tier: 1,
    text: "Accompany Glim Twice from Signal Jetty to Halfway Tea Garden.",
    event: {
      ...accompany("hoppycat-glim-twice", "hoppycat-halfway-tea-garden"),
      fromLocationId: "hoppycat-signal-jetty",
    },
    available: (world) =>
      world.actors["hoppycat-glim-twice"].place === "hoppycat-signal-jetty" &&
      wantOf(world, "hoppycat-glim-twice")?.target ===
        "hoppycat-halfway-tea-garden",
  },
  "raven-to-window": {
    tier: 1,
    text: "Accompany the living Raven to the Dispatch Window at RatiRadio.",
    event: accompany("ratiradio-raven", "ratiradio-dispatch-window"),
  },
  "meal-at-river-camp": {
    tier: 2,
    text: "Share food or a drink with someone at River Camp in the Willows.",
    event: share("willows-camp"),
  },
  "silver-resident-to-spiral": {
    tier: 2,
    text: "Accompany the Silver Resident from Void 001 to Gold Spiral. Returning the Keystone to Void 001 opens the path.",
    event: {
      ...accompany("elysium-resident", "elysium-gold-spiral"),
      fromLocationId: "elysium-void-001",
    },
  },
  "neighbor-to-academy": {
    tier: 2,
    text: "Bring the Agora Neighbor to the Academy entrance. Start at the Athenian Agora and use Accompany for each leg.",
    event: accompany("greek-market-neighbor", ACADEMY),
  },
  "elder-to-academy": {
    tier: 2,
    text: "Bring the Chorus Elder to the Academy entrance. Start near the Theban Market Well and use Accompany for each leg.",
    event: accompany("greek-elder", ACADEMY),
  },
};

const retiredQuests = new Set([
  "pip-to-pond",
  "agora-to-avenue",
  "attic-farm-to-market",
  "steam-clock-return",
  "radio-key",
  "oak-to-trail",
  "willows-canoe",
  "guard-in-standoff",
  "course-to-piraeus",
  "elysium-return",
  "jetty-course",
  "ship-through-pond",
]);

const available = (world, quest) =>
  [
    quest.event.targetId,
    quest.event.destinationId,
    quest.event.fromLocationId,
  ].every((id) => !id || entityActive(world, id)) &&
  (!quest.available || quest.available(world));

function draw(world, index) {
  const earlier = new Set(
    (world.academy || []).slice(0, index).map(({ quest }) => quest),
  );
  const all = Object.keys(quests).filter((id) => available(world, quests[id]));
  const unused = all.filter((id) => !earlier.has(id));
  const pool = unused.length ? unused : all;
  const tier = [0, 0, 1, 1, 2][index];
  const exact = pool.filter((id) => quests[id].tier === tier);
  const eligible = exact.length ? exact : pool;
  const score = (id) => runHash(world, `academy:${rooms[index]}:${id}`);
  return eligible.reduce(
    (best, id) => (!best || score(id) < score(best) ? id : best),
    null,
  );
}

export function academyQuestText(world, place) {
  const index = rooms.indexOf(academyDoor(place));
  if (index === -1 || !packOn(world, PACK)) return null;
  const offer = world.academy?.[index];
  return offer && !offer.opened ? quests[offer.quest]?.text ?? null : null;
}

function completes(before, after, quest, action) {
  const event = after.log.findLast(
    (entry) =>
      entry.seq >= before.eventSeq &&
      entry.kind === "action" &&
      entry.actorId === action.actor &&
      entry.verb === action.kind,
  );
  return Boolean(
    event &&
      Object.entries(quest.event).every(([key, value]) => event[key] === value),
  );
}

export function refreshAcademyQuest(world) {
  if (!Array.isArray(world.academy) || !packOn(world, PACK)) return;
  const index = world.academy.findIndex((slot) => slot && !slot.opened);
  if (index < 0) return;
  const slot = world.academy[index];
  const quest = Object.hasOwn(quests, slot.quest) && quests[slot.quest];
  if (retiredQuests.has(slot.quest) || (quest && !available(world, quest))) {
    const replacement = draw(world, index);
    if (replacement) slot.quest = replacement;
  }
}

export function settleAcademy(before, after, action, announce) {
  if (!packOn(after, PACK)) return;
  const index = after.academy?.findIndex((slot) => !slot.opened) ?? -1;
  const slot = index < 0 ? null : after.academy[index];
  const quest = slot && quests[slot.quest];
  if (quest && action && completes(before, after, quest, action)) {
    slot.opened = after.turn;
    announce(rooms[index]);
  } else {
    refreshAcademyQuest(after);
  }
  if (!action) return;
  const at = approaches.indexOf(after.actors[action.actor].place);
  if (at < 0 || at !== (after.academy?.length ?? 0)) return;
  if (at > 0 && !academyOpen(after, rooms[at - 1])) return;
  const next = draw(after, at);
  if (next) (after.academy ??= []).push({ quest: next });
}

export function validAcademy(world) {
  const offers = world.academy;
  return (
    offers === undefined ||
    (Array.isArray(offers) &&
      offers.length > 0 &&
      offers.length <= rooms.length &&
      offers.every(
        (offer, index) =>
          offer &&
          (Object.hasOwn(quests, offer.quest) ||
            retiredQuests.has(offer.quest)) &&
          Object.keys(offer).length === (offer.opened === undefined ? 1 : 2) &&
          (offer.opened === undefined
            ? index === offers.length - 1
            : Number.isSafeInteger(offer.opened) &&
              offer.opened > 0 &&
              offer.opened <= world.turn &&
              (index === 0 || offer.opened > offers[index - 1].opened)),
      ))
  );
}

export function relocateAcademyResidents(world) {
  const residents = new Set(Object.keys(academyHomes));
  for (const [id, home] of Object.entries(academyHomes)) {
    const actor = world.actors[id];
    if (actor.place === home) continue;
    for (const item of Object.values(world.items))
      if (item.holder === id) item.holder = actor.place;
    actor.place = home;
    actor.want = null;
    for (const key of [
      "under",
      "offered",
      "sleeping",
      "guarding",
      "homeward",
      "heldItem",
    ])
      delete actor[key];
  }
  world.standoffs = (world.standoffs || []).filter(
    ({ challenger, defender }) =>
      !residents.has(challenger) && !residents.has(defender),
  );
  for (const fight of world.standoffs)
    for (const key of [
      "resolve",
      "guarding",
      "struck",
      "steppedBack",
      "covering",
      "hitBy",
    ])
      for (const [id, value] of Object.entries(fight[key] || {}))
        if (residents.has(id) || residents.has(value)) delete fight[key][id];
}
