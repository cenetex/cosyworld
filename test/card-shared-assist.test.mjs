import { expect, it } from "vitest";
import { createWorld, encodeSave } from "../v2/card-game/world.mjs";
import { learnTold } from "../v2/card-game/quest-learn.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";

const play = (world, action, revision = world.revision) =>
  dispatchShared({ op: "play", world, actor: "vale", action, revision });

it("binds a shared assist to its source and rejects stale plays after setting it aside", () => {
  const { world } = dispatchShared({
    op: "create",
    save: encodeSave(createWorld({ opening: false })),
  });
  const vale = world.actors.vale;
  vale.place = "station";
  vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };

  world.actors.mara.trust.vale = 2;
  vale.trust.moth = 2;
  world.actors.moth.trust.mara = 2;
  const locked = dispatchShared({ op: "view", world, actor: "vale" });
  expect(locked.actions.some(a => a.kind === "assist")).toBe(false);
  expect(play(world, "assist:vale::station").ok).toBe(false);
  world.actors.moth.trust.vale = 1;
  const { actions } = dispatchShared({ op: "view", world, actor: "vale" });
  const offers = actions.filter((a) => a.kind === "assist" && a.target === "station");
  expect(offers).toHaveLength(1);
  const [offer] = offers;
  expect(offer.key).toBe("assist:vale::station");
  expect(play(world, "assist:vale::missing").ok).toBe(false);

  const helping = play(world, offer.key);
  expect(helping.ok).toBe(true);
  expect(helping.world.actors.vale.levelQuest.assist).toMatchObject({
    kind: "route", source: "station", want: { kind: "place", target: "station" },
  });
  expect(play(helping.world, offer.key).ok).toBe(false);
  const aside = helping.actions.find((a) => a.kind === "unassist");
  expect(aside).toMatchObject({ key: "unassist:vale::", target: null });
  expect(play(helping.world, aside, world.revision).ok).toBe(false);

  const released = play(helping.world, aside);
  expect(released.ok).toBe(true);
  expect(released.world.actors.vale.levelQuest.assist).toBeFalsy();
  expect(released.world.actors.vale.arcana.questCount).toBe(1);
  expect(released.actions.some((a) => a.kind === "unassist")).toBe(false);
  const stale = play(released.world, aside.key);
  expect(stale.ok).toBe(false);
  expect(stale.world.revision).toBe(released.world.revision);

  const taken = play(released.world, offer.key);
  taken.world.actors.moth.trust.vale = 0;
  const away = play(taken.world, taken.actions.find(a => a.kind === "move" && a.target === "behind-station"));
  expect(away.ok, away.error).toBe(true);
  expect(away.world.actors.vale.arcana.questCount).toBe(1);
  const back = play(away.world, away.actions.find(a => a.kind === "move" && a.target === "station"));
  expect(back.ok, back.error).toBe(true);
  expect(back.world.actors.vale.arcana.questCount).toBe(2);
  expect(back.world.actors.vale.levelQuest.assist).toBeUndefined();
});

it("retires a shared request for both players and only awards its helper", () => {
  const players = ["vale", "mara"];
  const seats = { claimed: players, present: players };
  let { world } = dispatchShared({ op: "create", ...seats, save: encodeSave(createWorld({ opening: false, seed: 17 })) });
  world.actors.moth.place = "pond";
  world.items.lamp.holder = "vale";
  for (const id of players) {
    const a = world.actors[id];
    a.place = "pond";
    a.visited = [...new Set([...a.visited, "pond"])];
    a.arcana = { proved: [], did: [], questCount: 3, readings: 0 };
    world.actors.moth.trust[id] = 2;
    learnTold(world, "moth", id);
  }
  function choose(actor, kind) {
    const { actions } = dispatchShared({ op: "view", world, actor, ...seats });
    const action = actions.find(a => a.kind === kind && a.target === "moth" &&
      (kind !== "give" || a.item === "lamp"));
    expect(action, actor + " " + kind).toBeDefined();
    const result = dispatchShared({ op: "play", world, actor, action, revision: world.revision, ...seats });
    expect(result.ok, result.error).toBe(true);
    world = result.world;
  }
  choose("mara", "assist");
  choose("vale", "assist");
  choose("vale", "give");
  for (const id of players) expect(world.actors[id].levelQuest.assist).toBeUndefined();
  expect(world.actors.vale.arcana.questCount).toBe(4);
  expect(world.actors.mara.arcana.questCount).toBe(3);
});
