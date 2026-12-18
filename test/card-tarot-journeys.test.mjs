import { expect, it } from "vitest";
import { createWorld, holdChoice, legalActions } from "../v2/card-game/world.mjs";
import { packDefinition, packIdOf } from "../v2/card-game/pack-registry.mjs";
import { createLandingWorld } from "../v2/card-game/pack-landing.mjs";
import { levelOf, levelHome } from "../v2/card-game/want.mjs";
import { tarotStories } from "../v2/card-game/world/tarot-stories.mjs";
import { earnTarot } from "../v2/card-game/world/arcana-record.mjs";
import { act, lifeFor, reload } from "./helpers/play.mjs";
import { earnTalk } from "../v2/card-game/conversation.mjs";

const land = owner => createLandingWorld(packDefinition(packIdOf(owner)), 17);
const move = (s, target) => act(s, { kind: "move", target, item: null });
const talk = (s, target) => act(s, { kind: "talk", target });
const wait = s => act(s, a => a.kind === "wait" && !a.sleep);
const hold = (s, item) => holdChoice(s, "vale", { item, revision: s.revision });

function help(s, number) {
  const holder = tarotStories[number].owner;
  const offered = talk(s, holder);
  const taken = act(offered, { kind: "accept", holder });
  expect(taken.actors.vale.arcana.spread).toContainEqual({
    card: `arcanum-${number}`, face: "up", story: 0,
  });
  return reload(taken);
}

function collect(s, number) {
  const slot = s.actors.vale.arcana.spread[0];
  expect(slot).toMatchObject({ card: `arcanum-${number}`, face: "reward", story: 10 });
  const saved = reload(act(s, { kind: "accept", tarot: 0, label: "Collect" }));
  expect(saved.actors.vale.arcana.cards[slot.card]).toBe(1);
  expect(legalActions(saved).some(a => a.key.endsWith(":" + slot.card))).toBe(false);
  return saved;
}

it("earns the Fool from the opening attic without generated dialogue", () => {
  let s = createWorld({ opening: true, seed: 17 });
  hold(s, null);
  s = help(move(s, "pond"), 0);
  hold(s, "lamp");
  expect(move(s, "station").actors.vale.arcana.spread[0].story).toBe(0);
  const left = act(s, { kind: "drop", target: "pond", item: "lamp" });
  collect(move(left, "station"), 0);
  s = act(s, { kind: "give", target: "moth", item: "lamp" });
  expect(s.items.lamp.holder).toBe("moth");
  collect(move(s, "station"), 0);
});

it("earns the Magician and takes the Priestess quest in a fresh Ruby High", () => {
  let s = land("ruby-high-lyra");
  s = act(s, { kind: "take", item: "ruby-high-library-card" });
  for (const room of ["cafeteria", "homeroom", "library"]) s = move(s, "ruby-high-" + room);
  s = act(s, { kind: "take", item: "ruby-high-flashcards" });
  s = act(s, { kind: "give", item: "ruby-high-flashcards", target: "ruby-high-lyra" });
  const lyra = help(s, 1);
  expect(wait(lyra).actors.vale.arcana.spread[0].story).toBe(0);
  const heard = reload(talk(lyra, "ruby-high-indra"));
  expect(heard.actors.vale.arcana.spread[0].story).toBe(1);
  collect(talk(heard, "ruby-high-lyra"), 1);
  collect(move(heard, "ruby-high-homeroom"), 1);
  s = act(s, { kind: "give", item: "ruby-high-library-card", target: "ruby-high-indra" });
  expect(levelOf(s, "ruby-high-indra")).toBe(2);
  help(s, 2);
});

function at(s, place) {
  const vale = s.actors.vale;
  vale.place = place;
  if (!vale.visited.includes(place)) vale.visited.push(place);
  return s;
}

function carry(s, item) {
  s.items[item].holder = "vale";
  s.usedUp = s.usedUp.filter(id => id !== item);
  return s;
}

it("lets Flit reach X at Cloud Landing even when Helen’s home changes across the sea", () => {
  const owner = "solar-flit";
  let s = land(owner);
  s.crossings["divine-heights-cloud-landing"].discovered = true;
  const flit = s.actors[owner];
  at(s, flit.place);
  flit.trust.vale = 1;
  expect(levelOf(s, owner)).toBe(1);
  s = act(carry(s, "greek-bread"), { kind: "eat", item: "greek-bread", target: owner });
  expect(levelOf(s, owner)).toBe(2);
  help(s, 10);
});

function threshold(number, owner) {
  let s = owner === "keeper" ? createWorld({ seed: 17 }) : land(owner);
  if (number === 6) s = talk(s, "greek-shipmaster");
  if (number === 7) {
    at(s, "ratiradio-listening-room");
    for (const item of ["glass", "red-beanie", "raven-figurine"])
      s.items["ratiradio-" + item].holder = s.actors.vale.place;
    s = wait(wait(s));
  }
  if (number === 10) s.crossings["divine-heights-cloud-landing"].discovered = true;
  if (number === 17) s.crossings["pond-elysium-void-001"].discovered = true;
  if (number === 18) s.turn = s.revision = 25;
  const resident = s.actors[owner];
  resident.place = levelHome(s, owner);
  resident.trust.vale = 1;
  at(s, resident.place);
  carry(s, "greek-bread");
  expect(legalActions(s).some(a => a.holder === owner)).toBe(false);
  s = act(s, { kind: "eat", item: "greek-bread", target: owner });
  return help(s, number);
}

const drop = (s, place, item) => act(carry(at(s, place), item), { kind: "drop", item, target: place });
const visit = (s, id) => talk(at(s, s.actors[id].place), id);
const night = s => {
  s.turn = s.revision = 25;
  return s;
};
const lamp = s => {
  hold(carry(s, "lamp"), "lamp");
  return s;
};
const linen = "greek-shelter-blanket";

const scenes = {
  2: s => visit(visit(s, "ruby-high-lyra"), "ruby-high-indra"),
  3: s => drop(s, "greek-courtyard", "greek-oil-flask"),
  4: s => wait(act(carry(s, "greek-wine-skin"), { kind: "give", item: "greek-wine-skin", target: "greek-guard" })),
  6: s => wait(drop(s, "greek-ajax-grave", linen)),
  7: s => visit(visit(s, "ratiradio-raven"), "keeper"),
  9: s => move(talk(lamp(night(at(s, "station"))), "keeper"), "pond"),
  10: s => drop(s, "greek-egypt-tomb", linen),
  11: s => move(lamp(night(at(visit(visit(s, "rati"), "oak"), "forest-trail"))), "forest-garden"),
  12: s => move(talk(lamp(night(at(s, "station"))), "keeper"), "pond"),
  13: s => wait(drop(s, "greek-pherae", linen)),
  14: s => wait(drop(s, "greek-delphi", "greek-figs")),
  16: s => wait(drop(s, "greek-troy", linen)),
  17: s => visit(visit(s, "elysium-claude"), "keeper"),
  18: s => {
    s = act(carry(at(s, "willows-thicket"), "willows-pipe"), {
      kind: "trade", item: "willows-pipe", receive: "willows-map",
    });
    return act(move(s, "willows-camp"), { kind: "give", item: "willows-map", target: "willows-swede" });
  },
  19: s => drop(visit(s, "whiskerwind"), "forest-cottage", "greek-figs"),
  21: s => visit(move(lamp(carry(at(s, "station"), "greek-figs")), "pond"), "oak"),
};

it("keeps all twenty-two cards when Oak gives the last one", () => {
  lifeFor(false);
  const s = threshold(21, "oak");
  const vale = s.actors.vale;
  for (let n = 0; n < 21; n++) earnTarot(vale, `arcanum-${n}`);
  const prior = Object.keys(vale.arcana.cards);
  vale.arcana.invitations = [...prior, "arcanum-21"].sort();
  vale.arcana.favors = vale.arcana.invitations.filter(card => card !== "arcanum-0");
  const ready = scenes[21](reload(s));
  const saved = collect(ready, 21);
  expect(saved.turn).toBe(ready.turn);
  expect(Object.values(saved.actors.vale.minorChart)).toContain(saved.turn);
  expect(Object.keys(saved.actors.vale.arcana.cards)).toHaveLength(22);
  expect(saved.actors.vale.arcana.proved).toHaveLength(22);
  expect(saved.actors.vale.majorCounts).toBeUndefined();
  earnTalk(saved, "oak", "vale");
  expect(Object.values(talk(saved, "oak").actors.vale.majorCounts)).toEqual([2]);
});

it.each(Object.keys(scenes).map(id => [Number(id), tarotStories[id].owner]))(
  "quest %i, %s offers a quest after one shared meal and awards the card",
  (number, owner) => {
    lifeFor(false);
    collect(scenes[number](threshold(number, owner)), number);
  },
);
