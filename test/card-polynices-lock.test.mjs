import { expect, it } from "vitest";
import {
  createWorld,
  exits,
  holdChoice,
  legalActions,
  plan,
  play,
  questOffers,
} from "../v2/card-game/world.mjs";
import { fillLampFuel, settleLamp } from "../v2/card-game/lamp-state.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { isLockedBox, lockedQuest } from "../v2/card-game/locked-box.mjs";
import { visibleExits } from "../v2/card-game/world/geography.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { packTalkChoice } from "../v2/card-game/pack-registry.mjs";
import { reload } from "./helpers/play.mjs";

const pack = "greek-drama",
  field = "greek-battlefield",
  hollow = "greek-polynices-hollow";
const shade = "greek-polynices-shade",
  antigone = "greek-antigone",
  heard = "greek-polynices-heard";
const seats = { actor: "vale", claimed: ["vale"], present: ["vale"] };
function start(shared = false) {
  const world = shared
    ? dispatchShared({ op: "create", seed: 9 }).world
    : createWorld();
  world.turn = world.revision = 36;
  world.items.lamp.holder = hollow;
  settleLamp(world);
  delete world.opening;
  world.crossings["pond-greek-harbor"].discovered = true;
  world.actors.vale.place = world.actors[antigone].place = field;
  world.actors.vale.visited.push("pond", "greek-gate", field);
  world.items["greek-creon-writ"].holder = "greek-guard";
  world.packs[pack].met[shade] = 35;
  return world;
}

it("shows the box's quest with or without a held quest, and offers no Accept", () => {
  const free = start();
  const stands = (w) =>
    questOffers(w).find((o) => o.id === `quest:box:${hollow}`);
  expect(stands(free)).toBeTruthy();
  const held = structuredClone(free);
  held.actors.vale.want = {
    kind: "place",
    target: "pond",
    since: 0,
    refusals: 0,
  };
  expect(stands(held)).toBeTruthy();
  const wait = (w) =>
    play(w, legalActions(w).find((a) => a.kind === "wait" && !a.sleep)).state;
  expect(wait(free).actors.vale.want).toBeNull();
  expect(stands(wait(free))).toBeTruthy();
  for (const w of [free, wait(held)])
    expect(legalActions(w).some((a) => a.kind === "accept" && a.box === hollow)).toBe(false);
  expect(wait(held).actors.vale.want).toMatchObject({ target: "pond" });
});

it.each([
  [false, 36],
  [true, 36],
  [false, 47],
  [true, 47],
])(
  "opens the same route through a player's Talk (shared: %s, turn: %s)",
  (shared, turnOfNight) => {
    let world = start(shared);
    world.turn = world.revision = turnOfNight - 1;
    const act = (kind, target) => {
      const actions = shared
        ? dispatchShared({ op: "view", world, ...seats }).actions
        : legalActions(world);
      const action = actions.find(
        (a) =>
          a.kind === kind &&
          (a.target === target || a.box === target || (kind === "wait" && !a.sleep)),
      );
      expect(action, kind).toBeTruthy();
      const result = shared
        ? dispatchShared({ op: "play", world, action, ...seats })
        : play(world, action);
      expect(result.ok, result.error).toBe(true);
      world = result.world || result.state;
    };
    for (const actor of ["vale", antigone])
      expect(exits(world, field, actor)).not.toContain(hollow);
    act("wait");
    expect(world.turn).toBe(turnOfNight);
    expect(plan(world, antigone).action?.target).not.toBe(hollow);
    expect(homeOf(antigone, world)).toBe(hollow);
    expect(isLockedBox(world, hollow)).toBe(true);
    expect(lockedQuest(world, hollow).cards).toEqual([]);
    expect(world.actors.vale.want).toBeNull();
    expect(isLockedBox(world, hollow)).toBe(true);
    world.items.lamp.holder = antigone;
    fillLampFuel(world);
    holdChoice(world, antigone, { item: "lamp", revision: world.revision });
    act("talk", shade);
    expect(world.packs[pack].flags[heard]).toBe(true);
    expect(world.packs[pack].receipts["greek-hear-polynices"]).toBe(world.turn);
    expect(homeOf(antigone, world)).toBe(hollow);
    expect(visibleExits(world, field, "vale")).toContain(hollow);
    expect(exits(world, field, antigone)).toContain(hollow);
    expect(world.actors[antigone].place).toBe(hollow);
    const receipt = world.actors.vale.levelQuest.receipts[0];
    expect(receipt).toMatchObject({
      kind: "box", source: hollow, turn: world.turn, revision: world.revision,
      eventId: `vale:${world.revision}`,
    });
    expect(() => reload({ ...world, revision: world.revision - 1 }))
      .toThrow(expect.objectContaining({ check: "actor:vale:level-quest" }));
    world.revision += 48 - world.turn;
    world.turn = 48;
    const dawn = reload(world);
    expect(dawn.actors.vale.levelQuest.receipts).toEqual([receipt]);
    expect(isLockedBox(dawn, hollow)).toBe(false);
    for (const traveler of ["vale", antigone])
      expect(exits(dawn, field, traveler)).toContain(hollow);
  },
);

it("keeps NPC Talk outside the player's unlock choice", () => {
  const world = start();
  const action = legalActions(world, antigone).find(
    (a) => a.kind === "talk" && a.target === shade,
  );
  expect(action).toBeTruthy();
  expect(packTalkChoice(world, action)).toBe(null);
  expect(world.packs[pack].flags[heard]).toBeUndefined();
  expect(exits(world, field, antigone)).not.toContain(hollow);
});
