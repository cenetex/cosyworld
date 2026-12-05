import { describe, expect, it, vi } from "vitest";

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const real = await importOriginal();
  const { companyPacks } = await import("./helpers/company-world.mjs");
  const [home, away] = structuredClone(companyPacks);
  home.avatars["co-seer"] = { ...structuredClone(home.avatars["co-cy"]), name: "Seer", place: "co-b", home: "co-b", prophesies: [10, 20, 40] };
  return { default: { ...real.default, packs: [...real.default.packs, home, away] } };
});
vi.mock("../v2/card-game/shared-cast.json", async (importOriginal) => {
  const cast = structuredClone((await importOriginal()).default);
  for (const fate of cast.fates) fate.home = "co-a";
  return { default: cast };
});

const { createWorld, decodeSave, encodeSave, legalActions, play, settleStationExits } = await import("../v2/card-game/world.mjs");
const { GROUPS } = await import("../v2/card-game/pack-registry.mjs");
const { fateKeeper, layFate } = await import("../v2/card-game/world/fate-cards.mjs");

const seer = "co-seer", target = "co-cy", next = "co-ann", fate = "fate-blind";
const world = () => {
  const s = createWorld({ seed: 7 });
  s.sharedVersion = 1;
  s.disabledPacks = Object.keys(GROUPS).filter((g) => g !== "shore").sort();
  settleStationExits(s);
  return decodeSave(encodeSave(s));
};
const wait = (s) => {
  const done = play(s, legalActions(s).find((a) => a.kind === "wait" && !a.sleep && !a.guards), s.revision);
  expect(done.ok, done.error).toBe(true);
  return done.state;
};

describe("a Fate's errand", () => {
  it("takes a curse from the seer, walks to its target on an errand, delivers it and goes back for the next", () => {
    let s = world();
    expect(fateKeeper(s)).toBe(seer);
    expect(layFate(s, target, seer, "blind")).toBe(true);
    expect(layFate(s, next, seer, "blind")).toBe(true);
    const seen = [];
    for (let turn = 0; turn < 10 * 48 && !seen.includes("back"); turn++) {
      s = wait(s);
      const a = s.actors[fate];
      if (!seen.includes("carry") && a.fateStack.length) {
        seen.push("carry");
        expect(a.want).toEqual({ kind: "person", target, since: s.turn, refusals: 0 });
      }
      if (!seen.includes("delivered") && s.actors[target].fateCards?.blind !== undefined) {
        seen.push("delivered");
        expect(s.actors[target].place).toBe(a.place);
      }
      if (seen.includes("delivered") && a.fateStack[0]?.for === next && a.want?.target === next) seen.push("back");
    }
    expect(seen).toEqual(["carry", "delivered", "back"]);
  });
});
