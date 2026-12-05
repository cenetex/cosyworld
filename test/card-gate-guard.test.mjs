import { describe, expect, it, vi } from "vitest";

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const real = await importOriginal();
  const spot = (name, exits, extra = {}) => ({
    name,
    text: `${name}.`,
    persona: `${name}.`,
    exits,
    backdrop: "assets/gg-pack/place.webp",
    ...extra,
  });
  const person = (name, place, extra = {}) => ({
    name,
    text: `${name}.`,
    place,
    home: place,
    seed: `${name}.`,
    portrait: "assets/gg-pack/person.webp",
    tastes: { likes: "quiet", sore: "noise", reason: "Quiet." },
    ...extra,
  });
  const item = (name, holder) => ({
    name,
    text: `${name}.`,
    holder,
    persona: `${name}.`,
    art: "assets/gg-pack/item.webp",
  });
  const ggPack = {
    schemaVersion: 1,
    id: "gg-pack",
    packId: "cosyworld.gg-pack",
    revision: 1,
    name: "Gate Guard Test Pack",
    description: "Invented pack for gate guard rules.",
    entry: "gg-yard",
    places: {
      "gg-yard": spot("Guard Courtyard", ["gg-gate"]),
      "gg-gate": spot("City Gate", ["gg-yard"], {
        backdrop: "assets/gg-pack/gate-closed-day.webp",
        backdrops: [
          {
            backdrop: "assets/gg-pack/gate-night.webp",
            requires: [
              { kind: "daylight", phase: "night" },
              { kind: "gate_open", from: "gg-gate", to: "gg-field" },
            ],
          },
          {
            backdrop: "assets/gg-pack/gate-day.webp",
            requires: [
              { kind: "daylight", phase: "day" },
              { kind: "gate_open", from: "gg-gate", to: "gg-field" },
            ],
          },
          {
            backdrop: "assets/gg-pack/gate-closed-night.webp",
            requires: [{ kind: "daylight", phase: "night" }],
          },
        ],
      }),
      "gg-field": spot("Exposed Battlefield", ["gg-gate"]),
      "gg-byway": spot("Open Road", ["gg-field"]),
      "gg-hollow": spot("Quiet Hollow", ["gg-field"]),
    },
    avatars: {
      "gg-guard": person("The Gate Guard", "gg-gate", {
        anchored: true,
        watchItem: "gg-spear",
        homeWhen: {
          place: "gg-yard",
          requires: [
            { kind: "holding", item: "gg-wine", actor: "gg-guard" },
          ],
        },
        wants: [
          {
            id: "return-writ",
            want: {
              kind: "item",
              target: "gg-writ",
              step: { verb: "give", to: "gg-watcher" },
            },
            when: [{ kind: "holding", item: "gg-writ", actor: "gg-guard" }],
          },
        ],
      }),
      "gg-watcher": person("Watcher", "gg-yard"),
      "gg-shade": person("Hollow Shade", "gg-field", { anchored: true }),
    },
    items: {
      "gg-wine": item("Wine", "gg-yard"),
      "gg-writ": item("Test Writ", "gg-watcher"),
      "gg-spear": item("Guard Spear", "gg-guard"),
    },
    routes: [
      { from: "gg-gate", to: "gg-field" },
      { from: "gg-field", to: "gg-byway" },
      {
        from: "gg-field",
        to: "gg-hollow",
        requires: [{ kind: "flag", key: "gg-heard", value: true }],
        sealed: { quest: { kind: "person", target: "gg-shade" } },
      },
    ],
    crossings: [
      {
        id: "station-gg-yard",
        from: "station",
        to: "gg-yard",
        travelers: "any",
        travel: "through the test gate",
        requires: [],
      },
      {
        id: "gg-yard-station",
        from: "gg-yard",
        to: "station",
        travelers: "any",
        travel: "back to station",
        requires: [],
      },
    ],
    choices: [
      {
        id: "gg-hear-shade",
        on: "talk",
        subject: "gg-shade",
        at: "gg-field",
        label: "Hear the shade",
        text: "The shade points to the hollow.",
        effects: [{ kind: "set_flag", key: "gg-heard", value: true }],
      },
    ],
    bridge: { id: "shore-gg-pack", description: "Invented." },
  };
  return {
    default: {
      ...real.default,
      packs: [...real.default.packs, ggPack],
    },
  };
});

vi.mock("../v2/card-game/world-life.json", async (importOriginal) => {
  const real = await importOriginal();
  return {
    default: {
      ...real.default,
      residents: {
        ...real.default.residents,
        "gg-guard": { sleep: null, guards: "gg-field" },
        "gg-shade": { sleep: null },
      },
      guardable: [
        ...real.default.guardable,
        { from: "gg-gate", to: "gg-field" },
      ],
    },
  };
});

const { lockText } = await import("./helpers/lock-text.mjs");
const { createWorld, encodeSave, exits, legalActions, play, sealedWays } =
  await import("../v2/card-game/world.mjs");
const { cardActions, sealedReason } = await import("../v2/card-game/cards.mjs");
const { placeBackdrop } = await import("../v2/card-game/scene.mjs");
const { dispatchShared } = await import("../v2/card-game/shared-world.mjs");
const { DAY_TURNS } = await import("../v2/card-game/resident-home.mjs");
const { act, reload, settleGate, wait } = await import(
  "./helpers/world-life.mjs"
);

const PACK = "gg-pack",
  GUARD = "gg-guard",
  WATCHER = "gg-watcher",
  SHADE = "gg-shade",
  GATE = "gg-gate",
  FIELD = "gg-field",
  YARD = "gg-yard",
  ROAD = "gg-byway",
  HOLLOW = "gg-hollow",
  WRIT = "gg-writ";
const lifeWorld = ({ seed = 7, turn = DAY_TURNS, place } = {}) => {
  const s = createWorld({ seed });
  s.turn = s.revision = turn;
  if (place) s.actors.vale.place = place;
  for (const id of [GUARD, WATCHER, SHADE]) s.packs[PACK].met[id] = 0;
  return reload(s);
};
// Beat the guard at his post: threaten, then strike until he yields.
function beatGuard(s) {
  s = act(s, "threaten", { target: GUARD });
  for (let i = 0; i < 24 && s.actors[GUARD].place === GATE; i++) {
    const strike = legalActions(s).find(
      (a) => a.kind === "attack" && a.target === GUARD,
    );
    const done = play(s, strike || legalActions(s)[0], s.revision);
    expect(done.ok, done.error).toBe(true);
    s = done.state;
  }
  // Anyone else at the gate joined in; a round of waits ends it.
  for (let i = 0; i < 6 && s.standoffs.length; i++) s = wait(s);
  return s;
}

describe("the Gate Guard", () => {
  it("bars the battlefield as a locked way whose button names him", () => {
    const s = lifeWorld({ place: GATE });
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    expect(exits(s, GATE, WATCHER)).not.toContain(FIELD);
    expect(exits(s, GATE, GUARD)).toContain(FIELD);
    expect(lockText(s, FIELD)).toBe("Give Wine to the Gate Guard");
    expect(
      legalActions(s).find((a) => a.kind === "talk" && a.target === GUARD),
    ).toBeTruthy();
    const far = structuredClone(s);
    far.actors.vale.place = FIELD;
    far.actors.vale.visited.push(GATE);
    const field = reload(far);
    expect(exits(field, FIELD, "vale")).not.toContain(GATE);
    expect(lockText(field, GATE)).toBe("Give Wine to the Gate Guard");
    expect(exits(field, FIELD, GUARD)).toContain(GATE);
  });

  it("shows the gate open while he is away from his post", () => {
    let s = lifeWorld({ place: GATE });
    expect(placeBackdrop(s, GATE)).toMatch(/gate-closed/);
    s = beatGuard(s);
    expect(s.actors[GUARD].place).not.toBe(GATE);
    expect(exits(s, GATE, "vale")).toContain(FIELD);
    expect(placeBackdrop(s, GATE)).toMatch(/gate-(day|night)\.webp$/);
    for (let i = 0; i < 40 && s.actors[GUARD].guarding !== FIELD; i++)
      s = wait(s);
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    expect(placeBackdrop(s, GATE)).toMatch(/gate-closed/);
  });

  it("keeps guarding through a Talk", () => {
    let s = lifeWorld({ place: GATE });
    s = act(s, "talk", { target: GUARD });
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    expect(lockText(s, FIELD)).toBe("Give Wine to the Gate Guard");
  });

  it("is knocked through on defeat, holds a grudge, walks back and bars again", () => {
    let s = beatGuard(lifeWorld({ place: GATE }));
    expect(s.actors[GUARD].place).toBe(FIELD);
    expect(s.actors[GUARD].guarding).toBeUndefined();
    expect(s.log.some((e) => /knocked through/u.test(e.text))).toBe(true);
    const grudge = s.motives.grievances[GUARD].find((g) => g.other === "vale");
    expect(grudge).toMatchObject({ kind: "threat" });
    expect(grudge.weight).toBeGreaterThanOrEqual(1);
    // The way is open while he is away.
    expect(exits(s, GATE, "vale")).toContain(FIELD);
    expect(sealedReason(s, FIELD)).toBe(null);
    // After the peace he walks home, off-stage, and bars the way again.
    s = act(s, "move", { target: YARD });
    for (let i = 0; i < 8 && s.actors[GUARD].place !== GATE; i++) s = wait(s);
    expect(s.actors[GUARD].place).toBe(GATE);
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    s = act(s, "move", { target: GATE });
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    expect(lockText(s, FIELD)).toBe("Give Wine to the Gate Guard");
  });

  it("keeps the gate locked while he holds the writ at his post", () => {
    const s = lifeWorld({ place: GATE });
    s.items[WRIT].holder = GUARD;
    settleGate(s);
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    s.actors[GUARD].place = YARD;
    expect(exits(s, GATE, "vale")).toContain(FIELD);
  });
});

describe("players at an open gate", () => {
  it("offers Move without a guard action in a shared world", () => {
    const s = lifeWorld({ place: GATE });
    s.actors[GUARD].place = YARD;
    const seats = { claimed: ["vale", "mara"], present: ["vale", "mara"] };
    let world = dispatchShared({ op: "create", seed: 7, save: encodeSave(s) }).world;
    world = dispatchShared({ op: "join", world, actor: "mara", ...seats }).world;
    world.actors.mara.place = GATE;
    for (const actor of seats.present) {
      const view = dispatchShared({ op: "view", world, actor, ...seats });
      expect(view.actions.some((a) => a.guards)).toBe(false);
      expect(view.exits).toContain(FIELD);
      expect(cardActions({ ...world, playerActorId: actor }, [actor, FIELD]).actions[0]).toMatchObject({ kind: "move", target: FIELD });
    }
  });
});

const waysOut = (s) =>
  [
    ...new Set([
      ...exits(s, FIELD, "vale"),
      ...sealedWays(s, "vale").map((r) => r.to),
    ]),
  ].sort();
describe("the Exposed Battlefield", () => {
  it("keeps the road open while the City Gate and Hollow keep their gates", () => {
    let s = lifeWorld({ place: FIELD });
    expect(waysOut(s)).toEqual([ROAD, GATE, HOLLOW]);
    expect(lockText(s, GATE)).toBe("Give Wine to the Gate Guard");
    expect(sealedReason(s, ROAD)).toBe(null);
    // The guard leaves the City Gate; the road stays open.
    s.actors[GUARD].place = YARD;
    s = settleGate(reload(s));
    expect(exits(s, FIELD, "vale").sort()).toEqual([
      ROAD,
      GATE,
    ]);
    expect(lockText(s, HOLLOW)).toMatch(/Hollow.*Shade/);
    expect(exits(s, GATE, "vale")).toContain(FIELD);
    expect(waysOut(s)).toEqual([ROAD, GATE, HOLLOW]);
  });

});
