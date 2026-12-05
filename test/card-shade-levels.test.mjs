import { describe, expect, it } from "vitest";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { levelOf } from "../v2/card-game/want.mjs";

const wait = (s) => {
  const result = play(s, legalActions(s, "vale").find((a) => a.kind === "wait"));
  expect(result.ok, result.error).toBe(true);
  return result.state;
};
const shadeWorld = () => {
  const s = createWorld({ seed: 5 });
  s.turn = s.revision = 30;
  const place = homeOf("moth", s);
  Object.assign(s.actors.moth, { place, fate: { state: "shade", place, turn: 0 }, want: null, content: true, metTurn: 0 });
  s.actors.vale.place = place;
  return { s, place };
};

describe("the dead do not level", () => {
  it("gives a shade no new want, experience or level over two days", () => {
    let { s } = shadeWorld();
    const xp = s.actors.moth.xp, level = levelOf(s, "moth");
    for (let turn = 0; turn < 96; turn++) s = wait(s);
    expect(s.actors.moth.fate.state).toBe("shade");
    expect(s.actors.moth.want).toBeNull();
    expect(s.actors.moth.xp).toBe(xp);
    expect(levelOf(s, "moth")).toBe(level);
  });

  it("gives a shade no experience for a want met where it lies", () => {
    let { s, place } = shadeWorld();
    s.actors.moth.want = { kind: "place", target: place, since: 0, refusals: 0 };
    const xp = s.actors.moth.xp, level = levelOf(s, "moth");
    for (let turn = 0; turn < 8; turn++) s = wait(s);
    expect(s.actors.moth.xp).toBe(xp);
    expect(levelOf(s, "moth")).toBe(level);
  });
});
