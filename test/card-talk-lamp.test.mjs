import { expect, it } from "vitest";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { DAYLIGHT_TURNS, talkCard } from "../v2/card-game/rules.mjs";

const night = () => {
  const s = createWorld({ seed: 3 });
  s.turn = DAYLIGHT_TURNS;
  s.actors.vale.place = s.actors.moth.place = "attic";
  s.actors.moth.sleeping = false;
  return s;
};

it("locks Talk in a dark room at night until a lamp is lit there", () => {
  const s = night();
  s.items.lamp.lit = false;
  expect(talkCard(s, "vale", "moth")).toEqual({ state: "locked", lock: "Carry a lamp" });
  expect(legalActions(s).some((a) => a.kind === "talk" && a.target === "moth")).toBe(false);
  s.items.lamp.holder = "vale";
  Object.assign(s.items.lamp, { lit: true, fuel: Math.max(1, s.items.lamp.fuel) });
  expect(talkCard(s, "vale", "moth").state).not.toBe("locked");
});
