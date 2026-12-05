import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createWorld,
  decodeSave,
  encodeSave,
  legalActions,
  play,
} from "../v2/card-game/world.mjs";
import { worldLife } from "../v2/card-game/resident-home.mjs";
import { portrait, sceneStaging } from "../v2/card-game/scene.mjs";
import { sleepingPortrait } from "../v2/card-game/sleep-portraits.mjs";

let previousLife;
beforeEach(() => {
  previousLife = worldLife.on;
  worldLife.on = true;
});
afterEach(() => {
  worldLife.on = previousLife;
});

function wait(world) {
  const action = legalActions(world).find((a) => a.kind === "wait" && !a.sleep);
  expect(action).toBeDefined();
  const result = play(world, action, world.revision);
  expect(result.ok, result.error).toBe(true);
  return result.state;
}

function atNight(id) {
  let world = createWorld({ seed: 17, packScopes: { "greek-drama": "full" } });
  world.turn = world.revision = 84;
  world.actors.vale.place = world.actors[id].place;
  world.packs["greek-drama"].met[id] = 0;
  const awakeArt = portrait(id, null, world);
  for (let i = 0; i < 3; i++) world = wait(world);
  return { world, awakeArt };
}

describe("sleep display follows committed state", () => {
  it.each([
    ["greek-academy-plato", "assets/sleep/residents/greek-academy-plato-sleeping.webp"],
    ["greek-attic-guard", "assets/sleep/residents/greek-attic-guard-sleeping.webp"],
    ["greek-ismene", "assets/sleep/residents/greek-ismene-sleeping.webp"],
  ])("stages naturally sleeping %s until its committed wake", (id, sleepArt) => {
    let { world, awakeArt } = atNight(id);
    const until = world.actors[id].sleeping?.until;
    expect(until).toBeGreaterThan(world.turn);
    expect(sleepingPortrait(world, id)).toBe(sleepArt);
    if (id === "greek-attic-guard")
      expect(world.actors[id].guarding).toBe("greek-piraeus");

    world = decodeSave(encodeSave(world));
    expect(sceneStaging(world, { cast: [id], activeSpeaker: id }).actors[0])
      .toMatchObject({
        id,
        pose: "sleep",
        movement: null,
        cutout: sleepArt ? `./${sleepArt}` : awakeArt,
      });
    while (world.turn < until) world = wait(world);
    expect(world.actors[id].sleeping).toBeUndefined();
    expect(sleepingPortrait(world, id)).toBeNull();
    const awake = sceneStaging(world, { cast: [id] }).actors[0];
    expect(awake.pose).not.toBe("sleep");
    expect(awake.cutout).toBe(awakeArt);
  });

  it("keeps earlier movement and combat actions from animating a sleeper", () => {
    const id = "greek-academy-plato";
    const { world, awakeArt } = atNight(id);
    const logLength = world.log.length;
    for (const verb of ["move", "attack", "guard", "threaten"]) {
      world.log.length = logLength;
      world.log.push({
        seq: ++world.eventSeq,
        turn: world.turn,
        kind: "action",
        actorId: id,
        locationId: world.actors[id].place,
        ...(verb === "move" ? { fromLocationId: "greek-courtyard" } : {}),
        verb,
        text: "An earlier action.",
      });
      expect(sceneStaging(world, { cast: [id] }).actors[0], verb).toMatchObject({
        pose: "sleep",
        movement: null,
        cutout: `./${sleepingPortrait(world, id)}`,
      });
    }
  });
});
