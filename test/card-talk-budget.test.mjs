import { expect, it } from "vitest";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { priorRefusal } from "../v2/card-game/world/social.mjs";
import { learnTold } from "../v2/card-game/quest-learn.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { newWant } from "../v2/card-game/want.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { earnTalk } from "../v2/card-game/conversation.mjs";
import { act, legal, reload } from "./helpers/play.mjs";

const talk = { kind: "talk", target: "keeper" };
const cloth = "quest:keeper:cloth", request = "quest:moth:wittgenstein";
function station(trust) {
  const world = createWorld({ seed: 5 });
  const { keeper, vale, moth, wittgenstein } = world.actors;
  keeper.place = vale.place = "station";
  moth.place = "pond";
  wittgenstein.place = "attic";
  keeper.trust.vale = trust;
  keeper.want = newWant("item", "cloth", 0);
  moth.want = newWant("person", "wittgenstein", 0);
  keeper.rumours = [{ kind: "item", subject: "bell", at: "pond", holder: null, teller: null, hops: 0, day: 0 }];
  learnTold(world, "moth", "keeper");
  return world;
}

function sharedTalk(world) {
  const result = dispatchShared({
    op: "play", world, actor: "vale", action: legal(world, talk).key,
    revision: world.revision, claimed: ["vale"], present: ["vale"],
  });
  expect(result.ok, result.error).toBe(true);
  return result.world;
}

function received(world) {
  const event = world.log.findLast(e => e.actorId === "vale" && e.verb === "talk");
  const cards = event.exchanged?.find(e => e.to === "vale")?.cards ?? [];
  const facts = Object.entries(world.knowledge.known.vale ?? {})
    .filter(([, fact]) => fact.teller === "keeper" && fact.eventSeq === event.seq).map(([id]) => id);
  expect(facts.sort()).toEqual(cards.filter(c => c.factId).map(c => c.factId).sort());
  return cards;
}

it.each([0, 1, 2])("spends trust %i on new requests and rumours only, across saves and shared turns", trust => {
  for (const play of [world => act(world, talk), sharedTalk]) {
    let world = station(trust);
    const remaining = [cloth, request, "bell"];
    do {
      const next = remaining.splice(0, trust + 1);
      expect(priorRefusal(world, "vale", legal(world, talk))).toBe("");
      world = reload(play(world));
      const cards = received(world);
      expect(cards.map(c => c.factId ?? c.id)).toEqual(next);
      expect(cards.every(c => c.fresh)).toBe(true);
      expect(world.actors.vale.recall.includes(request)).toBe(!remaining.includes(request));
      expect(world.actors.vale.rumours?.some(r => r.teller === "keeper" && r.subject === "bell") ?? false)
        .toBe(!remaining.includes("bell"));
    } while (remaining.length);
    earnTalk(world, "keeper", "vale");
    expect(received(reload(play(world)))).toEqual([]);
  }
});

it("a grievance blocks both direct and relayed knowledge even with high trust", () => {
  const world = station(2);
  world.motives.grievances.keeper.push({
    kind: "threat", other: "vale", turn: world.turn, weight: 1, item: "oil", reason: "Vale picked a fight.",
  });
  const after = reload(act(world, talk));
  expect(received(after)).toEqual([]);
  expect(narrativeContext(after).entities.find(e => e.id === "keeper").desire.items).toEqual([]);
  expect(after.actors.vale.recall ?? []).toEqual([]);
  expect(after.actors.vale.told ?? []).not.toContain("keeper");
  expect(after.actors.vale.rumours ?? []).toEqual([]);
});

it("does not deal a rumour when the listener keeps three firsthand reports instead", () => {
  const world = station(2);
  world.actors.vale.rumours = ["lamp", "cloth", "oil"].map(subject =>
    ({ kind: "item", subject, at: "pond", holder: null, teller: null, hops: 0, day: 0 }));
  const after = reload(act(world, talk));
  expect(after.actors.vale.rumours.map(r => r.subject).sort()).toEqual(["cloth", "lamp", "oil"]);
  expect(received(after).map(c => c.factId ?? c.id)).toEqual([cloth, request]);
});
