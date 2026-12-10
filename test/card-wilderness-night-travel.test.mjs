import { expect, it } from "vitest";
import { cardActions } from "../v2/card-game/cards.mjs";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { wildernessSpread } from "../v2/card-game/rules.mjs";

const entrance = "forest-trail";
const earthDoor = "wilderness-mossy-crossroads";

function atDoor(seed) {
  const world = createWorld({ seed });
  world.actors.vale.place = entrance;
  const orb = "wilderness-earth-orb";
  world.usedUp = world.usedUp.filter((id) => id !== orb);
  world.items[orb].holder = entrance;
  return world;
}

function night(world) {
  world.turn = world.revision = 30;
  return world;
}

const action = (world, phase, target) => legalActions(world, "vale").find((a) =>
  a.kind === "expedition" && a.phase === phase && (!target || a.target === target));

function step(world, choice) {
  expect(choice).toBeTruthy();
  const result = play(world, choice, world.revision);
  expect(result.ok, result.error).toBe(true);
  return result.state;
}

it("checks the first clearing dealt behind the Earth Door before entering at night", () => {
  const lit = night(atDoor(4));
  expect(wildernessSpread(lit, "vale").room).toBe("wilderness-whispering-glade");
  const entered = step(lit, action(lit, "enter", earthDoor));
  expect(entered.actors.vale.place).toBe("wilderness-whispering-glade");
  const dark = night(atDoor(1));
  expect(wildernessSpread(dark, "vale").room).toBe("wilderness-ferns-hollow");
  expect(action(dark, "enter", earthDoor)).toBeUndefined();
});

it("can retrace the first dark stop to the entrance past its guard and retain the journey", () => {
  const world = night(step(atDoor(1), action(atDoor(1), "enter")));
  const journal = structuredClone(world.wilderness.active.vale);
  expect(journal.stops[0].monsterCleared).toBe(false);
  expect(cardActions(world, [entrance]).actions.some((a) => a.phase === "backtrack")).toBe(true);
  expect(action(world, "descend")).toBeUndefined();
  const outside = step(world, action(world, "backtrack", entrance));
  const saved = decodeSave(encodeSave(outside));
  expect(saved.actors.vale.place).toBe(entrance);
  expect(saved.wilderness.active.vale).toEqual(journal);
  expect(action(saved, "enter")).toBeUndefined();
});
