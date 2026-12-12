import { expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { humanAvatarIds, seatActors } from "../v2/card-game/human-cast.mjs";
import { homeOf } from "../v2/card-game/world/home.mjs";
import { actorEffectiveLevel } from "../v2/card-game/world/ecosystem.mjs";
import { arcanaLevel, questThreshold } from "../v2/card-game/world/arcana-record.mjs";
import { levelQuest } from "../v2/card-game/world/level-quest.mjs";
import { act, reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";

function tableFor(id) {
  const s = seatActors(createWorld({ opening: false, seed: 17 }), [id], [id]);
  s.sharedVersion = 1;
  s.playerActorId = id;
  return s;
}

it.each(humanAvatarIds)("keeps %s’s first request through reload until a rest at home", id => {
  let s = tableFor(id);
  const a = s.actors[id];
  a.place = s.actors.moth.place = "pond";
  a.visited = [...new Set([...a.visited, a.place])];
  s.items.lamp.holder = id;
  a.heldItem = "lamp";
  s = act(s, { kind: "talk", target: "moth" }, id);
  expect(s.items.lamp.lit).toBe(true);
  s = reload(act(s, { kind: "give", target: "moth", item: "lamp" }, id));
  expect(levelQuest(s, id)).toMatchObject({ level: 1, pendingRest: true, atGoal: false });
  expect(arcanaLevel(s, id)).toBe(0);
  const home = homeOf(id);
  s.actors[id].place = home;
  s.actors[id].visited = [...new Set([...s.actors[id].visited, home])];
  const waiting = reload(act(s, "wait", id));
  expect(arcanaLevel(waiting, id)).toBe(0);
  const rested = reload(act(waiting, { sleep: true }, id));
  expect(actorEffectiveLevel(rested, id)).toBe(1);
  expect(levelQuest(rested, id)).toMatchObject({ level: 2, required: 2, seals: 0, phase: "helping" });
});

it.each(humanAvatarIds)("preserves %s’s pending legacy rest and starts III on the new terms", id => {
  const s = tableFor(id);
  const a = s.actors[id];
  a.place = "greek-palace";
  a.visited = [...new Set([...a.visited, a.place])];
  a.arcana = { proved: [], did: [], questCount: questThreshold(15), readings: 0 };
  expect(actorEffectiveLevel(s, id)).toBe(15);
  a.arcana.questCount = 2;
  const goal = "greek-sanctuary";
  expect(levelQuest(s, id)).toMatchObject({ pendingRest: true, atGoal: false, root: { target: goal } });
  const here = act(s, { kind: "move", target: goal, item: null }, id);
  const waiting = reload(act(here, "wait", id));
  expect(arcanaLevel(waiting, id)).toBe(1);
  expect(levelQuest(waiting, id).atGoal).toBe(true);
  const rested = reload(act(waiting, { sleep: true }, id));
  expect(arcanaLevel(rested, id)).toBe(2);
  expect(levelQuest(rested, id)).toMatchObject({ required: 3, seals: 0, locked: true });
});
