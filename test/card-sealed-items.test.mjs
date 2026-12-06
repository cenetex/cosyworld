import { describe, expect, it, vi } from "vitest";
import "./helpers/still-cast.mjs";

const PACK = "seal-pack",
  SHOVEL = "seal-shovel",
  TOKEN = "seal-token",
  FIGS = "seal-figs",
  SKIN = "seal-skin",
  BREAD = "seal-bread",
  KEEPER = "seal-keeper",
  gate = "seal-gate",
  sanctuary = "seal-hall",
  yard = "seal-yard";
const at = (item, place) => [{ kind: "item_at", item, place }];

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const real = await importOriginal();
  const item = (name, holder, extra = {}) => ({
    name,
    text: `${name}.`,
    holder,
    persona: `${name}.`,
    art: "assets/seal-pack/i.png",
    ...extra,
  });
  const spot = (name, exits) => ({
    name,
    text: `${name}.`,
    persona: `${name}.`,
    exits,
    backdrop: "assets/seal-pack/p.png",
  });
  const atPlace = (id, place) => [{ kind: "item_at", item: id, place }];
  const sealPack = {
    schemaVersion: 1,
    id: "seal-pack",
    packId: "cosyworld.seal-pack",
    revision: 1,
    name: "Seal Test Pack",
    description: "Invented pack for sealed item rules.",
    entry: "seal-gate",
    places: {
      "seal-gate": spot("Seal Gate", ["seal-hall", "seal-yard"]),
      "seal-hall": spot("Seal Hall", ["seal-gate"]),
      "seal-yard": spot("Seal Yard", ["seal-gate"]),
    },
    avatars: {
      "seal-keeper": {
        name: "Keeper",
        text: "Keeper.",
        place: "seal-yard",
        home: "seal-yard",
        seed: "Keeper.",
        portrait: "assets/seal-pack/a.png",
        tastes: { likes: "quiet", sore: "noise", reason: "Quiet." },
      },
    },
    items: {
      "seal-figs": item("Test Figs", "seal-yard"),
      "seal-skin": item("Test Skin", "seal-yard"),
      "seal-grain": item("Test Grain", "seal-gate", { home: "seal-gate" }),
      "seal-pebble": item("Test Pebble", "seal-gate"),
      "seal-shovel": item("Test Shovel", "seal-gate", { home: "seal-gate", requires: atPlace("seal-figs", "seal-gate"), sealed: {} }),
      "seal-token": item("Test Token", "seal-hall", { requires: atPlace("seal-skin", "seal-hall"), sealed: {} }),
      "seal-bread": item("Test Bread", "seal-yard", { home: "seal-yard", startsUsed: true, locked: { by: "seal-keeper", consumes: ["seal-grain"] }, absentReturn: true }),
    },
    crossings: [
      { id: "station-seal-gate", from: "station", to: "seal-gate", travelers: "any", travel: "through the gate", requires: [] },
      { id: "seal-gate-station", from: "seal-gate", to: "station", travelers: "any", travel: "back to station", requires: [] },
    ],
    choices: [],
    bridge: { id: "shore-seal-pack", description: "Invented." },
  };
  return {
    default: {
      ...real.default,
      packs: [...real.default.packs, sealPack],
    },
  };
});

const { createWorld, legalActions, play } = await import(
  "../v2/card-game/world.mjs"
);
const { boxesAt, boxOpen, boxWant, creditOpened } = await import(
  "../v2/card-game/world/boxes.mjs"
);
const { availableCards, cardPlay, sealedReason } = await import(
  "../v2/card-game/cards.mjs"
);
const { isLockedBox, lockedQuest } = await import(
  "../v2/card-game/locked-box.mjs"
);
const {
  entityActive,
  entityShown,
  packDefinition,
  packThings,
  validatePackDefinition,
} = await import("../v2/card-game/pack-registry.mjs");
const { consume, settleSealedItems } = await import(
  "../v2/card-game/pack-items.mjs"
);
const { usedUp } = await import("../v2/card-game/item-use.mjs");
const { act } = await import("./helpers/play.mjs");

const world = (place = gate) => {
  const s = createWorld({ seed: 7 });
  s.actors.vale.place = place;
  return s;
};
const touches = (s, id) =>
  legalActions(s).filter((a) => a.item === id || a.target === id);
const the = (id) => id;

describe("a sealed item lies shut", () => {
  it("is drawn locked where it lies, with its want, and keeps its record", () => {
    const s = world();
    expect(s.items[SHOVEL].holder).toBe(gate);
    expect(entityActive(s, SHOVEL)).toBe(false);
    expect(entityShown(s, SHOVEL)).toBe(true);
    expect(boxesAt(s, gate, "vale").filter((b) => b.kind === "item")).toEqual([
      {
        id: SHOVEL,
        kind: "item",
        at: gate,
        open: false,
        want: { kind: "place", target: gate, step: { verb: "lay", items: [FIGS] } },
        goals: [{ kind: "place", target: gate, step: { verb: "lay", items: [FIGS] } }],
      },
    ]);
    expect(availableCards(s)).toContain(SHOVEL);
    expect(isLockedBox(s, SHOVEL)).toBe(true);
    expect(lockedQuest(s, SHOVEL, () => true).text).toMatch(/Test Figs/);
    expect(lockedQuest(s, SHOVEL).text).not.toMatch(/Figs/);
    expect(boxOpen(s, { kind: "item", at: gate, id: SHOVEL }, "vale")).toBe(
      false,
    );
    expect(boxWant(s, { kind: "item", at: gate, id: SHOVEL }, "vale")).toEqual({
      kind: "place",
      target: gate,
      step: { verb: "lay", items: [FIGS] },
    });
    expect(boxesAt(world(yard), yard).map((b) => b.id)).not.toContain(SHOVEL);
  });
  it("cannot be taken, held, given or used", () => {
    const s = world();
    expect(touches(s, SHOVEL)).toEqual([]);
    const pick = cardPlay(s, [SHOVEL]);
    expect(pick.action).toBeFalsy();
    expect(pick.hint).toBe(sealedReason(s, SHOVEL));
    const forged = {
      ...legalActions(s).find((a) => a.kind === "take"),
      item: SHOVEL,
      key: `take:vale:${SHOVEL}:`,
    };
    expect(play(s, forged, s.revision).ok).toBe(false);
  });
});

describe("opening", () => {
  it("opens on the play that makes its conditions true, credits it once, and shuts when they lapse", () => {
    let s = world();
    s.items[FIGS].holder = "vale";
    const xp = s.actors.vale.xp;
    s = act(s, { kind: "drop", item: FIGS });
    expect(entityActive(s, SHOVEL)).toBe(true);
    expect(boxesAt(s, gate, "vale").some((b) => b.id === SHOVEL)).toBe(false);
    expect(s.opened[SHOVEL]).toEqual(["vale"]);
    expect(s.actors.vale.xp).toBe(xp);
    s = act(s, { kind: "take", item: SHOVEL });
    expect(s.items[SHOVEL].holder).toBe("vale");
    s = act(s, { kind: "take", item: FIGS });
    expect(entityActive(s, SHOVEL)).toBe(false);
    expect(s.items[SHOVEL].holder).toBe(gate);
    expect(s.opened[SHOVEL]).toEqual(["vale"]);
  });
});

describe("a seal locks again", () => {
  const carried = () => {
    const s = world(sanctuary);
    const before = structuredClone(s);
    s.items[SKIN].holder = sanctuary;
    s.items[TOKEN].holder = "vale";
    expect(entityActive(s, TOKEN)).toBe(true);
    return { s, before };
  };
  it("sends a carried item home, shut, instead of stranding it", () => {
    const { s } = carried();
    s.items[SKIN].holder = gate;
    const lines = [];
    settleSealedItems(s, the, (text, where) => lines.push([text, where]));
    expect(s.items[TOKEN].holder).toBe(packThings[TOKEN].holder);
    expect(usedUp(s, TOKEN)).toBe(false);
    expect(entityActive(s, TOKEN)).toBe(false);
    expect(entityShown(s, TOKEN)).toBe(true);
    expect(lines).toEqual([
      [expect.stringMatching(/sealed again/u), sanctuary],
    ]);
    expect(boxesAt(s, sanctuary, "vale").some((b) => b.id === TOKEN)).toBe(
      true,
    );
    expect(touches(s, TOKEN)).toEqual([]);
    settleSealedItems(s, the, () => lines.push("again"));
    expect(lines).toHaveLength(1);
  });
  it("happens inside a play, and opens again on its facts without paying twice", () => {
    let s = world(sanctuary);
    s.items[SKIN].holder = "vale";
    const xp = s.actors.vale.xp;
    s = act(s, { kind: "drop", item: SKIN });
    expect(s.actors.vale.xp).toBe(xp);
    expect(s.opened[TOKEN]).toEqual(["vale"]);
    s = act(s, { kind: "take", item: TOKEN });
    expect(s.items[TOKEN].holder).toBe("vale");
    s = act(s, { kind: "take", item: SKIN });
    expect(s.items[TOKEN].holder).toBe(sanctuary);
    expect(entityActive(s, TOKEN)).toBe(false);
    expect(s.log.some((entry) => /sealed again/u.test(entry.text))).toBe(true);
    const xpNow = s.actors.vale.xp;
    s = act(s, { kind: "drop", item: SKIN });
    expect(entityActive(s, TOKEN)).toBe(true);
    expect(s.actors.vale.xp).toBe(xpNow);
  });
  it("pays nothing to a second reading of the same opening", () => {
    const { s, before } = carried();
    const first = creditOpened(before, s, "vale").filter(
      (box) => box.box === TOKEN,
    );
    expect(first).toHaveLength(1);
    expect(creditOpened(before, s, "vale")).toEqual([]);
  });
});

describe("made things and consumed items", () => {
  it("lists a made thing exactly as before", () => {
    const s = world(yard);
    const bread = boxesAt(s, yard, "vale").find((b) => b.id === BREAD);
    expect(bread).toMatchObject({ kind: "item", open: false });
    expect(bread.goals).toHaveLength(1);
    expect(s.items[BREAD]).toBeDefined();
  });
  it("brings a consumed sealed item home still shut", () => {
    const s = world();
    s.items[SHOVEL].holder = "vale";
    s.items[FIGS].holder = sanctuary;
    consume(s, SHOVEL);
    expect(usedUp(s, SHOVEL)).toBe(false);
    expect(s.items[SHOVEL].holder).toBe(gate);
    expect(entityShown(s, SHOVEL)).toBe(true);
    expect(entityActive(s, SHOVEL)).toBe(false);
  });
});

describe("schema", () => {
  const attempt = (patch) => {
    const p = structuredClone(packDefinition(PACK));
    patch(p.items[SHOVEL]);
    return validatePackDefinition(p);
  };
  const shut = { requires: at(FIGS, gate) };
  it("takes requires, at a place of the pack", () => {
    expect(() => attempt(() => {})).not.toThrow();
    expect(() =>
      attempt((i) => {
        Object.assign(i, shut, { sealed: {} });
      }),
    ).not.toThrow();
  });
  it("rejects a seal with nothing to open it, an authored reason, or a bad place", () => {
    const bad = (sealed, extra = {}) =>
      expect(() =>
        attempt((i) => Object.assign(i, shut, extra, { sealed })),
      ).toThrow();
    bad({}, { requires: [] });
    bad({ reason: "Shut." });
    bad({ live: true });
    bad({ quest: {} });
    bad({}, { holder: KEEPER });
    bad({}, { home: yard });
  });
});
