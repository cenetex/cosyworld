import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";
import { entityActive } from "../v2/card-game/pack-registry.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/pack-rules.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { createWorld, decodeSave, encodeSave, legalActions } from "../v2/card-game/world.mjs";
import { coordinateNarrative } from "../v2/card-game/world/elysium-coordinates.mjs";
import { candidates } from "../v2/card-game/world/arcana.mjs";
import { act, reload } from "./helpers/play.mjs";
import { stepToward } from "./helpers/c-find.mjs";

const room = (n) => `elysium-void-${String(n).padStart(3, "0")}`;
const [outer, middle, inner] = ["outer", "middle", "inner"].map((ring) => `elysium-ring-${ring}`);
const wayfinder = "elysium-wayfinder";
const keystone = "elysium-keystone";
const ledge = "elysium-keystone-ledge";
const spiral = "elysium-gold-spiral";
const move = (world, target) => act(world, { kind: "move", target });
const take = (world, item) => act(world, { kind: "take", item });
const drop = (world, item) => act(world, { kind: "drop", item });

function readyAtStation(world) {
  world.turn = world.revision = DAYLIGHT_TURNS;
  world.actors.vale.place = "station";
  for (const item of Object.values(world.items))
    if (item.holder === "vale") item.holder = "station";
  world.items[wayfinder].holder = "station";
  return world;
}

const arrive = () => move(take(readyAtStation(createWorld({ seed: 17 })), wayfinder), room(1));
const opens = (world, numbers) => numbers.map((n) => entityActive(world, room(n)));
const checkpoint = (world, number) => world.elysiumFrontier[room(number)];

function visit(world, to) {
  while (world.actors.vale.place !== to) {
    const step = stepToward(world, to);
    expect(step, `a path to ${to} from ${world.actors.vale.place}`).toBeTruthy();
    world = move(world, step);
  }
  return world;
}

function setDown(world, item, number) {
  const held = take(visit(world, world.items[item].holder), item);
  return drop(visit(held, room(number)), item);
}

it("opens the prime pairs, keeps discoveries, and reaches generated Void content", () => {
  let world = arrive();
  const resident = "elysium-frontier-resident-010", relic = "elysium-frontier-relic-010";
  const generated = [["resident", resident], ["item", relic], ["place", room(10)]];
  for (const [kind, id] of generated) expect(candidates(world, kind)).not.toContain(id);
  expect(opens(world, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toEqual([
    true, true, true, false, false, false, false, false, false, false,
  ]);
  expect([outer, middle, inner].map((id) => world.items[id].holder)).toEqual([room(2), ledge, room(1)]);
  world = setDown(world, middle, 2);
  expect(opens(world, [4, 5, 6, 7])).toEqual([true, true, false, false]);
  expect(checkpoint(world, 5)).toEqual(checkpoint(world, 4));
  world = setDown(world, inner, 2);
  expect(opens(world, [8])).toEqual([false]);
  world = setDown(world, inner, 1);
  world = setDown(world, outer, 3);
  expect(opens(world, [6, 7])).toEqual([true, true]);
  expect(checkpoint(world, 7)).toEqual(checkpoint(world, 6));

  world = setDown(world, outer, 4);
  expect(opens(world, [8])).toEqual([false]);
  world = setDown(setDown(world, outer, 2), inner, 2);
  expect(checkpoint(world, 8).address).toEqual([2, 2, 2]);
  expect(coordinateNarrative(world, room(8)).address).toEqual([5, 3, 1]);
  world = setDown(setDown(setDown(world, inner, 1), middle, 3), outer, 3);
  expect(checkpoint(world, 9).address).toEqual([3, 3, 1]);

  world = drop(visit(take(visit(world, ledge), keystone), room(1)), keystone);
  world = drop(visit(world, spiral), wayfinder);
  world = visit(visit(world, room(8)), room(9));
  expect(opens(world, [8, 9, 10, 11])).toEqual([true, true, false, false]);
  world = setDown(setDown(world, outer, 2), middle, 5);
  expect(opens(world, [10, 11])).toEqual([true, true]);
  expect(checkpoint(world, 10)).toEqual(checkpoint(world, 11));
  world = visit(reload(world), room(10));
  for (const [kind, id] of generated) expect(candidates(world, kind)).toContain(id);
  world = act(world, { kind: "talk", target: resident });
  world = reload(take(world, relic));
  expect(world.items[relic].holder).toBe("vale");

  world = setDown(setDown(world, middle, 2), inner, 3);
  expect(opens(world, [12, 13])).toEqual([true, true]);
  world = setDown(setDown(world, middle, 7), inner, 1);
  expect(opens(world, [14, 15])).toEqual([true, false]);
  world = setDown(setDown(world, outer, 5), middle, 3);
  expect(opens(world, [15, 17])).toEqual([true, true]);
  world = setDown(setDown(world, outer, 2), inner, 3);
  expect(opens(world, [18, 19])).toEqual([true, true]);
  world = setDown(setDown(world, middle, 2), inner, 5);
  expect(opens(world, [20])).toEqual([true]);
  world = setDown(setDown(setDown(world, inner, 1), middle, 3), outer, 7);
  expect(opens(world, [21])).toEqual([true]);
  expect(visit(reload(world), room(21)).actors.vale.place).toBe(room(21));
});

it("commits the first chamber pair for both shared travelers", () => {
  const ready = visit(take(visit(arrive(), ledge), middle), room(2));
  const world = dispatchShared({ op: "create", save: encodeSave(ready) }).world;
  world.actors.mara.place = room(3);
  const seats = ["vale", "mara"];
  const request = (world, actor, op = "view", action) =>
    dispatchShared({ world, actor, op, action, claimed: seats, present: seats });
  const canEnter = (world) => request(world, "mara").actions.some(
    ({ kind, target }) => kind === "move" && target === room(4),
  );
  expect(canEnter(world)).toBe(false);
  const action = request(world, "vale").actions.find(({ kind, item }) => kind === "drop" && item === middle);
  const played = request(world, "vale", "play", action.key);
  expect(played.ok, played.error).toBe(true);
  expect(canEnter(request(played.world, "mara", "validate").world)).toBe(true);
});
