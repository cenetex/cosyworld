import { test } from "vitest";
import assert from "node:assert/strict";
import { createLandingWorld } from "../v2/card-game/pack-landing.mjs";
import { decodeSave, encodeSave, holdChoice, legalActions, nameOf, play, senses, validateWorld, wantAPI } from "../v2/card-game/world.mjs";
import { settleCrossingUnlocks } from "../v2/card-game/quest-call.mjs";
import { knowledgeFacts, knowsFact } from "../v2/card-game/knowledge.mjs";
import { learnTold } from "../v2/card-game/quest-learn.mjs";
import { levelFor } from "../v2/card-game/level-tiers.mjs";
import { besideOwners, createQuestTable, rememberedQuests, tableOwner, tableQuest, tableQuests } from "../v2/card-game/quest-hand.mjs";
import { pickedQuestAction } from "../v2/card-game/quest-action.mjs";
import { summonTransport } from "../v2/card-game/pack-transport.mjs";
import { offerWords } from "../v2/card-game/quest-card.mjs";
import { availableCards } from "../v2/card-game/cards.mjs";
import { fillWants, renewWant } from "../v2/card-game/want.mjs";
import { fillLampFuel } from "../v2/card-game/lamp-state.mjs";
import { recordOf } from "../v2/card-game/world/arcana-record.mjs";
import { seatActors } from "../v2/card-game/human-cast.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { wantFact } from "../v2/card-game/want-talk.mjs";
import { toldWant } from "../v2/card-game/talk-quest.mjs";
import { publishPipReply } from "./helpers/pip-clue.mjs";
import { act, reload } from "./helpers/play.mjs";

const crossing = "pond-greek-harbor", fact = "quest:keeper:pond";
const choose = (s, item) => holdChoice(s, "vale", { item, revision: s.revision });
const met = (s) => s.log.filter((e) => e.verb === "want_met" && e.ownerId === "keeper");
function arrangement() {
  const s = createLandingWorld(null, 23);
  s.opening.crossed = true;
  s.opening.met.moth = 0;
  s.locations.attic.anchored = true;
  s.actors.vale.place = "pond";
  s.actors.moth.place = "station";
  s.items.lamp.holder = "pond";
  fillLampFuel(s);
  s.items.lamp.lit = true;
  s.items.cloth.holder = "vale";
  s.actors.vale.heldItem = "cloth";
  return s;
}

test("Pip shares the Lamp request before the keeper lead on a second pond Talk", () => {
  let s = createLandingWorld(null, 23);
  const source = s.knowledge.facts[fact].source;
  const prior = s.log.find((e) => e.seq === source.eventSeq);
  assert.deepEqual([prior.actorId, prior.targetId, prior.locationId, prior.verb], ["keeper", "moth", "station", "talk"]);
  assert.deepEqual(prior.witnesses, ["keeper", "moth"]);
  assert(!knowsFact(s, "vale", fact));
  choose(s, null);
  s = act(act(s, { kind: "move", target: "pond" }), { kind: "talk", target: "moth" });
  assert(knowsFact(s, "vale", "quest:moth:lamp"));
  assert(!knowsFact(s, "vale", fact));
  s = act(s, { kind: "talk", target: "moth" });
  assert(knowsFact(s, "vale", fact));
  s = publishPipReply(s);
  assert.equal(s.knowledge.known.vale[fact].teller, "moth");
  const ids = availableCards(s), table = tableQuests(s, "vale", ids);
  const lead = table.find((t) => t.owner === "keeper");
  assert(!ids.includes("keeper"));
  assert.equal(lead.beside, "moth");
  assert.match(offerWords(lead.quest), /via Pip: Hold Black cloth at Black pond; keep the Lamp burning/u);
  const hidden = offerWords(lead.quest, (id) => id !== "lamp");
  assert.match(hidden, /keep a light burning/u);
  assert.doesNotMatch(hidden, /Lamp/u);
  const undiscovered = offerWords(lead.quest, () => false);
  assert.doesNotMatch(undiscovered, /Black cloth|Black pond|Lamp/u);
  assert.match(undiscovered, /keep a light burning on the ground/u);
  assert.equal(tableOwner(lead.id, s, "vale"), "moth");
  const row = besideOwners(ids, table);
  assert(row.indexOf(lead.id) < row.indexOf("moth"));
  const words = knowledgeFacts(s, "vale", nameOf).find((line) => line.includes("call the ship"));
  assert.match(words, /Pip told me this just now at Black pond/u);
  assert.match(words, /The keeper made the request at Empty station/u);
});

test("the keeper tells the same call at the Station without Pip and the lead waits at the Pond", () => {
  let s = createLandingWorld(null, 23);
  choose(s, null);
  s = act(act(s, { kind: "move", target: "pond" }), { kind: "move", target: "station" });
  assert.equal(s.items["keeper-log"], undefined);
  assert.equal(s.actors.keeper.place, "station");
  assert(!knowsFact(s, "vale", fact));
  s.actors.moth.place = "attic";
  s = act(s, { kind: "talk", target: "keeper" });
  const entry = s.log.findLast((e) => e.verb === "talk" && e.actorId === "vale");
  assert(!entry.witnesses.includes("moth"));
  assert.deepEqual(s.knowledge.known.vale[fact], {
    kind: "heard", teller: "keeper", eventSeq: entry.seq, learnedTurn: entry.turn,
  });
  assert.deepEqual(Object.keys(s.knowledge.facts).filter((id) => id.startsWith("quest:keeper:")), [fact]);
  assert.match(s.knowledge.facts[fact].text, /The keeper wants you to call the ship/u);
  assert.equal(s.crossings[crossing].discovered, false);
  assert.equal(met(s).length, 0);

  choose(s, "lamp");
  s = reload(act(s, { kind: "move", target: "pond" }));
  const ids = availableCards(s), table = tableQuests(s, "vale", ids);
  const lead = table.find((entry) => entry.owner === "keeper");
  assert(!ids.includes("moth") && !ids.includes("keeper"));
  assert.equal(lead.beside, "pond");
  assert.equal(lead.quest.atCall, true);
  assert.equal(tableOwner(lead.id, s, "vale"), "pond");
  assert.match(offerWords(lead.quest), /^The keeper: Hold Black cloth at Black pond/u);
  assert(besideOwners(ids, table).includes(lead.id));
  s = act(s, { kind: "move", target: "station" });
  assert.equal(tableOwner("offer:keeper", s, "vale"), "keeper");
});

test("an old save loses the keeper's log and keeps the keeper's call", () => {
  const old = JSON.parse(encodeSave(createLandingWorld(null, 23)));
  const book = "keeper-log";
  old.items[book] = { holder: "station", history: [] };
  old.memories[book] = structuredClone(old.memories.bell);
  const s = decodeSave(JSON.stringify(old));
  assert.equal(s.items[book], undefined);
  assert.equal(s.memories[book], undefined);
  assert.deepEqual(s.actors.keeper.want, old.actors.keeper.want);
  assert.deepEqual(s.knowledge.facts[fact], old.knowledge.facts[fact]);
  validateWorld(s);
});

test("shared history retains the request with matching source event chronology", () => {
  const s = dispatchShared({ op: "create", seed: 23, history: true }).world;
  const source = s.knowledge.facts[fact].source;
  assert.equal(s.actors.keeper.want.step.verb, "call");
  assert.equal(s.actors.keeper.place, "station");
  assert.equal(s.log.find((e) => e.seq === source.eventSeq).turn, source.turn);
  assert.equal(s.knowledge.known.moth[fact].learnedTurn, source.turn);
  assert.equal(s.knowledge.known.moth[fact].teller, "keeper");
});

test("all four crossing facts must hold for the same actor, even after discovery", () => {
  const missing = [
    (s) => { s.actors.vale.place = "station"; s.actors.moth.place = "pond"; },
    (s) => { s.actors.vale.heldItem = null; },
    (s) => { s.items.lamp.holder = "vale"; },
    (s) => { s.items.lamp.lit = false; },
    (s) => { s.items.lamp.fuel = 0; s.items.lamp.fuelRooms = 0; },
  ];
  for (const discovered of [false, true]) for (const remove of missing) {
    const s = arrangement();
    s.crossings[crossing].discovered = discovered;
    remove(s);
    settleCrossingUnlocks(s, senses);
    assert.equal(s.actors.keeper.completedQuest, undefined);
    assert.equal(s.actors.keeper.want.step.verb, "call");
    assert.equal(met(s).length, 0);
  }
});

test("the first signal brings a previously discovered ship and credits the call once", () => {
  const s = arrangement();
  s.crossings[crossing].discovered = true;
  s.actors.vale.heldItem = null;
  const turn = s.turn;
  assert.equal(s.transports["greek-ship"].dock, "greek-harbor");
  choose(s, "cloth");
  assert.equal(s.turn, turn);
  assert.equal(s.transports["greek-ship"].dock, "pond");
  assert.deepEqual([s.actors.keeper.completedQuest.by, s.actors.keeper.completedQuest.turn], ["vale", turn]);
  assert.equal(levelFor(s.actors.keeper.xp), 2);
  assert.equal(recordOf(s, "vale").questCount, 1);
  assert.equal(s.actors.keeper.trust.vale, 1);
  assert(!knowsFact(s, "vale", fact));
  assert.equal(tableQuest(s, "vale", "keeper").quest.completed.by, "vale");
  choose(s, "cloth");
  assert.equal(met(reload(s)).length, 1);
  assert.equal(s.actors.keeper.trust.vale, 1);
});

test("the drop records Vale before Pip can take the Lamp that same turn", () => {
  const s = arrangement();
  s.actors.moth.place = "pond";
  s.items.lamp.holder = "vale";
  const done = act(s, { kind: "drop", target: "pond", item: "lamp" });
  assert.equal(done.items.lamp.holder, "moth");
  assert.equal(done.actors.keeper.completedQuest.by, "vale");
  assert.deepEqual(met(done).map((e) => e.actorId), ["vale"]);
  const drop = done.log.find((e) => e.verb === "drop" && e.itemId === "lamp");
  const take = done.log.find((e) => e.verb === "take" && e.actorId === "moth" && e.itemId === "lamp");
  assert(drop.seq < met(done)[0].seq && met(done)[0].seq < take.seq);
});

test("only the caller is credited; a helper who knew of the call earns trust", () => {
  const s = arrangement();
  s.sharedVersion = 1;
  seatActors(s, ["vale", "mara"], ["vale", "mara"]);
  learnTold(s, "keeper", "mara");
  choose(s, "cloth");
  assert.equal(s.actors.keeper.completedQuest.by, "vale");
  assert.deepEqual(met(s).map((e) => e.actorId), ["vale"]);
  assert.equal(recordOf(s, "mara").questCount ?? 0, 0);
  assert.equal(s.actors.keeper.trust.mara, 1);
  assert.equal(levelFor(s.actors.keeper.xp), 2);
});

test("later Talk, custody changes, dawn replacement and reload cannot repay the deed", () => {
  let s = arrangement();
  choose(s, "cloth");
  const receipt = structuredClone(s.actors.keeper.completedQuest);
  s = act(act(s, { kind: "take", item: "lamp" }), { kind: "move", target: "station" });
  s = act(s, { kind: "talk", target: "keeper" });
  assert.equal(s.knowledge.known.vale[fact].teller, "keeper");
  s.turn += 48;
  s.revision += 48;
  fillWants(s, wantAPI(s), true);
  renewWant(s, "keeper", wantAPI(s));
  s = reload(s);
  assert.equal(s.actors.keeper.want, null);
  assert.deepEqual(s.actors.keeper.completedQuest, receipt);
  assert.equal(s.actors.keeper.trust.vale, 1);
  assert.equal(levelFor(s.actors.keeper.xp), 2);
  assert.equal(met(s).length, 1);
  assert.equal(tableQuest(s, "vale", "keeper"), null);
  const offers = createQuestTable()(s, "vale", availableCards(s)).filter(t => t.owner === "keeper" && !t.quest?.talk);
  assert.deepEqual(offers.map(t => t.quest?.holderCard), ["arcanum-9"]);
  assert(!rememberedQuests(s, "vale").some(q => q.offer === "keeper"));
  assert.equal(wantFact(s, "keeper", nameOf, "vale"), "Vale called the ship for me.");
  s.actors.keeper.completedQuest.by = "nobody";
  assert.throws(() => validateWorld(s));
});

test("a completed call cannot reappear as an unheard request or through Pip", () => {
  const s = arrangement();
  choose(s, "cloth");
  s.actors.vale.place = "station";
  const table = createQuestTable();
  const hasCall = () => table(s, "vale", availableCards(s)).some(entry => entry.owner === "keeper" && !entry.id.endsWith(":talk") && !entry.quest?.talk);
  assert.equal(hasCall(), false);
  assert.equal(tableQuest(s, "mara", "keeper"), null);
  learnTold(s, "keeper", "vale", s.actors.keeper.completedQuest.want);
  s.knowledge.known.vale[fact].teller = "moth";
  s.actors.keeper.place = "attic";
  assert(!availableCards(s).includes("keeper") && availableCards(s).includes("moth"));
  assert.equal(hasCall(), false);
  assert(!tableQuests(s, "vale", availableCards(s)).some(entry => entry.owner === "keeper"));
});

test("refuses a trade after the call without treating completion as a live want", () => {
  let s = arrangement();
  choose(s, "cloth");
  const receipt = structuredClone(s.actors.keeper.completedQuest);
  s = act(act(s, { kind: "take", item: "lamp" }), { kind: "move", target: "station" });
  s = act(s, { kind: "trade", target: "keeper", item: "lamp" });
  const trade = s.log.findLast((e) => e.verb === "trade" && e.actorId === "vale");
  assert.equal(trade.accepted, false);
  assert.equal(trade.reason, "wants-something-else");
  assert.equal(trade.wantId, undefined);
  assert.equal(s.actors.keeper.want, null);
  assert.deepEqual(s.actors.keeper.completedQuest, receipt);
  assert.equal(s.actors.keeper.trust.vale, 1);
  assert.equal(met(s).length, 1);
});

test("a completed call does not pin the keeper as an escort", () => {
  const s = arrangement();
  choose(s, "cloth");
  assert.equal(toldWant(s, "vale", "keeper"), true);
  assert.equal(s.actors.vale.companion, undefined);
  assert.equal(tableQuest(s, "vale", "keeper").quest.completed.by, "vale");
});

test("a saved call shows the ship's current berth and offers Wait then Board", () => {
  let s = arrangement();
  choose(s, "cloth");
  summonTransport(s, "greek-ship", "greek-harbor");
  s = reload(s);
  const card = () => tableQuest(s, "vale", "keeper").quest;
  const action = () => pickedQuestAction(card(), legalActions(s), s.revision, null);
  assert.match(offerWords(card()), /1 sea leg away/);
  assert.equal(action().label, "Wait for ship");
  s = act(s, { key: action().action.key });
  assert.equal(met(s).length, 1);
  assert.match(offerWords(card()), /at the berth/);
  assert.equal(action().label, "Board ship");
  s = act(s, { key: action().action.key });
  assert.equal(s.actors.vale.place, "greek-ship");
});

test("the saved call explains why the ship cannot appear when Sea is off", () => {
  let s = arrangement();
  choose(s, "cloth");
  const result = play(s, { kind: "pack", pack: "sea", enable: false });
  assert(result.ok, result.error);
  s = result.state;
  const card = tableQuest(s, "vale", "keeper").quest;
  assert.match(offerWords(card), /Sea is turned off/);
  assert.equal(pickedQuestAction(card, legalActions(s), s.revision, null), null);
});
