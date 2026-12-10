import assert from "node:assert/strict";
import { it } from "vitest";
import { createLandingWorld } from "../v2/card-game/pack-landing.mjs";
import {
  decodeSave,
  encodeSave,
  holdChoice,
  legalActions,
  play,
} from "../v2/card-game/world.mjs";

it("calls the ship before gifting the Lamp through the unchanged seed 23 opening", () => {
  let world = createLandingWorld(null, 23);
  const trace = [];
  const act = (key) => {
    const actions = legalActions(world, "vale");
    const action = actions.find((candidate) => candidate.key === key);
    assert(action, `Missing ${key} after ${trace.join(", ")}`);
    const result = play(world, action, world.revision);
    assert(result.ok, result.error);
    world = result.state;
    trace.push(key);
  };
  const hold = (item) => {
    const turn = world.turn;
    holdChoice(world, "vale", { item, revision: world.revision });
    assert.equal(world.turn, turn, "Choosing a hand spends no turn");
  };

  assert.equal(world.actors.vale.place, "attic");
  assert.equal(world.items.cloth.holder, "moth");
  assert.equal(world.items.lamp.holder, "vale");
  hold(null);
  for (const key of [
    "move:vale::pond",
    "talk:vale::moth",
    "move:vale::station",
    "talk:vale::keeper",
    "talk:vale::moth",
  ]) {
    act(key);
    assert.equal(world.items.lamp.holder, "vale");
  }

  assert.equal(world.actors.moth.place, "station");
  assert.equal(world.actors.moth.trust.vale, 0);
  assert.equal(world.items.cloth.holder, "vale");
  assert(
    world.log.some(
      (event) =>
        event.turn === 5 &&
        event.verb === "give" &&
        event.actorId === "moth" &&
        event.itemId === "cloth" &&
        event.targetId === "vale" &&
        event.accepted === true,
    ),
    "Pip gives the cloth in his own accepted turn while Vale retains the Lamp",
  );
  hold("lamp");
  act("move:vale::pond");
  hold("cloth");
  assert.equal(world.crossings["pond-greek-harbor"].discovered, false);
  act("drop:vale:lamp:pond");

  assert.equal(world.turn, 7);
  assert.equal(world.actors.vale.place, "pond");
  assert.equal(world.actors.vale.heldItem, "cloth");
  assert.equal(world.items.cloth.holder, "vale");
  assert.equal(world.actors.moth.place, "station");
  assert.equal(world.items.lamp.holder, "pond");
  assert.equal(world.items.lamp.lit, true);
  assert.equal(world.items.lamp.fuelRooms, 2);
  assert.equal(world.crossings["pond-greek-harbor"].discovered, true);
  assert.equal(world.transports["greek-ship"].dock, "pond");

  world = decodeSave(encodeSave(world));
  act("take:vale:lamp:");
  act("move:vale::station");
  act("give:vale:lamp:moth");
  assert.equal(world.turn, 10);
  assert.equal(world.items.lamp.holder, "moth");
  assert.equal(world.items.lamp.lit, false);
  assert.equal(world.items.lamp.fuelRooms, 2);
  assert.equal(world.actors.moth.want.target, "lamp");
  while (world.turn < 48 && world.actors.moth.place === "station") act("wait:vale::");
  assert.equal(world.actors.moth.place, "pond");
  assert.equal(world.items.lamp.lit, true);
  assert.equal(world.items.lamp.fuelRooms, 1);
  assert.equal(world.actors.moth.want, null);
  assert.equal(world.actors.moth.trust.vale, 1);
  assert.equal(world.items.cloth.holder, "vale");
  assert.equal(world.crossings["pond-greek-harbor"].discovered, true);
});
