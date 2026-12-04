import { expect, it } from "vitest";
import {
  createQuestMusic,
  OAK_QUEST_SONGS,
} from "../v2/card-game/quest-music.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { newWant } from "../v2/card-game/want.mjs";
import { act } from "./helpers/play.mjs";

const storage = () => {
  const values = new Map();
  return { getItem: (k) => values.get(k), setItem: (k, v) => values.set(k, v) };
};
function complete(world, actorId = "vale", ownerId = "oak") {
  world.log.push({ seq: ++world.eventSeq, verb: "want_met", actorId, ownerId });
}
const empty = () => ({ eventSeq: 0, log: [] });

it("plays after a real learned Oak quest completes, not after talking", () => {
  let world = createWorld();
  world.actors.vale.place = "forest-garden";
  world.items.lamp.holder = "vale";
  world.items.lamp.lit = true;
  world.items.lamp.fuel = 12;
  world.actors.vale.heldItem = "lamp";
  world = act(world, { kind: "move", target: "forest-oak" });
  world.actors.oak.want = newWant("item", "lamp", world.turn);
  const reward = createQuestMusic({ storage: storage() });
  reward.watch(world, "vale", "one");
  world = act(world, { kind: "talk", target: "oak" });
  reward.watch(world, "vale", "one");
  expect(reward.current).toBe(null);
  world = act(world, { kind: "give", target: "oak", item: "lamp" });
  reward.watch(world, "vale", "one");
  expect(reward.current).toBe("oak-dreams");
});

it("ignores old completions and rewards only this player helping Oak", () => {
  const world = empty();
  complete(world);
  const reward = createQuestMusic({ storage: storage() });
  reward.watch(world, "vale", "one");
  complete(world, "oak");
  complete(world, "mara");
  complete(world, "vale", "moth");
  reward.watch(world, "vale", "one");
  expect(reward.current).toBe(null);
  complete(world);
  world.turn = 100;
  reward.watch(world, "vale", "one");
  expect(reward.current).toBe("oak-dreams");
  reward.completed("oak-dreams");
  reward.watch(world, "vale", "one");
  reward.watch({ eventSeq: 0, log: [] }, "vale", "one");
  expect(reward.current).toBe(null);
});

it("queues every completion and cycles all downloaded alternates", () => {
  const world = empty();
  const reward = createQuestMusic({ storage: storage() });
  reward.watch(world, "vale", "one");
  for (let i = 0; i <= OAK_QUEST_SONGS.length; i++) complete(world);
  reward.watch(world, "vale", "one");
  for (const song of [...OAK_QUEST_SONGS, OAK_QUEST_SONGS[0]]) {
    expect(reward.current).toBe(song);
    reward.completed("battle");
    expect(reward.current).toBe(song);
    reward.completed(song);
  }
  expect(reward.current).toBe(null);
});

it("remembers the next alternate across reloads, with separate world and avatar scopes", () => {
  const saved = storage();
  const world = empty();
  const first = createQuestMusic({ storage: saved });
  first.watch(world, "vale", "world-a:vale");
  complete(world);
  first.watch(world, "vale", "world-a:vale");
  const second = createQuestMusic({ storage: saved });
  second.watch(world, "vale", "world-a:vale");
  expect(second.current).toBe(null);
  complete(world);
  second.watch(world, "vale", "world-a:vale");
  expect(second.current).toBe("oak-bois");
  second.watch(world, "mara", "world-a:mara");
  expect(second.current).toBe(null);
  complete(world, "mara");
  second.watch(world, "mara", "world-a:mara");
  expect(second.current).toBe("oak-dreams");
  second.watch(world, "vale", "world-b:vale");
  expect(second.current).toBe(null);
});

it("keeps rewards available when browser storage is denied", () => {
  const denied = () => {
    throw new Error("storage denied");
  };
  const reward = createQuestMusic({
    storage: { getItem: denied, setItem: denied },
  });
  const world = empty();
  reward.watch(world, "vale", "one");
  complete(world);
  reward.watch(world, "vale", "one");
  expect(reward.current).toBe("oak-dreams");
});
