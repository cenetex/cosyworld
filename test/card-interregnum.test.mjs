import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const real = await importOriginal();
  const { companyPacks } = await import("./helpers/company-world.mjs");
  const [home, away] = structuredClone(companyPacks);
  home.avatars["co-warden"] = { ...structuredClone(home.avatars["co-bo"]), name: "Warden", anchored: true };
  home.avatars["co-giver"] = { ...structuredClone(home.avatars["co-ann"]), name: "Giver", place: "co-dock", home: "co-dock" };
  home.items["co-token"] = { ...structuredClone(home.items["co-key"]), name: "Token", holder: "co-giver", office: "co-a" };
  return { default: { ...real.default, packs: [...real.default.packs, home, away] } };
});
vi.mock("../v2/card-game/world-life.json", async (importOriginal) => {
  const life = structuredClone((await importOriginal()).default);
  life.guardable.push({ from: "co-b", to: "co-c" });
  life.residents["co-warden"] = { guards: "co-c" };
  return { default: life };
});

const { createWorld, decodeSave, encodeSave, legalActions, play, settleStationExits } = await import("../v2/card-game/world.mjs");
const { GROUPS } = await import("../v2/card-game/pack-registry.mjs");
const { gateGuard } = await import("../v2/card-game/gate-presence.mjs");
const { homeOf } = await import("../v2/card-game/resident-home.mjs");
const { rivalData } = await import("../v2/card-game/world/office.mjs");

const guard = "co-warden";
const world = () => {
  const s = createWorld({ seed: 7 });
  s.disabledPacks = Object.keys(GROUPS).filter((g) => g !== "shore").sort();
  settleStationExits(s);
  return decodeSave(encodeSave(s));
};
const wait = (s) => {
  const done = play(s, legalActions(s).find((a) => a.kind === "wait" && !a.sleep && !a.guards), s.revision);
  expect(done.ok, done.error).toBe(true);
  return done.state;
};
const until = (s, done, days = 4) => {
  for (let turn = 0; turn < days * 48 && !done(s); turn++) s = wait(s);
  return s;
};

beforeEach(() => {
  rivalData.override = [{
    id: "co-house", office: "co-token", place: "co-a", guard: "co-warden",
    members: ["co-giver", "co-warden"], rivals: [["co-ann"], ["co-cy"]],
  }];
});
afterEach(() => {
  rivalData.override = null;
});

describe("an office with no king", () => {
  it("sends its guard to the office's place, which opens his gate, and a crowned king brings him back", () => {
    let s = world();
    expect(homeOf(guard, s)).toBe("co-a");
    s = until(s, (w) => w.actors[guard].place === "co-a");
    expect(s.actors[guard].place).toBe("co-a");
    expect(gateGuard(s, "co-b", "co-c")).toBeNull();
    s.items["co-token"].holder = "co-ann";
    expect(homeOf(guard, s)).toBe("co-b");
    s = until(s, (w) => w.actors[guard].place === "co-b");
    expect(s.actors[guard].place).toBe("co-b");
    expect(gateGuard(s, "co-b", "co-c")).toBe(guard);
  });

  it("keeps the guard at his post while a rival holds the office", () => {
    const s = world();
    s.items["co-token"].holder = "co-cy";
    expect(homeOf(guard, s)).toBe("co-b");
    expect(gateGuard(s, "co-b", "co-c")).toBe(guard);
  });
});
