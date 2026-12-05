import { describe, expect, it, vi } from "vitest";

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const real = await importOriginal();
  const { companyPacks } = await import("./helpers/company-world.mjs");
  const [home, away] = structuredClone(companyPacks);
  for (const crossing of away.crossings) crossing.travelers = "player";
  home.avatars["co-hidden"] = {
    ...structuredClone(home.avatars["co-cy"]),
    name: "Hidden",
    place: "co-c",
    home: "co-c",
    requires: [{ kind: "flag", key: "co-shown", value: true }],
  };
  home.items["co-relic"] = {
    ...structuredClone(home.items["co-key"]),
    name: "Hidden Relic",
    holder: "co-dock",
    requires: [{ kind: "flag", key: "co-shown", value: true }],
  };
  home.avatars["co-ann"].want = { kind: "person", target: "co-hidden" };
  home.avatars["co-bo"].want = { kind: "item", target: "co-relic" };
  home.choices = [
    {
      id: "co-reveal",
      on: "talk",
      subject: "co-oak",
      at: "co-a",
      label: "Reveal",
      text: "Revealed.",
      requires: [{ kind: "holding", item: "lamp", role: "actor" }],
      effects: [{ kind: "set_flag", key: "co-shown", value: true }],
    },
  ];
  return {
    default: {
      ...real.default,
      packs: [...real.default.packs, home, away],
    },
  };
});

const {
  createWorld,
  decodeSave,
  encodeSave,
  exits,
  legalActions,
  play,
  settleStationExits,
  wantAPI,
} = await import("../v2/card-game/world.mjs");
const { GROUPS, entityActive, packPeople } = await import(
  "../v2/card-game/pack-registry.mjs"
);
const { transportPlace } = await import("../v2/card-game/pack-transport.mjs");
const { DAY_TURNS, homeOf, wanders } = await import(
  "../v2/card-game/resident-home.mjs"
);

const reload = (s) => decodeSave(encodeSave(s));
const wait = (s) => {
  const action = legalActions(s).find(
    (a) => a.kind === "wait" && !a.sleep && !a.guards,
  );
  expect(action).toBeTruthy();
  const done = play(s, action, s.revision);
  expect(done.ok, done.error).toBe(true);
  return done.state;
};
const synthWorld = ({ seed = 7, turn = 0 } = {}) => {
  const s = createWorld({ seed });
  s.disabledPacks = Object.keys(GROUPS)
    .filter((g) => g !== "shore")
    .sort();
  settleStationExits(s);
  s.turn = s.revision = turn;
  return reload(s);
};
const SYNTH_PACKS = new Set(["co-home", "co-away"]);
const residents = (s) =>
  Object.keys(packPeople).filter(
    (id) =>
      SYNTH_PACKS.has(packPeople[id].packId) &&
      s.actors[id] &&
      entityActive(s, id),
  );

function walk(s, id, aboard) {
  const from = s.actors[id].place;
  const seen = new Set([from]);
  for (const place of seen)
    for (const to of exits(s, place, id))
      if (entityActive(s, to) && (aboard || !transportPlace(to))) seen.add(to);
  return [...seen].filter((p) => p !== from && !transportPlace(p)).sort();
}

describe("resident wants stay within reach", () => {
  it("plans no want past a ship it cannot board", () => {
    const s = synthWorld({ seed: 7, turn: DAY_TURNS });
    const api = wantAPI(s);
    let shipBound = 0;
    for (const id of residents(s).filter((r) => wanders(s, r))) {
      const ashore = walk(s, id, false);
      if (walk(s, id, true).length > ashore.length) shipBound++;
      expect(api.reachable(id), id).toEqual(ashore);
    }
    expect(shipBound).toBeGreaterThan(0);
  });

  it("walks toward no person or item not yet in play", () => {
    let s = synthWorld({ seed: 1 });
    expect(entityActive(s, "co-hidden")).toBe(false);
    expect(entityActive(s, "co-relic")).toBe(false);
    expect(s.actors["co-ann"].want?.target).toBe("co-hidden");
    expect(s.actors["co-bo"].want?.target).toBe("co-relic");
    const chased = new Set();
    let inactiveWants = 0;
    for (let turn = 0; turn < 2 * DAY_TURNS; turn++) {
      const before = Object.fromEntries(
        residents(s).map((id) => [id, [s.actors[id].place, s.actors[id].want]]),
      );
      s = wait(s);
      for (const [id, [place, want]] of Object.entries(before))
        if (want && want.kind !== "place" && !entityActive(s, want.target)) {
          inactiveWants++;
          if (
            s.actors[id].place !== place &&
            s.actors[id].place !== homeOf(id, s)
          )
            chased.add(`${id} -> ${want.target}`);
        }
    }
    expect(inactiveWants).toBeGreaterThan(0);
    expect([...chased]).toEqual([]);
  });
});
