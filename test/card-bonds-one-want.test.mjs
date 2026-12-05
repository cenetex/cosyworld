// Rules 133: package 1 (one want) with package 3 (trust tiers). A resident's
// `want.minTrust` keeps Talk from telling the want below that trust, so the
// listener has not "heard" it and cannot accept it.
import { describe, expect, it, vi } from "vitest";

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const real = await importOriginal();
  const { companyPacks } = await import("./helpers/company-world.mjs");
  const packs = structuredClone(companyPacks);
  packs.find((p) => p.id === "co-home").avatars["co-ann"].want = {
    kind: "place",
    target: "co-b",
    minTrust: 2,
  };
  return {
    default: {
      ...real.default,
      packs: [...real.default.packs, ...packs],
    },
  };
});

const { createWorld, decodeSave, encodeSave, legalActions, play } =
  await import("../v2/card-game/world.mjs");
const { DAY_TURNS } = await import("../v2/card-game/resident-home.mjs");
const { toldWant } = await import("../v2/card-game/talk-quest.mjs");
const { knowsFact } = await import("../v2/card-game/knowledge.mjs");

const PACK = "co-home",
  R = "co-ann",
  ROOM = "co-a",
  SANCTUARY = "co-b";

const talkTo = (s) => {
  const a = legalActions(s).find((x) => x.kind === "talk" && x.target === R);
  expect(a).toBeTruthy();
  return play(s, a).state;
};

const setup = (trust) => {
  const s = createWorld({ seed: 7 });
  s.turn = s.revision = DAY_TURNS;
  s.packs[PACK].met[R] = 0;
  const loaded = decodeSave(encodeSave(s));
  loaded.sharedVersion = 1;
  loaded.controlledActors = loaded.presentActors = ["vale"];
  loaded.actors[R].place = loaded.actors.vale.place = ROOM;
  loaded.actors[R].want = {
    kind: "place",
    target: SANCTUARY,
    since: loaded.turn,
    refusals: 0,
  };
  loaded.actors[R].trust.vale = trust;
  return loaded;
};

describe("minTrust and the one want", () => {
  it("does not tell, or record as heard, a want below the trust", () => {
    const cold = talkTo(setup(1));
    expect(toldWant(cold, "vale", R)).toBe(false);
    expect(knowsFact(cold, "vale", `quest:${R}:${SANCTUARY}`)).toBe(false);
  });
  it("tells and records it at the trust", () => {
    const warm = talkTo(setup(2));
    // The resident may renew its want in the same turn, so check what was told.
    expect(knowsFact(warm, "vale", `quest:${R}:${SANCTUARY}`)).toBe(true);
  });
});
