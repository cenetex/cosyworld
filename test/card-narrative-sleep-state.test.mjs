import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { worldLife } from "../v2/card-game/resident-home.mjs";
import { heldItem } from "../v2/card-game/held-item.mjs";
import { narrativeContext, turnOutcome } from "../v2/card-game/narrative.mjs";

let previousLife;
beforeEach(() => {
  previousLife = worldLife.on;
  worldLife.on = true;
});
afterEach(() => { worldLife.on = previousLife; });

function fixture(id) {
  const world = createWorld({ seed: 17, packScopes: { "greek-drama": "full" } });
  world.turn = world.revision = 84;
  world.actors.vale.place = world.actors[id].place;
  world.packs["greek-drama"].met[id] = 0;
  world.items.bell.holder = id;
  world.actors[id].heldItem = "bell";
  return world;
}
function wait(world) {
  const action = legalActions(world).find((a) => a.kind === "wait" && !a.sleep);
  expect(action).toBeDefined();
  const result = play(world, action, world.revision);
  expect(result.ok, result.error).toBe(true);
  return result.state;
}
function beside(world, id) {
  world.actors.vale.place = world.actors[id].place;
  return decodeSave(encodeSave(world));
}
function sleeping(id) {
  let world = fixture(id);
  for (let i = 0; i < 3; i++) world = wait(world);
  expect(world.actors[id].sleeping?.until).toBeGreaterThan(world.turn);
  return beside(world, id);
}
const facts = (context, id) => context.entities.find((entity) => entity.id === id)?.facts ?? [];
const visible = (context, id) => facts(context, id).find((line) => line.startsWith("At the dialogue scene:"));
const exchange = (context, id) => facts(context, id).filter((line) => line.startsWith("If Vale asked me for Bell"));

describe("narrator sleep visibility", () => {
  it.each(["greek-academy-plato", "greek-ismene"])("hides %s's shown hand and exchange facts through natural sleep and reload", (id) => {
    const awake = fixture(id);
    const awakeContext = narrativeContext(awake);
    expect(turnOutcome(awake).avatars.find((actor) => actor.id === id).heldItem).toBe("bell");
    expect(visible(awakeContext, "vale")).toContain("Bell");
    expect(exchange(awakeContext, id)).not.toEqual([]);

    let world = sleeping(id);
    const saved = encodeSave(world);
    const context = narrativeContext(world);
    expect(heldItem(world, id)).toBe("bell");
    expect(turnOutcome(world).avatars.find((actor) => actor.id === id)).toMatchObject({ holding: ["bell"], heldItem: null });
    expect(visible(context, "vale")).not.toContain("Bell");
    expect(exchange(context, id)).toEqual([]);
    expect(facts(context, id)).toContain("Holding: Bell.");
    expect(visible(context, id)).toContain("Bell");
    expect(encodeSave(world)).toBe(saved);

    const until = world.actors[id].sleeping.until;
    while (world.turn < until) world = wait(world);
    world = beside(world, id);
    expect(world.actors[id].sleeping).toBeUndefined();
    expect(turnOutcome(world).avatars.find((actor) => actor.id === id).heldItem).toBe("bell");
    expect(visible(narrativeContext(world), "vale")).toContain("Bell");
  });

  it("keeps a floor item visible while its nearby resident sleeps", () => {
    const id = "greek-academy-plato";
    const world = sleeping(id);
    world.items.bell.holder = world.actors[id].place;
    expect(visible(narrativeContext(world), "vale")).toContain("Bell");
  });

  it("keeps an awake resident's unselected inventory private", () => {
    const world = fixture("greek-academy-plato");
    world.items.lamp.holder = "greek-academy-plato";
    const context = narrativeContext(world);
    expect(visible(context, "vale")).toContain("Bell");
    expect(visible(context, "vale")).not.toContain("Lamp");
    expect(visible(context, "greek-academy-plato")).toContain("Lamp");
  });

  it("suppresses exchange advice while the listener sleeps", () => {
    const world = fixture("greek-academy-plato");
    world.actors.vale.sleeping = { since: world.turn, place: world.actors.vale.place, until: world.turn + 12 };
    const restored = decodeSave(encodeSave(world));
    expect(exchange(narrativeContext(restored), "greek-academy-plato")).toEqual([]);
  });
});
