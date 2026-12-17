import { expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { bearers, houses, starReading, houseOf } from "../v2/card-game/world/astrology.mjs";
import { applyDeathCurse, doomDue, foresight, settleProphecy, tickDoom } from "../v2/card-game/world/prophecy.mjs";

const prophet = "greek-tiresias";
const read = (s) => starReading(s, "vale");

it("moves a living star with each fulfillment and remembers it across saves", () => {
  const s = createWorld({ seed: 4 });
  const start = read(s);
  expect(start).toMatchObject({ state: "living", house: 3 });
  for (let i = 1; i <= 12; i++) {
    tickDoom(s, "vale");
    expect(read(s)).toEqual({ ...start, progress: (i % 12) / 12 });
    expect(doomDue(s, "vale")).toBe(false);
    if (i === 1) expect(read(decodeSave(encodeSave(s)))).toEqual(read(s));
  }
});

it("waits safely through successive nights and settles on the third fulfilled want", () => {
  const s = createWorld({ seed: 17, packScopes: { "greek-drama": "full" } });
  applyDeathCurse(s, "vale", prophet);
  const start = read(s);
  expect(start).toMatchObject({ state: "doomed", progress: 0 });
  s.revision = s.turn = 311;
  const loaded = decodeSave(encodeSave(s));
  const wait = legalActions(loaded).find((a) => a.kind === "wait" && !a.sleep);
  const result = play(loaded, wait);
  expect(result.ok, result.error).toBe(true);
  const next = result.state;
  expect(read(next)).toEqual(start);
  expect(next.actors.vale.doom.remaining).toBe(3);
  for (let i = 1; i <= 3; i++) {
    tickDoom(next, "vale");
    expect(read(next).progress).toBeCloseTo(i / 3);
    expect(doomDue(next, "vale")).toBe(i === 3);
    if (i === 2) expect(foresight(next, prophet, id => id, "vale"))
      .toContain(`I hear the ${houses[start.house]}. I know vale will die after one more want.`);
  }
  settleProphecy(next, { level: () => 0, rank: () => 0, home: () => "pond" });
  tickDoom(next, "vale");
  expect(next.actors.vale.starSteps).toBe(3);
  expect(read(next)).toEqual({ state: "shade", progress: 1, house: start.house });
});

it("shuffles eight unique signs once per world regardless of who joins first", () => {
  const seen = new Set();
  for (let seed = 1; seed <= 80; seed++) {
    const world = { run: { seed } };
    const order = bearers(world);
    expect(new Set(order).size).toBe(houses.length);
    expect(bearers({ run: { seed }, turn: 500, actors: { ash: {} } })).toEqual(order);
    expect(order.map(id => houses[houseOf(world, id)])).toEqual(houses);
    seen.add(houseOf(world, "vale"));
  }
  expect(seen.size).toBe(8);
});
