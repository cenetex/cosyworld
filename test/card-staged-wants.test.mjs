import { afterEach, describe, expect, it, vi } from "vitest";
import "./helpers/still-cast.mjs";

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const real = await importOriginal();
  const thing = (name, holder) => ({
    name,
    text: `${name}.`,
    holder,
    persona: `${name}.`,
    art: "assets/sw-pack/i.png",
  });
  const spot = (name, exits) => ({
    name,
    text: `${name}.`,
    persona: `${name}.`,
    exits,
    backdrop: "assets/sw-pack/p.png",
  });
  const person = (name, home, extra = {}) => ({
    name,
    text: `${name}.`,
    place: home,
    home,
    seed: `${name}.`,
    portrait: "assets/sw-pack/a.png",
    tastes: { likes: "quiet", sore: "noise", reason: "Quiet." },
    ...extra,
  });
  const stagedPack = {
    schemaVersion: 1,
    id: "sw-pack",
    packId: "cosyworld.sw-pack",
    revision: 1,
    name: "Staged Want Pack",
    description: "Invented pack for staged want rules.",
    entry: "sw-gate",
    places: {
      "sw-gate": spot("Sw Gate", ["sw-hall", "sw-yard"]),
      "sw-hall": spot("Sw Hall", ["sw-gate"]),
      "sw-yard": spot("Sw Yard", ["sw-gate"]),
    },
    avatars: {
      "sw-hero": person("Hero", "sw-gate", {
        wants: [
          {
            want: { kind: "place", target: "sw-hall" },
            when: [{ kind: "flag", key: "sw-flag-a", value: true }],
          },
          { want: { kind: "item", target: "sw-shovel" } },
        ],
      }),
      "sw-guard": person("Guard", "sw-gate", {
        want: { kind: "place", target: "sw-hall" },
      }),
      "sw-baker": person("Baker", "sw-yard"),
    },
    items: {
      "sw-figs": thing("Test Figs", "sw-yard"),
      "sw-shovel": thing("Test Shovel", "sw-hall"),
      "sw-skin": thing("Test Skin", "sw-yard"),
    },
    crossings: [
      { id: "station-sw-gate", from: "station", to: "sw-gate", travelers: "any", travel: "through the gate", requires: [] },
      { id: "sw-gate-station", from: "sw-gate", to: "station", travelers: "any", travel: "back to station", requires: [] },
    ],
    choices: [
      {
        id: "sw-set-flags",
        on: "talk",
        subject: "sw-baker",
        at: "sw-yard",
        label: "Note",
        text: "Noted.",
        effects: [
          { kind: "set_flag", key: "sw-flag-a", value: true },
          { kind: "set_flag", key: "sw-flag-b", value: true },
          { kind: "set_flag", key: "sw-flag-c", value: true },
        ],
      },
    ],
    bridge: { id: "shore-sw-pack", description: "Invented." },
  };
  return {
    default: {
      ...real.default,
      packs: [...real.default.packs, stagedPack],
    },
  };
});

const { createWorld, decodeSave, encodeSave, legalActions, play, wantAPI } =
  await import("../v2/card-game/world.mjs");
const { installWants, refuseWant, settleWants, stagedNext, stagedOrder } =
  await import("../v2/card-game/want.mjs");
const { authoredWant, revealed, stagedWants } = await import(
  "../v2/card-game/want-talk.mjs"
);
const { packDefinition, packPeople, validatePackDefinition } = await import(
  "../v2/card-game/pack-registry.mjs"
);
const { packProblems, packWarnings } = await import(
  "../v2/card-game/pack-schema.mjs"
);

const PACK = "sw-pack",
  R = "sw-hero",
  GUARD = "sw-guard",
  BAKER = "sw-baker",
  gate = "sw-gate",
  hall = "sw-hall",
  yard = "sw-yard",
  FIGS = "sw-figs",
  SHOVEL = "sw-shovel",
  SKIN = "sw-skin";
const saved = { want: packPeople[R].want, wants: packPeople[R].wants };
const restore = () => {
  if (saved.want === undefined) delete packPeople[R].want;
  else packPeople[R].want = saved.want;
  if (saved.wants === undefined) delete packPeople[R].wants;
  else packPeople[R].wants = saved.wants;
};
afterEach(restore);
const item = (target, extra = {}, when) => ({
  want: { kind: "item", target, ...extra },
  ...(when ? { when } : {}),
});
const place = (target, when) => ({
  want: { kind: "place", target },
  ...(when ? { when } : {}),
});
const flag = (key) => [{ kind: "flag", key, value: true }];
const WRITTEN = ["sw-flag-a", "sw-flag-b", "sw-flag-c"];
const stage = (...wants) => {
  delete packPeople[R].want;
  packPeople[R].wants = wants;
};
const world = (seed = 7, turn = 0) => {
  const s = createWorld({ seed });
  s.turn = turn;
  return s;
};
const setFlag = (s, key) => (s.packs[PACK].flags[key] = true);
const termsOf = (w) => w && [w.kind, w.target];

describe("schema", () => {
  const attempt = (patch) => {
    const p = structuredClone(packDefinition(PACK));
    patch(p.avatars[R]);
    return validatePackDefinition(p);
  };
  it("accepts one to three staged wants and the single want as before", () => {
    expect(() => validatePackDefinition(packDefinition(PACK))).not.toThrow();
    for (const n of [1, 2, 3])
      expect(() =>
        attempt((a) => {
          delete a.want;
          a.wants = Array.from({ length: n }, (_, i) =>
            place(i ? yard : hall, flag(WRITTEN[i])),
          );
        }),
      ).not.toThrow();
  });
  it("rejects four, none, both forms, and unknown fields", () => {
    const wants = (n) =>
      Array.from({ length: n }, () => place(hall));
    expect(() =>
      attempt((a) => {
        delete a.want;
        a.wants = wants(4);
      }),
    ).toThrow(/wants needs one to three/u);
    expect(() =>
      attempt((a) => {
        delete a.want;
        a.wants = [];
      }),
    ).toThrow();
    expect(() =>
      attempt((a) => {
        a.want = place(hall).want;
        a.wants = wants(1);
      }),
    ).toThrow(
      /want or wants, not both/u,
    );
    expect(() =>
      attempt((a) => {
        delete a.want;
        a.wants = [{ ...place(hall), order: 1 }];
      }),
    ).toThrow();
  });
  it("checks each want like a single want, minTrust included", () => {
    const one = (entry) =>
      attempt((a) => {
        delete a.want;
        a.wants = [entry];
      });
    expect(() => one(item(FIGS, { minTrust: 3 }))).not.toThrow();
    expect(() => one(item(FIGS, { minTrust: 4 }))).toThrow();
    expect(() => one(item("sw-nowhere"))).toThrow();
  });
  it("reads when from saved world facts, never a traveler", () => {
    const when = (conditions) =>
      attempt((a) => {
        delete a.want;
        a.wants = [place(hall, conditions)];
      });
    expect(() => when(flag(WRITTEN[0]))).not.toThrow();
    expect(() =>
      when([{ kind: "holding", item: FIGS, actor: BAKER }]),
    ).not.toThrow();
    for (const kind of [
      { kind: "trusted", actor: R, min: 1 },
      { kind: "talked", person: GUARD },
      { kind: "holding", item: FIGS, role: "actor" },
      { kind: "not", condition: { kind: "trusted", actor: R, min: 1 } },
    ])
      expect(() => when([kind])).toThrow(/has no traveler/u);
    expect(() => when([])).toThrow();
  });
  it("warns, without failing, when a give choice takes a staged gift", () => {
    const p = structuredClone(packDefinition(PACK));
    delete p.avatars[R].want;
    p.avatars[R].wants = [item(FIGS)];
    p.choices.push({
      id: "test-give-figs",
      on: "give",
      subject: R,
      at: gate,
      label: "Give",
      text: "Thanks.",
      requires: [{ kind: "holding", item: FIGS, role: "actor" }],
      effects: [{ kind: "set_flag", key: "t", value: true }],
    });
    expect(packProblems(p, {})).not.toContain(expect.stringMatching(/staged/u));
    expect(packWarnings(p)).toEqual([
      expect.stringMatching(
        /test-give-figs intercepts the Give of sw-figs/u,
      ),
    ]);
    expect(packWarnings(packDefinition(PACK))).toEqual([]);
  });
});

describe("selection", () => {
  it("installs an eligible entry, and none whose when does not hold", () => {
    stage(item(FIGS, {}, flag("a")), item(SHOVEL));
    const s = world();
    expect(termsOf(s.actors[R].want)).toEqual(["item", SHOVEL]);
    expect(Object.keys(s.actors[R].want).sort()).toEqual([
      "kind",
      "refusals",
      "since",
      "target",
    ]);
    setFlag(s, "a");
    delete s.actors[R].want;
    expect(stagedNext(s, R)).not.toBeNull();
    installWants(s);
    expect(s.actors[R].want).toBeTruthy();
  });
  it("is unordered: the pick varies with the seed and the day, and is stable within them", () => {
    stage(item(FIGS), item(SHOVEL));
    const pick = (seed, turn) => {
      const s = world(seed, turn);
      return stagedNext(s, R)?.target;
    };
    const seeds = Array.from({ length: 24 }, (_, i) => i + 1);
    const bySeed = seeds.map((seed) => pick(seed, 0));
    expect(new Set(bySeed).size).toBe(2);
    expect(seeds.map((seed) => pick(seed, 0))).toEqual(bySeed);
    expect(seeds.map((seed) => pick(seed, 47))).toEqual(bySeed);
    const days = Array.from({ length: 24 }, (_, d) => pick(3, d * 48));
    expect(new Set(days).size).toBe(2);
    expect(days).toEqual(
      Array.from({ length: 24 }, (_, d) => pick(3, d * 48 + 5)),
    );
  });
  it("lets authored order break a tie", () => {
    const a = { index: 0, rank: 9 },
      b = { index: 1, rank: 9 },
      c = { index: 2, rank: 3 };
    expect([b, a, c].sort(stagedOrder)).toEqual([c, a, b]);
  });
  it("takes the next eligible staged want when one is met, not a drawn one or contentment", () => {
    stage(item(FIGS), item(SHOVEL), item(SKIN));
    const s = world();
    const first = s.actors[R].want;
    s.items[first.target].holder = R;
    settleWants(s, [R], wantAPI(s));
    const next = s.actors[R].want;
    expect(next).toBeTruthy();
    expect(termsOf(next)).not.toEqual(termsOf(first));
    expect(stagedWants(s, R).some((e) => e.want.target === next.target)).toBe(
      true,
    );
    expect(s.actors[R].content).toBeUndefined();
    expect(s.actors[R].xp).toBeGreaterThan(0);
    expect(stagedNext(s, R, next)?.target).not.toBe(next.target);
    expect(stagedNext(s, R)?.target).not.toBe(first.target);
  });
  it("falls back to content and a drawn want once no staged entry is eligible", () => {
    stage(item(SHOVEL));
    const s = world();
    expect(s.actors[R].want.target).toBe(SHOVEL);
    s.items[SHOVEL].holder = R;
    settleWants(s, [R], wantAPI(s));
    expect(s.actors[R].want).toBeNull();
    expect(s.actors[R].content).toBe(true);
  });
  it("keeps a refused staged want", () => {
    stage(item(FIGS), item(SHOVEL));
    const s = world();
    const held = s.actors[R].want.target;
    refuseWant(s, R, held, wantAPI(s));
    refuseWant(s, R, held, wantAPI(s));
    refuseWant(s, R, held, wantAPI(s));
    expect(s.actors[R].gaveUp).toBeUndefined();
    expect(s.actors[R].want.target).toBe(held);
  });
  it("saves nothing new: only the want, and a reload agrees", () => {
    stage(item(FIGS), item(SHOVEL), item(SKIN));
    const s = world();
    const legacy = { ...world().actors[GUARD], level: packPeople[R].levelAtHome };
    const extra = Object.keys(s.actors[R]).filter(
      (key) => !Object.hasOwn(legacy, key),
    );
    expect(extra).toEqual([]);
    expect(Object.keys(s.actors[R])).not.toContain("wants");
    expect(JSON.stringify(s)).not.toMatch(/"(staged\w*|wants)":/u);
    expect(decodeSave(encodeSave(s))).toEqual(s);
  });
  it("leaves a resident with one want exactly as before", () => {
    const fresh = world();
    for (const [id, person] of Object.entries(packDefinition(PACK).avatars)) {
      if (person.wants) expect(person.want, id).toBeUndefined();
      expect(stagedWants(fresh, id).length, id).toBe(
        person.wants?.length ?? (person.want ? 1 : 0),
      );
    }
    const s = world();
    const one = GUARD;
    expect(termsOf(s.actors[one].want)).toEqual(termsOf(authoredWant(one)));
    s.actors[one].place = authoredWant(one).target;
    settleWants(s, [one], wantAPI(s));
    expect(s.actors[one].content).toBe(true);
  });
});

describe("a bond through staged gifts", () => {
  it("raises trust by a plain Give at each stage, and takes a want once its minTrust is met", () => {
    stage(
      item(SKIN),
      item(SHOVEL, { minTrust: 1 }),
      item(FIGS, { minTrust: 2 }),
    );
    let s = world();
    s.actors.vale.place = packPeople[R].home;
    s.actors[R].place = packPeople[R].home;
    s.packs[PACK].met[R] = 0;
    for (const kept of Object.values(s.items))
      if (kept.holder === R) kept.holder = packPeople[R].home;
    const trusts = [];
    for (let stageNo = 0; stageNo < 3; stageNo++) {
      const want = s.actors[R].want;
      expect(want, `stage ${stageNo}`).toBeTruthy();
      const entry = stagedWants(s, R).find(
        (e) => e.want.target === want.target,
      );
      const trust = s.actors[R].trust.vale;
      expect(revealed(s, R, want, "vale")).toBe(
        trust >= (entry.want.minTrust ?? 0),
      );
      s.items[want.target].holder = "vale";
      const give = legalActions(s).find(
        (a) => a.kind === "give" && a.item === want.target && a.target === R,
      );
      expect(give, `give ${want.target}`).toBeTruthy();
      const done = play(s, give, s.revision);
      expect(done.ok, done.error).toBe(true);
      s = done.state;
      trusts.push(s.actors[R].trust.vale);
      expect(s.actors[R].want?.target).not.toBe(want.target);
    }
    expect(trusts).toEqual([1, 2, 3]);
  });
});
