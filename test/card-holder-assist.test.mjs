import { expect, it } from "vitest";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { arcanaLevel } from "../v2/card-game/world/arcana-record.mjs";
import { levelQuest } from "../v2/card-game/world/level-quest.mjs";
import { act, lifeFor, reload } from "./helpers/play.mjs";

const walk = (s, target) => act(s, { kind: "move", target, item: null });
const wait = s => act(s, a => a.kind === "wait" && !a.sleep);
const keeper = s => act(s, { kind: "talk", target: "keeper" });
const collect = s => act(s, { kind: "accept", tarot: 0, label: "Collect" });

function atPond(questCount = 1) {
  lifeFor(false);
  const s = createWorld({ opening: false, seed: 17 }), a = s.actors.vale;
  a.place = "pond";
  a.visited = [...new Set([...a.visited, "pond"])];
  s.items.lamp.holder = "vale";
  a.heldItem = "lamp";
  s.actors.moth.trust.vale = 1;
  s.turn = s.revision = 25;
  const invitations = ["arcanum-12", "arcanum-9"];
  a.arcana = { proved: [], did: [], questCount, readings: 0, invitations, favors: [...invitations] };
  return act(s, { kind: "accept", holder: "whiskerwind" });
}

it("counts an accepted story as a first request while keeping introductory rest", () => {
  const s = reload(walk(keeper(walk(atPond(0), "station")), "pond"));
  expect(arcanaLevel(s, "vale")).toBe(0);
  expect(s.actors.vale.arcana.questCount).toBe(1);
  expect(levelQuest(s)).toMatchObject({ pendingRest: true, receipts: [{ source: "whiskerwind" }] });
  expect(reload(collect(s)).actors.vale.arcana.questCount).toBe(1);
});

it("counts two accepted stories once each and keeps the personal act and rest", () => {
  let s = reload(walk(keeper(walk(atPond(), "station")), "pond"));
  expect(levelQuest(s)).toMatchObject({ seals: 1, phase: "helping", receipts: [{ source: "whiskerwind" }] });
  s = reload(collect(s));
  expect(levelQuest(s).seals).toBe(1);
  s = act(s, { kind: "accept", holder: "keeper" });
  s = reload(walk(keeper(walk(s, "station")), "pond"));
  expect(levelQuest(s)).toMatchObject({ seals: 2, phase: "personal" });
  s = reload(collect(s));
  expect(s.actors.vale.arcana.questCount).toBe(3);
  expect(arcanaLevel(s, "vale")).toBe(1);
  expect(levelQuest(s).root.target).toBe("station");
  s = reload(walk(s, "station"));
  expect(levelQuest(s).phase).toBe("rest");
  expect(arcanaLevel(s, "vale")).toBe(1);
  expect(levelQuest(s).root.target).toBe("station");
  if (!legalActions(s).some(a => a.sleep)) s = wait(s);
  s = reload(act(s, a => a.sleep));
  expect(arcanaLevel(s, "vale")).toBe(2);
});

it("preserves a selected assist when a holder story ends", () => {
  let s = walk(atPond(), "station");
  s = act(s, { kind: "assist", target: "station" });
  s = reload(walk(keeper(s), "pond"));
  expect(levelQuest(s)).toMatchObject({ seals: 1, assist: { source: "station" } });
  s = reload(walk(walk(walk(collect(s), "station"), "behind-station"), "station"));
  expect(levelQuest(s)).toMatchObject({ seals: 2, phase: "personal", assist: null });
});

it("awards only one seal when two accepted stories finish on the same action", () => {
  let s = act(atPond(), { kind: "accept", holder: "keeper" });
  s = reload(walk(keeper(walk(s, "station")), "pond"));
  expect(s.actors.vale.arcana.spread.map(slot => slot.done)).toEqual([true, true]);
  expect(levelQuest(reload(collect(collect(s)))).seals).toBe(1);
});
