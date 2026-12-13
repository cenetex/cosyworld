import { describe, expect, it, vi } from "vitest";

vi.mock("../v2/card-game/forest.json", async (importOriginal) => {
  const real = (await importOriginal()).default;
  const { sanctuary, ...station } = real.places.station;
  return { default: { ...real, places: { ...real.places, station } } };
});

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const real = await importOriginal();
  const spot = (name, exits) => ({ name, text: `${name}.`, persona: `${name}.`, exits, backdrop: "assets/bw-pack/place.webp" });
  const item = (name, extra = {}) => ({
    name, text: `${name}.`, holder: "bw-yard", persona: `${name}.`, art: "assets/bw-pack/item.webp", ...extra,
  });
  const bwPack = {
    schemaVersion: 1,
    id: "bw-pack",
    packId: "cosyworld.bw-pack",
    revision: 1,
    name: "Bow Test Pack",
    description: "Invented pack for weapon rules.",
    entry: "bw-yard",
    places: { "bw-yard": spot("Yard", ["bw-field"]), "bw-field": spot("Field", ["bw-yard"]) },
    avatars: {
      "bw-archer": {
        name: "Archer", text: "Archer.", place: "bw-yard", home: "bw-yard", seed: "Archer.",
        portrait: "assets/bw-pack/person.webp", tastes: { likes: "quiet", sore: "noise", reason: "Quiet." },
      },
    },
    items: {
      "bw-spear": item("Spear", { combatProfile: "spear" }),
      "bw-bow": item("Bow"),
      "bw-string": item("String", { scattersAboard: true }),
      "bw-strung": item("Strung Bow", {
        startsUsed: true, combatProfile: "bow", locked: { by: "bw-archer", consumes: ["bw-bow", "bw-string"] },
      }),
    },
    routes: [],
    crossings: [
      { id: "station-bw-yard", from: "station", to: "bw-yard", travelers: "any", travel: "through the test gate", requires: [] },
      { id: "bw-yard-station", from: "bw-yard", to: "station", travelers: "any", travel: "back", requires: [] },
    ],
    choices: [],
    bridge: { id: "shore-bw-pack", description: "Invented." },
  };
  return { ...real, default: { ...real.default, packs: [...real.default.packs, bwPack] } };
});

const { createWorld, legalActions, play, standoffFor, strikeDamage } = await import("../v2/card-game/world.mjs");
const { packThings } = await import("../v2/card-game/pack-registry.mjs");

const act = (s, kind, target) => {
  const action = legalActions(s).find((a) => a.kind === kind && (!target || a.target === target));
  expect(action, `${kind} ${target ?? ""}`).toBeTruthy();
  const result = play(s, action);
  expect(result.ok, result.error).toBe(true);
  return result.state;
};
const armed = (weapon) => {
  const s = createWorld();
  s.actors.moth.place = "station";
  s.actors.keeper.place = "station";
  Object.assign(s.actors.wittgenstein, { place: "pond", want: null, metTurn: 0 });
  s.actors.baudrillard.want = null;
  s.items.lamp.holder = "moth";
  s.items.bell.holder = "keeper";
  s.actors.moth.want = s.actors.keeper.want = null;
  s.actors.moth.metTurn = s.actors.keeper.metTurn = 0;
  s.turn = s.revision = 3;
  if (weapon) {
    s.usedUp = s.usedUp.filter((id) => id !== weapon);
    if (weapon === "bw-strung") s.usedUp = [...s.usedUp, "bw-bow", "bw-string"].sort();
    s.items[weapon].holder = "vale";
    s.actors.vale.heldItem = weapon;
  }
  return act(s, "threaten", "moth");
};
const roll = (s, target) => strikeDamage({ ...s, revision: s.revision + 1 }, "vale", target);
const strike = (s) => s.log.find((e) => e.verb === "attack" && e.actorId === "vale" && e.turn === s.turn);

describe("weapons in a standoff", () => {
  it("a spear adds one, and a brace now softens it", () => {
    let s = armed("bw-spear");
    standoffFor(s, "vale").guarding.moth = true;
    const base = roll(s, "moth");
    expect(legalActions(s).find((a) => a.kind === "attack" && a.target === "moth").label).toBe("Pierce");
    s = act(s, "attack", "moth");
    expect(strike(s)).toMatchObject({ targetId: "moth", weapon: "spear", guarded: true, damage: Math.max(1, base) });
    expect(strike(s).text).not.toContain("passes through");
    expect(strike(s).text).toContain("The brace softens the blow.");
  });

  it("a strung bow passes both a brace and a cover", () => {
    let s = armed("bw-strung");
    const c = standoffFor(s, "vale");
    Object.assign(c.covering, { keeper: "moth" });
    c.guarding.keeper = c.guarding.moth = true;
    const base = roll(s, "moth");
    const shot = legalActions(s).find((a) => a.kind === "attack" && a.target === "moth");
    expect(shot).toMatchObject({ label: "Shoot", text: "Vale looses an arrow at Pip." });
    s = act(s, "attack", "moth");
    expect(strike(s)).toMatchObject({ targetId: "moth", weapon: "bow", guarded: false, damage: base });
    expect(strike(s).coveredId).toBeUndefined();
    expect(standoffFor(s, "vale").resolve.keeper).toBe(4);
  });

  it("an unstrung bow is a plain strike", () => {
    let s = armed("bw-bow");
    const c = standoffFor(s, "vale");
    Object.assign(c.covering, { keeper: "moth" });
    c.guarding.keeper = true;
    expect(legalActions(s).find((a) => a.kind === "attack" && a.target === "moth").label).toBeUndefined();
    s = act(s, "attack", "moth");
    expect(strike(s)).toMatchObject({ targetId: "keeper", coveredId: "moth", guarded: true });
    expect(strike(s).weapon).toBeUndefined();
  });

  it("a defeating arrow lays Death, snaps the string and leaves the plain bow in hand", () => {
    let s = armed("bw-strung");
    standoffFor(s, "vale").resolve.moth = 4;
    s = act(s, "attack", "moth");
    expect(s.usedUp).not.toContain("bw-strung");
    expect(s.actors.moth.doom).toBeUndefined();
    standoffFor(s, "vale").resolve.moth = 1;
    s.actors.vale.heldItem = "bw-strung";
    s = act(s, "attack", "moth");
    expect(strike(s).text).toContain("The arrow finds its mark. Death is owed. The String snaps.");
    expect(s.actors.moth.doom).toMatchObject({ by: "vale", card: "bw-strung" });
    expect(s.actors.moth.curses.death.by).toBe("vale");
    expect(s.actors.moth.place).toBe("station");
    expect(s.usedUp).toEqual(expect.arrayContaining(["bw-strung", "bw-string"]));
    expect(s.items["bw-bow"].holder).toBe("vale");
    expect(s.usedUp).not.toContain("bw-bow");
  });

  it("does not curse one who already owes Death, and keeps the string", () => {
    let s = armed("bw-strung");
    s.actors.moth.doom = { by: "fates", turn: 0, tier: 0 };
    standoffFor(s, "vale").resolve.moth = 1;
    s = act(s, "attack", "moth");
    expect(s.actors.moth.doom.by).toBe("fates");
    expect(strike(s).text).not.toContain("Death is owed");
    expect(s.usedUp).not.toContain("bw-strung");
  });

  it("is a plain strike in a hand it does not name", () => {
    packThings["bw-strung"].wielders = ["bw-archer"];
    try {
      const s = armed("bw-strung");
      expect(legalActions(s).find((a) => a.kind === "attack" && a.target === "moth").label).toBeUndefined();
      expect(strike(act(s, "attack", "moth")).weapon).toBeUndefined();
    } finally {
      delete packThings["bw-strung"].wielders;
    }
  });
});

describe("stringing the bow", () => {
  it("only the maker strings it, in hand", () => {
    const s = createWorld();
    for (const id of ["bw-bow", "bw-string"]) s.items[id].holder = "vale";
    s.actors.vale.place = "bw-yard";
    let next = act(s, "wait");
    expect(next.usedUp).toContain("bw-strung");
    for (const id of ["bw-bow", "bw-string"]) next.items[id].holder = "bw-archer";
    next = act(next, "wait");
    expect(next.items["bw-strung"].holder).toBe("bw-archer");
    expect(next.usedUp).toEqual(expect.arrayContaining(["bw-bow", "bw-string"]));
  });
});
