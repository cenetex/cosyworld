import { privateView } from "../v2/card-game/learning.mjs";
import { expect, it } from "vitest";
import { characterSheet } from "../v2/card-game/character-sheet.mjs";
import { recordConversation } from "../v2/card-game/conversation.mjs";
import { questFactId } from "../v2/card-game/knowledge.mjs";
import { ownerCard, questCards } from "../v2/card-game/quest-card.mjs";
import { questIdeaId, validQuestIdeaId, witnessedQuestIdeas } from "../v2/card-game/quest-ideas.mjs";
import { holdQuest, settleWants } from "../v2/card-game/want.mjs";
import { addLog, createWorld, wantAPI } from "../v2/card-game/world.mjs";
import { validArcMemory } from "../v2/card-game/world/arc-memory.mjs";
import { questFor, toldWant } from "../v2/card-game/talk-quest.mjs";
import { questing } from "./helpers/first-quest.mjs";
import { act, lifeFor, reload } from "./helpers/play.mjs";

const chamuel = "solar-chamuel", samael = "solar-samael", court = "solar-bell-court";
const entryFor = (s, verb, item) =>
  s.log.findLast((e) => e.kind === "action" && e.verb === verb && e.itemId === item);
const factFor = (s, entry) => s.knowledge.facts["event:" + entry.seq];

function heldFrom(world, owner) {
  expect(toldWant(world, "vale", owner)).toBe(true);
  const request = questFor(world, owner, world.actors[owner].want);
  expect(holdQuest(world, "vale", request, `quest:from:${owner}`)).toBeTruthy();
  return world;
}

function bellSearch() {
  const s = questing(createWorld({ seed: 7 }));
  const vale = s.actors.vale;
  vale.place = court;
  vale.visited.push("solar-cloud-landing", court);
  vale.want = null;
  s.crossings["divine-heights-cloud-landing"].discovered = true;
  s.items.bell.holder = "vale";
  s.turn = s.revision = 1;
  for (const id of [chamuel, samael, "keeper"]) s.actors[id].place = court;
  for (const [actor, target] of [[samael, "keeper"], [chamuel, samael]]) {
    addLog(s, "World", "The two speak.", {
      kind: "action", verb: "talk", actorId: actor, targetId: target, locationId: court,
    });
    recordConversation(s, s.log.at(-1));
    settleWants(s, [actor], wantAPI(s), { kind: "talk", actor, target });
  }
  s.actors.keeper.place = "station";
  return s;
}

it("keeps the angels' Bell wants and heard sources distinct across a save, then joins them to one witnessed return", () => {
  lifeFor(false);
  let world = bellSearch();
  const ideaId = questIdeaId(chamuel, world.actors[chamuel].want);
  expect(ideaId).toBeTruthy();
  expect(questIdeaId(samael, world.actors[samael].want)).toBe(ideaId);

  world = act(world, { kind: "talk", target: chamuel });
  world = act(world, { kind: "talk", target: samael });
  const requests = [chamuel, samael].map((owner) => questFactId(owner, world.actors[owner].want));
  expect(requests[0]).not.toBe(requests[1]);
  world = heldFrom(world, samael);
  const arcade = "solar-ledger-arcade";
  world = act(world, { kind: "move", target: arcade, item: "bell" });
  world = act(world, { kind: "move", target: court, item: "bell" });
  const legacy = structuredClone(world);
  for (const id of requests) delete legacy.knowledge.facts[id].ideaIds;
  const upgraded = reload(legacy);
  for (const id of requests) expect(upgraded.knowledge.facts[id].ideaIds).toEqual([ideaId]);
  world = reload(world);
  expect(world.items.bell.holder).toBe("vale");
  expect(ownerCard(world, "vale", samael)).toMatchObject({ ideaId });
  for (const [i, owner] of [chamuel, samael].entries()) {
    expect(questIdeaId(owner, world.actors[owner].want)).toBe(ideaId);
    expect(world.knowledge.facts[requests[i]].ideaIds).toEqual([ideaId]);
    expect(world.knowledge.known.vale[requests[i]]).toMatchObject({ kind: "heard", teller: owner });
    expect(world.log.some((e) => e.actorId === owner && e.wantMet?.target === court)).toBe(false);
  }

  world = reload(act(world, { kind: "drop", item: "bell" }));
  expect(world.items.bell.holder).toBe(court);
  expect(questCards(world).some((card) => card.ideaId === ideaId)).toBe(false);
  const drop = entryFor(world, "drop", "bell");
  const fact = factFor(world, drop);
  expect(fact.ideaIds).toEqual([ideaId]);
  for (const owner of [chamuel, samael]) {
    expect(world.log.filter((e) => e.actorId === owner && e.wantMet?.target === court)).toHaveLength(1);
    expect(world.knowledge.known[owner][fact.id]).toMatchObject({ kind: "witnessed", eventSeq: drop.seq });
  }
  expect(world.knowledge.known.keeper?.[fact.id]).toBeUndefined();
  const card = () => characterSheet(world, { known: () => true }).accomplishments.filter(c => c.seq === drop.seq);
  expect(card()).toMatchObject([{ placeId: court, itemId: "bell", helps: [chamuel, samael], minor: { suit: "Bell" } }]);
  expect(privateView(world, "mara").actors.vale.arcMemory).toBeUndefined();
  const original = card();
  world = reload(act(world, { kind: "take", item: "bell" }));
  expect(card()).toEqual(original);
  const retained = entryFor(world, "drop", "bell");
  retained.witnesses = retained.witnesses.filter(id => id !== samael);
  expect(validArcMemory(world, "vale")).toBe(false);
});

it("restores Pip's light condition on reload and only records fulfillment for the lit handoff", () => {
  lifeFor(false);
  let world = questing(createWorld({ seed: 23 }));
  for (const id of ["vale", "moth"]) world.actors[id].place = "pond";
  world.actors.vale.want = null;
  world.items.lamp.holder = "vale";
  world.actors.vale.heldItem = "lamp";
  world = heldFrom(act(world, { kind: "talk", target: "moth" }), "moth");
  const want = world.actors.moth.want;
  const ideaId = questIdeaId("moth", want);
  const requestId = questFactId("moth", want);
  expect(ideaId).toBeTruthy();
  expect(world.knowledge.facts[requestId]).toMatchObject({ ideaIds: [ideaId], text: "Pip wants the lit Lamp." });
  expect(questCards(world)).toEqual([expect.objectContaining({ ideaId, lit: true })]);

  const legacy = structuredClone(world);
  delete legacy.actors.vale.want.lit;
  delete legacy.knowledge.facts[requestId].ideaIds;
  legacy.knowledge.facts[requestId].text = "Pip wants the Lamp.";
  const upgraded = reload(legacy);
  expect(upgraded.knowledge.facts[requestId].ideaIds).toEqual([ideaId]);
  expect(ownerCard(upgraded, "vale", "moth")).toMatchObject({ ideaId, lit: true });

  world = reload(world);
  expect(world.knowledge.known.vale[requestId]).toMatchObject({ kind: "heard", teller: "moth" });
  const handoff = { kind: "give", target: "moth", item: "lamp" };
  const dark = structuredClone(world);
  Object.assign(dark.items.lamp, { lit: false, fuel: 0, fuelRooms: 0 });
  const deliveredDark = reload(act(dark, handoff));
  expect(deliveredDark.items.lamp).toMatchObject({ holder: "moth", lit: false });
  expect(ownerCard(deliveredDark, "vale", "moth")).toMatchObject({ ideaId, lit: true });
  expect(deliveredDark.actors.moth.want).toMatchObject({ target: "lamp", lit: true });
  expect(factFor(deliveredDark, entryFor(deliveredDark, "give", "lamp")).ideaIds).toBeUndefined();

  const deliveredLit = reload(act(world, handoff));
  expect(deliveredLit.items.lamp).toMatchObject({ holder: "moth", lit: true });
  expect(deliveredLit.actors.moth.want).not.toMatchObject({ kind: "item", target: "lamp" });
  expect(questCards(deliveredLit)).toEqual([]);
  const give = entryFor(deliveredLit, "give", "lamp");
  const fact = factFor(deliveredLit, give);
  expect(fact.ideaIds).toEqual([ideaId]);
  expect(deliveredLit.knowledge.known.vale[fact.id]).toMatchObject({ kind: "witnessed", eventSeq: give.seq });
});

it("links ordinary requests to their accepted terms without conflating light, helpers or refusals", () => {
  const s = createWorld();
  const handoff = { kind: "item", target: "oil" };
  const visit = { kind: "place", target: "pond" };
  for (const [want, action] of [
    [handoff, { verb: "give", itemId: "oil", targetId: "moth" }],
    [visit, { verb: "accompany", destinationId: "pond", targetId: "moth" }],
  ]) {
    const id = questIdeaId("moth", want);
    const assist = questFor(s, "moth", want);
    expect(validQuestIdeaId(id)).toBe(true);
    expect(questIdeaId("vale", assist)).toBe(id);
    expect(questIdeaId("keeper", want)).not.toBe(id);
    const met = [{ actorId: "moth", want }, { actorId: "vale", want: assist }];
    const event = { actorId: "vale", accepted: true, ...action };
    expect(witnessedQuestIdeas(met, event)).toEqual([id]);
    expect(witnessedQuestIdeas(met, { ...event, targetId: "keeper" })).toEqual([]);
    expect(witnessedQuestIdeas(met, { ...event, accepted: false })).toEqual([]);
  }
  expect(questIdeaId("moth", handoff)).not.toBe(questIdeaId("moth", { ...handoff, lit: false }));
  expect(questIdeaId("moth", { ...handoff, tag: "food" })).toBeNull();
  expect(questIdeaId("vale", { ...visit, from: "quest:place:pond" })).toBeNull();
});

it("keeps the carrier, destination and actual item in a witnessed delivery", () => {
  const want = { kind: "item", target: "oil", step: { verb: "bring", at: "station" } };
  const met = [{ actorId: "vale", want }];
  const id = questIdeaId("vale", want);
  const event = {
    kind: "action", verb: "move", actorId: "vale", fromLocationId: "behind-station", locationId: "station",
    items: [{ id: "oil", holder: "vale" }],
  };
  const witnessed = (overrides, hands = { oil: "vale" }) =>
    witnessedQuestIdeas(met, { ...event, ...overrides }, undefined, hands);
  expect(validQuestIdeaId(id)).toBe(true);
  expect(witnessed({})).toEqual([id]);
  expect(witnessed({ itemId: "oil" }, {})).toEqual([]);
  const trip = { verb: "accompany", targetId: "moth", destinationId: "station", accepted: true };
  expect(witnessed(trip)).toEqual([id]);
  for (const mismatch of [{ actorId: "mara" }, { locationId: "pond" }, { fromLocationId: "station" },
    { items: [{ id: "oil", holder: "station" }] }, { items: [{ id: "lamp", holder: "vale" }] },
    { ...trip, accepted: false }, { ...trip, destinationId: "pond" }, { generated: true }])
    expect(witnessed(mismatch)).toEqual([]);
});

it.each(["move", "accompany"])("links a carried request to the witnessed %s without selecting the item", kind => {
  lifeFor(false);
  const s = createWorld({ opening: false, seed: 17 });
  const yard = "behind-station";
  s.actors.vale.place = s.actors.moth.place = yard;
  s.actors.vale.visited.push(yard);
  s.actors.moth.trust.vale = 3;
  s.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
  s.items.oil.holder = s.items.lamp.holder = "vale";
  s.actors.vale.heldItem = "lamp";
  const helping = act(s, { kind: "assist", target: "oil" });
  const idea = questIdeaId("vale", helping.actors.vale.levelQuest.assist.want);
  const done = reload(act(helping, kind === "move" ? { kind, target: "station", item: null }
    : { kind, target: "moth", destination: "station" }));
  const event = done.log.find(e => e.verb === kind && e.actorId === "vale");
  expect(event.itemId).toBeFalsy();
  expect(event.locationId).toBe("station");
  expect(factFor(done, event).ideaIds).toContain(idea);
});

it.each(["give", "drop"])("settles an assisted %s through one witnessed outcome", kind => {
  lifeFor(false);
  let s = createWorld({ opening: false, seed: 17, packScopes: { "greek-drama": "full" } });
  s.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
  s.actors.keeper.trust.vale = 3;
  const giving = kind === "give", item = giving ? "oil" : "greek-jurors-pay";
  const place = giving ? "station" : "greek-assembly", source = giving ? item : place;
  s.actors.vale.place = place;
  s.items[item].holder = "vale";
  s.actors.vale.heldItem = item;
  if (giving) {
    s.actors.keeper.place = place;
    const want = { kind: "item", target: item, since: 0, refusals: 0,
      from: "quest:item:oil", story: true, step: { verb: "give", to: "keeper" } };
    s.ecosystem = { itemDesire: { oil: { kind: "holder", target: "keeper" } } };
    s.actors.vale.levelQuest = { level: 2, version: 2, phase: "helping", earnedLevel: 1,
      since: 0, target: "attic", earned: [], receipts: [], start: place,
      assist: { kind: "item", source, want } };
  } else {
    s.placeCard = { [place]: item };
    s = act(s, { kind: "assist", target: place });
  }
  const { want } = s.actors.vale.levelQuest.assist;
  const done = reload(act(reload(s), { kind, item, target: giving ? "keeper" : place }));
  const event = entryFor(done, kind, item);
  expect(factFor(done, event).ideaIds).toContain(questIdeaId("vale", want));
  expect(done.actors.vale.levelQuest.receipts).toMatchObject([{ seq: event.seq, source }]);
  expect(characterSheet(done, { known: () => true }).accomplishments).toMatchObject([
    { seq: event.seq, placeId: place, itemId: item },
  ]);
});
