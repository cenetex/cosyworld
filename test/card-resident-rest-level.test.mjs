import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const real = await importOriginal();
  const { companyPacks } = await import("./helpers/company-world.mjs");
  return {
    default: {
      ...real.default,
      packs: [...real.default.packs, ...companyPacks],
    },
  };
});

const { createWorld, legalActions, play } = await import("../v2/card-game/world.mjs");
const { DAY_TURNS } = await import("../v2/card-game/resident-home.mjs");
const { packPeople } = await import("../v2/card-game/pack-registry.mjs");
const { levelOf, levelReturnHome, newWant, rankXp } = await import("../v2/card-game/want.mjs");
const { rankOf } = await import("../v2/card-game/level-tiers.mjs");

const PACK = "co-home", R = "co-ann", home = "co-a", far = "co-c";
const saved = packPeople[R].wants;
afterEach(() => {
  if (saved === undefined) delete packPeople[R].wants;
  else packPeople[R].wants = saved;
});

const world = (xp = 0, level = 1) => {
  packPeople[R].wants = [
    { want: { kind: "place", target: far } },
    { want: { kind: "place", target: "co-b" } },
  ];
  const s = createWorld({ seed: 7 });
  s.turn = s.revision = DAY_TURNS;
  s.actors.vale.place = "pond";
  s.packs[PACK].met[R] = 0;
  Object.assign(s.actors[R], { place: home, xp, level, want: newWant("place", far, s.turn) });
  return s;
};
const wait = (s) => {
  const result = play(s, legalActions(s).find((a) => a.kind === "wait" && !a.sleep));
  expect(result.ok, result.error).toBe(true);
  return result.state;
};
const until = (s, done, turns = 400) => {
  for (let i = 0; i < turns && !done(s); i++) s = wait(s);
  expect(done(s)).toBe(true);
  return s;
};

describe("a resident with no flag of its own", () => {
  it("meets a want away, walks home to take the level, then goes out again", () => {
    let s = until(world(), (w) => w.actors[R].xp > 0);
    expect(s.actors[R].place).not.toBe(home);
    expect(levelOf(s, R)).toBe(1);
    expect(levelReturnHome(s, R)).toBe(home);
    s = until(s, (w) => w.actors[R].place === home);
    expect(levelOf(s, R)).toBeGreaterThan(1);
    expect(s.actors[R].arcana?.proved).toHaveLength(1);
    expect(levelReturnHome(s, R)).toBeNull();
    s = until(s, (w) => w.actors[R].place !== home);
    expect(s.actors[R].want).not.toBeNull();
  });

  it("goes on after a want that brings no level, without a walk home", () => {
    const rank = rankOf(6);
    const start = world(rankXp(rank), rank);
    const s = until(start, (w) => w.actors[R].metTurn !== undefined);
    expect(s.actors[R].place).not.toBe(home);
    expect(levelOf(s, R)).toBe(6);
    expect(levelReturnHome(s, R)).toBeNull();
    expect(s.actors[R].want).not.toBeNull();
  });
});
