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

const { accompanyDecision, createWorld, decodeSave, encodeSave } =
  await import("../v2/card-game/world.mjs");
const { DAY_TURNS } = await import("../v2/card-game/resident-home.mjs");
const { revealed, wantFact, wantOf } = await import(
  "../v2/card-game/want-talk.mjs"
);
const {
  applyPackChoice,
  packDefinition,
  packDefinitions,
  packPeople,
  personalRouteOpen,
  validatePackDefinition,
} = await import("../v2/card-game/pack-registry.mjs");
const { passengers } = await import("../v2/card-game/pack-transport.mjs");

const PACK = "co-home",
  R = "co-ann",
  OTHER = "co-bo",
  ship = "co-ship",
  roomA = "co-a",
  sanctuary = "co-b",
  yard = "co-yard";
const pack = packDefinitions.find((p) => p.id === PACK);
const route = pack.routes.find((r) => r.from === sanctuary && r.to === yard);
const saved = {
  requires: packPeople[R].requires,
  want: packPeople[R].want,
  wants: packPeople[R].wants,
  routeRequires: route.requires,
  routeTraveler: route.travelerRequires,
  choices: pack.choices,
};
const restore = (o, k, v) => (v === undefined ? delete o[k] : (o[k] = v));
afterEach(() => {
  restore(packPeople[R], "requires", saved.requires);
  restore(packPeople[R], "want", saved.want);
  restore(packPeople[R], "wants", saved.wants);
  restore(route, "requires", saved.routeRequires);
  restore(route, "travelerRequires", saved.routeTraveler);
  pack.choices = saved.choices;
});
const lifeWorld = ({ place = roomA } = {}) => {
  const s = createWorld({ seed: 7 });
  s.turn = s.revision = DAY_TURNS;
  s.actors.vale.place = place;
  for (const id of [R, OTHER]) s.packs[PACK].met[id] = 0;
  return reload(s);
};
const reload = (s) => decodeSave(encodeSave(s));
const human = (s) => {
  s.sharedVersion = 1;
  s.controlledActors = s.presentActors = ["vale"];
  return s;
};
const meeting = (patch = {}) => ({
  id: "test-meet-ann",
  on: "talk",
  subject: R,
  at: sanctuary,
  label: "Meet",
  text: "We meet.",
  effects: [{ kind: "trust", level: 1 }],
  ...patch,
});
const wanting = (target) => ({ kind: "place", target, since: 0, refusals: 0 });

describe("trust tiers", () => {
  it("accepts an invitation that serves no want only at trust two", () => {
    const s = human(lifeWorld({ place: roomA }));
    s.actors[R].place = roomA;
    s.actors[R].want = wanting(roomA);
    s.actors[R].trust.vale = 1;
    expect(accompanyDecision(s, "vale", R, sanctuary, true).accepted).toBe(false);
    s.actors[R].trust.vale = 2;
    expect(accompanyDecision(s, "vale", R, sanctuary, true).accepted).toBe(true);
    s.actors[R].trust.vale = 0;
    expect(accompanyDecision(s, "vale", R, sanctuary, true).accepted).toBe(false);
  });
  it("still accepts, without trust, a trip that serves her want", () => {
    const s = human(lifeWorld({ place: roomA }));
    s.actors[R].place = roomA;
    s.actors[R].want = wanting(sanctuary);
    s.actors[R].trust.vale = 0;
    expect(
      accompanyDecision(s, "vale", R, sanctuary, true).accepted,
    ).toBe(true);
  });
});

describe("want.minTrust", () => {
  it("tells the desire only at that trust, and only to a listener", () => {
    const s = lifeWorld();
    s.actors[R].place = roomA;
    delete packPeople[R].wants;
    packPeople[R].want = { kind: "place", target: sanctuary };
    s.actors[R].want = { ...packPeople[R].want, since: s.turn, refusals: 0 };
    const want = wantOf(s, R);
    expect(revealed(s, R, want, "vale")).toBe(true);
    packPeople[R].want = { ...packPeople[R].want, minTrust: 1 };
    s.actors[R].trust.vale = 0;
    expect(revealed(s, R, want, "vale")).toBe(false);
    expect(wantFact(s, R, (id) => id, "vale")).toBeNull();
    expect(revealed(s, R, want)).toBe(true);
    s.actors[R].trust.vale = 1;
    expect(revealed(s, R, want, "vale")).toBe(true);
    s.actors[OTHER].want = wanting(roomA);
    const otherWant = wantOf(s, OTHER);
    expect(revealed(s, OTHER, otherWant, "vale")).toBe(true);
  });
  it("validates the field", () => {
    for (const [minTrust, ok] of [
      [1, true],
      [3, true],
      [0, false],
      [4, false],
    ]) {
      const p = structuredClone(packDefinition(PACK));
      delete p.avatars[R].wants;
      p.avatars[R].want = { kind: "place", target: sanctuary, minTrust };
      const check = () => validatePackDefinition(p);
      if (ok) expect(check).not.toThrow();
      else expect(check).toThrow();
    }
  });
});

describe("a meeting sets trust", () => {
  it("raises trust to the level, never lowers it", () => {
    pack.choices = [...pack.choices, meeting()];
    const s = human(lifeWorld({ place: sanctuary }));
    s.actors[R].place = sanctuary;
    s.actors[R].trust.vale = 0;
    const meet = (choiceId) =>
      applyPackChoice(
        s,
        { packId: pack.id, choiceId, actor: "vale" },
        { mode: "talk" },
      );
    meet("test-meet-ann");
    expect(s.actors[R].trust.vale).toBe(1);
    expect(reload(s)).toEqual(s);
    pack.choices = [...saved.choices, meeting({ id: "test-meet-two" })];
    s.actors[R].trust.vale = 3;
    s.turn += 1;
    meet("test-meet-two");
    expect(s.actors[R].trust.vale).toBe(3);
  });
  it("is valid only on a meet or talk choice with a level of one to three", () => {
    const attempt = (choice) => {
      const p = structuredClone(packDefinition(PACK));
      p.choices.push(choice);
      validatePackDefinition(p);
    };
    expect(() => attempt(meeting())).not.toThrow();
    expect(() => attempt(meeting({ on: "meet" }))).not.toThrow();
    expect(() =>
      attempt(meeting({ effects: [{ kind: "trust", level: 4 }] })),
    ).toThrow();
    expect(() =>
      attempt(meeting({ effects: [{ kind: "trust", level: 0 }] })),
    ).toThrow();
    expect(() => attempt(meeting({ on: "wait" }))).toThrow();
  });
});

describe("a home behind trust three", () => {
  it("opens per traveler, and the keeper passes his own door", () => {
    route.requires = [];
    route.travelerRequires = [{ kind: "trusted", actor: R, min: 3 }];
    const s = lifeWorld();
    s.actors[R].trust.vale = 2;
    expect(personalRouteOpen(s, sanctuary, yard, "vale")).toBe(false);
    s.actors[R].trust.vale = 3;
    expect(personalRouteOpen(s, sanctuary, yard, "vale")).toBe(true);
    expect(personalRouteOpen(s, sanctuary, yard, R)).toBe(true);
    s.actors[R].trust.vale = 0;
    expect(personalRouteOpen(s, sanctuary, yard, R)).toBe(true);
  });
  it("accepts trusted in travelerRequires only", () => {
    const trusted = [{ kind: "trusted", actor: R, min: 3 }];
    const withKey = (key) => {
      const p = structuredClone(packDefinition(PACK));
      const q = p.routes.find((x) => x.from === sanctuary && x.to === yard);
      q[key] = trusted;
      validatePackDefinition(p);
    };
    expect(() => withKey("travelerRequires")).not.toThrow();
    expect(() => withKey("requires")).toThrow();
  });
});

describe("ships hold only active riders", () => {
  it("does not count a resident whose condition has not yet held", () => {
    const s = lifeWorld({ place: roomA });
    packPeople[R].requires = [{ kind: "flag", key: "boarded", value: true }];
    s.actors[R].place = ship;
    expect(passengers(s, ship)).toHaveLength(0);
    s.packs[PACK].flags.boarded = true;
    expect(passengers(s, ship)).toEqual([s.actors[R]]);
  });
  it("does not count a human who left the table", () => {
    const s = human(lifeWorld({ place: ship }));
    expect(passengers(s, ship).map((a) => a.place)).toEqual([ship]);
    s.actors.vale.place = ship;
    s.controlledActors = s.presentActors = [];
    expect(passengers(s, ship)).toHaveLength(1);
    s.absent = ["vale"];
    expect(passengers(s, ship)).toHaveLength(0);
  });
});
