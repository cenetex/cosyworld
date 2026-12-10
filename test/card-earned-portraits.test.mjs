import { expect, it } from "vitest";
import { earnedPortraits } from "../v2/card-game/shared-world.mjs";
import { rankOf } from "../v2/card-game/level-tiers.mjs";

it("requests a server portrait on a resident's earned tier crossing", () => {
  const id = "greek-baker";
  const world = (level) => ({ actors: { [id]: { level: rankOf(level) } }, packs: {} });
  expect(earnedPortraits(world(10), world(11))).toEqual({ [id]: "rare" });
  expect(earnedPortraits(world(11), world(12))).toEqual({});
  const dead = world(15);
  dead.actors[id].fate = { state: "shade" };
  expect(earnedPortraits(world(11), dead)).toEqual({});
});
