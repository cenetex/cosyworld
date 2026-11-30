import { gone } from "../item-use.mjs";
import { packOn } from "../pack-registry.mjs";
import { fixtureSounding, runHash } from "../pack-rules.mjs";

import {
  ACADEMY,
  academyRooms as rooms,
  academyHomes,
  academyOpen,
} from "./academy-layout.mjs";

const approaches = [ACADEMY, ...rooms.slice(0, -1)];
const PACK = "greek-drama";

const travel = (from, to) => ({
  verb: "move",
  fromLocationId: from,
  targetId: to,
});
const course = (to) => ({
  verb: "course",
  fromLocationId: "greek-ship",
  targetId: to,
});

const quests = {
  "pip-to-pond": {
    tier: 0,
    pack: "hub",
    text: "Accompany Pip from the Empty station to Black pond while carrying the lit Lamp.",
    items: ["lamp"],
    event: {
      verb: "accompany",
      fromLocationId: "station",
      targetId: "moth",
      destinationId: "pond",
      accepted: true,
    },
    ready: (world, actor) =>
      world.items.lamp.lit && world.items.lamp.holder === actor,
  },
  "agora-to-avenue": {
    tier: 0,
    text: "In Athens, travel from the Athenian Agora to Civic Avenue.",
    event: travel("greek-athens", "greek-civic-avenue"),
  },
  "attic-farm-to-market": {
    tier: 0,
    text: "Travel from the Attic Farm to Acharnae Market.",
    event: travel("greek-attic-farm", "greek-acharnae"),
  },
  "steam-clock-return": {
    tier: 0,
    pack: "badger-forest",
    needsPond: true,
    text: "Ring the Steam Clock in the Forest Clearing, then travel back to Black pond while it is sounding. Ring the Bell twice at the pond to reach the clearing.",
    items: ["bell"],
    event: travel("clearing", "pond"),
    ready: (world) => fixtureSounding(world, "steam-clock"),
  },
  "radio-key": {
    tier: 1,
    pack: "ratiradio",
    text: "Put down the Station Key in RatiRadio’s Staff Kitchen so the entrance can be used again.",
    items: ["ratiradio-station-key"],
    event: {
      verb: "drop",
      fromLocationId: "ratiradio-staff-kitchen",
      itemId: "ratiradio-station-key",
    },
    available: (world) => world.packs.ratiradio.flags["raven-awake"],
    fulfilled: (world) =>
      world.items["ratiradio-station-key"].holder === "ratiradio-staff-kitchen",
  },
  "oak-to-trail": {
    tier: 1,
    pack: "lonely-forest",
    text: "Travel from the Old Oak Tree to the Moonlit Trail. Bring the Wolfprint Charm to Oak to open the path.",
    items: ["forest-wolfprint-charm"],
    event: travel("forest-oak", "forest-trail"),
  },
  "willows-canoe": {
    tier: 2,
    pack: "willows",
    needsPond: true,
    text: "Return the Worn Paddle, Waterproof Sheet, Tent Rope and Food Sack to River Camp, then travel from River Landing to Black pond in the canoe.",
    items: [
      "willows-paddle",
      "willows-sheet",
      "willows-rope",
      "willows-provisions",
    ],
    event: travel("willows-landing", "pond"),
  },
  "guard-in-standoff": {
    tier: 1,
    pack: "hub",
    text: "Use Brace or Cover during a standoff at Empty station or Black pond.",
    event: (event) =>
      ["guard", "intercept"].includes(event?.verb) &&
      ["station", "pond"].includes(event.fromLocationId),
  },
  "course-to-piraeus": {
    tier: 1,
    text: "Put Travel Provisions on the deck of the Charybdis at the Wine-Dark Harbor and set course for Piraeus.",
    event: course("greek-piraeus"),
    ready: (world) => world.transports["greek-ship"].dock === "greek-harbor",
  },
  "elysium-return": {
    tier: 2,
    pack: "elysium",
    text: "Follow the silver filament from Elysium’s Void 002 back to Empty station.",
    items: ["elysium-wayfinder"],
    event: travel("elysium-void-002", "station"),
  },
  "jetty-course": {
    tier: 2,
    pack: "hoppycat-archive",
    text: "Set course for the Signal Jetty on the Charybdis with a Hoppy Cat item aboard. The Red-Thread Spool is one such item.",
    event: course("hoppycat-signal-jetty"),
  },
  "ship-through-pond": {
    tier: 2,
    pack: "hub",
    text: "Set course for Black pond from the Wine-Dark Harbor on the Charybdis.",
    event: course("pond"),
    ready: (world) => world.transports["greek-ship"].dock === "greek-harbor",
  },
};

const available = (world, quest) =>
  (!quest.pack || packOn(world, quest.pack)) &&
  (!quest.needsPond || packOn(world, "hub")) &&
  (!quest.items || quest.items.every((item) => !gone(world, item))) &&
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
  return eligible.reduce((best, id) => (score(id) < score(best) ? id : best));
}

export function academyQuestText(world, place) {
  const index = rooms.indexOf(place);
  if (index === -1 || !packOn(world, PACK)) return null;
  const slot = world.academy?.[index];
  return quests[slot?.quest ?? draw(world, index)].text;
}

function completes(before, after, quest, action) {
  if (quest.fulfilled && !quest.fulfilled(after)) return false;
  if (quest.ready && !quest.ready(before, action.actor)) return false;
  const event = after.log.findLast(
    (entry) =>
      entry.seq >= before.eventSeq &&
      entry.kind === "action" &&
      entry.actorId === action.actor &&
      entry.verb === action.kind,
  );
  if (typeof quest.event === "function") return quest.event(event);
  return Boolean(
    event &&
      Object.entries(quest.event).every(([key, value]) => event[key] === value),
  );
}

export function settleAcademy(before, after, action, announce) {
  if (!packOn(after, PACK)) return;
  const index = after.academy?.findIndex((slot) => !slot.opened) ?? -1;
  const slot = index < 0 ? null : after.academy[index];
  if (slot && !available(after, quests[slot.quest])) {
    slot.quest = draw(after, index);
  } else if (
    slot &&
    action &&
    completes(before, after, quests[slot.quest], action)
  ) {
    slot.opened = after.turn;
    announce(rooms[index]);
  }
  if (!action) return;
  const at = approaches.indexOf(after.actors[action.actor].place);
  if (at < 0 || at !== (after.academy?.length ?? 0)) return;
  if (at > 0 && !academyOpen(after, rooms[at - 1])) return;
  (after.academy ??= []).push({ quest: draw(after, at) });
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
          Object.hasOwn(quests, offer.quest) &&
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
