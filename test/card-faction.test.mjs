import { execFile } from "node:child_process";
import { promisify } from "node:util";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import {
  barGoal,
  barredWay,
  breaches,
  factionMoves,
  factionState,
  factionTable,
  holderOf,
  serves,
  settleFactions,
  standing,
  wantMet,
} from "../v2/card-game/faction.mjs";
import { factionProblems } from "../v2/card-game/faction-schema.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import { packDefinition, hub } from "../v2/card-game/pack-registry.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import {
  canTrade,
  decodeSave,
  encodeSave,
  exits,
  legalActions,
  nameOf,
  placeText,
  sealedWays,
  shutBoxesAt,
  willingToGive,
} from "../v2/card-game/world.mjs";
import { greekErrands } from "./helpers/greek-opening.mjs";
import { act, reload } from "./helpers/play.mjs";

const thebes = "greek-thebes",
  house = "greek-house-of-oedipus",
  quay = "greek-piraeus-quay";
const gate = "greek-gate",
  palace = "greek-palace",
  well = "greek-well",
  sanctuary = "greek-sanctuary";
const guard = "greek-guard",
  creon = "greek-creon",
  ismene = "greek-ismene";
const decree = "greek-decree",
  shovel = "greek-shovel",
  wine = "greek-wine-skin";
const pack = packDefinition("greek-drama");
const wait = (a) => a.kind === "wait" && !a.sleep;
const the = (name) => (/^the /iu.test(name) ? name : `the ${name}`);

const world = (checkpoint = "decree") => structuredClone(greekErrands()[checkpoint]);
function pressed() {
  const s = world();
  s.items[decree].holder = "greek-courtyard";
  return reload(s);
}
function dawn(s, seed) {
  const next = structuredClone(s);
  next.turn = 48;
  next.run = { ...next.run, seed };
  const lines = [];
  const made = settleFactions(next, nameOf, (text, place) => lines.push([text, place]));
  return { next, made, lines };
}
function dawnOf(s, faction, kind, pick = () => true) {
  for (let seed = 0; seed < 64; seed++) {
    const out = dawn(s, seed);
    const move = out.made.find((m) => m.faction === faction);
    if (move?.kind === kind && pick(move)) return { ...out, move };
  }
  throw new Error(`No seed makes ${faction} ${kind}.`);
}

describe("the factions section of a pack", () => {
  it("is validated with the pack", () => {
    expect(Object.keys(pack.factions)).toEqual([thebes, house, quay]);
    expect(factionProblems(pack, hub)).toEqual([]);
    const broken = (patch) =>
      factionProblems(
        { ...pack, factions: { ...pack.factions, [thebes]: { ...pack.factions[thebes], ...patch } } },
        hub,
      );
    expect(broken({ members: ["nobody"] })).toHaveLength(1);
    expect(broken({ members: [creon, ismene] })[0]).toMatch(/shares the member/);
    expect(broken({ holds: [gate, "greek-polynices-hollow"] })[0]).toMatch(
      /holds greek-polynices-hollow, which greek-thebes holds/,
    );
    expect(broken({ claims: [gate] })).toHaveLength(1);
    expect(broken({ forbids: decree })).toHaveLength(1);
    expect(broken({ mood: "stern" })).toHaveLength(1);
    expect(broken({ name: "" })).toHaveLength(1);
    const about = (factions) =>
      packProblems({ ...pack, factions }, hub).filter((problem) => problem.includes("faction"));
    expect(about(pack.factions)).toEqual([]);
    expect(about({ [thebes]: { name: "Thebes" } }).length).toBeGreaterThan(0);
    expect(about([])).toHaveLength(1);
  });

  it("shows on the table what each faction holds, wants and forbids", () => {
    const s = world();
    expect(s.factions).toBeUndefined();
    expect(factionTable(s)).toEqual([
      {
        id: thebes,
        name: pack.factions[thebes].name,
        members: [creon, guard, "greek-elder"],
        holds: [gate, guard, palace],
        bars: null,
        keeps: null,
        want: decree,
        forbids: shovel,
        atEase: true,
      },
      expect.objectContaining({ id: house, holds: ["greek-polynices-hollow", sanctuary], atEase: true }),
      expect.objectContaining({ id: quay, holds: ["greek-quay-host"] }),
    ]);
    expect(holderOf(s, gate)).toBe(thebes);
    expect(holderOf(s, sanctuary)).toBe(house);
    expect(holderOf(s, well)).toBeNull();
    expect(placeText(s, gate)).toContain(
      `${pack.factions[thebes].name} holds the ${pack.places[gate].name}.`,
    );
    expect(placeText(s, "greek-piraeus")).toContain(
      `${pack.factions[quay].name} holds ${pack.avatars["greek-quay-host"].name}.`,
    );
    expect(placeText(s, well)).not.toMatch(/holds/);
  });
});

describe("standing with a faction", () => {
  it("is the trust its members already hold, and is never stored", () => {
    const s = world();
    const saved = encodeSave(s),
      grievances = structuredClone(s.motives.grievances);
    expect(standing(s, thebes, "vale")).toBe(0);
    expect(serves(s, thebes, "vale")).toBe(false);
    s.actors[guard].trust.vale = 2;
    s.actors[creon].trust.vale = 1;
    expect(standing(s, thebes, "vale")).toBe(2);
    expect(serves(s, thebes, "vale")).toBe(true);
    expect(standing(s, house, "vale")).toBe(0);
    expect(standing(s, thebes, creon)).toBe(3);
    s.motives.grievances[creon] = [
      { other: "vale", turn: s.turn, kind: "threat", item: null },
    ];
    expect(standing(s, thebes, "vale")).toBe(0);
    s.motives.grievances[creon][0].repaired = true;
    expect(standing(s, thebes, "vale")).toBe(2);
    s.items[shovel].holder = "vale";
    expect(breaches(s, thebes, "vale")).toBe(true);
    expect(serves(s, thebes, "vale")).toBe(false);
    s.items[shovel].holder = gate;
    s.actors[guard].trust.vale = 0;
    s.actors[creon].trust.vale = 0;
    s.motives.grievances = grievances;
    expect(encodeSave(s)).toBe(saved);
  });
});

describe("the dawn move", () => {
  it("leaves a faction at ease alone", () => {
    const s = world();
    expect(wantMet(s, thebes)).toBe(true);
    expect(factionMoves(s, thebes)).toEqual([]);
    const { next, made } = dawn(s, 7);
    expect(made.filter((m) => m.faction !== quay)).toEqual([]);
    expect(next.factions?.[thebes]).toBeUndefined();
  });

  it("offers a pressed faction its legal moves in a fixed order", () => {
    const s = pressed();
    expect(wantMet(s, thebes)).toBe(false);
    expect(factionMoves(s, thebes)).toEqual([
      { kind: "bar", node: gate },
      { kind: "bar", node: palace },
      { kind: "hoard", item: shovel, keeper: guard },
      { kind: "hoard", item: wine, keeper: guard },
    ]);
  });

  it("counts as goods only what a held node yields", () => {
    const s = pressed();
    s.items["greek-household-token"].holder = "greek-courtyard";
    expect(factionMoves(s, house)).toContainEqual({ kind: "hoard", item: "greek-figs", keeper: ismene });
    s.items["greek-figs"].holder = well;
    expect(factionMoves(s, house).some((m) => m.item === "greek-figs")).toBe(false);
    s.usedUp = s.usedUp.filter((id) => id !== "greek-bread");
    s.items["greek-bread"].holder = "greek-piraeus";
    s.items["greek-wheat"].holder = "greek-baker";
    expect(wantMet(s, quay)).toBe(false);
    expect(factionMoves(s, quay)).toEqual([]);
    s.items["greek-bread"].holder = gate;
    expect(factionMoves(s, thebes).some((m) => m.item === "greek-bread")).toBe(false);
    const withNode = (holds) =>
      factionProblems(
        { ...pack, factions: { ...pack.factions, [quay]: { ...pack.factions[quay], holds } } },
        hub,
      );
    expect(withNode(["greek-quay-host", "cloth", "greek-bread"])).toEqual([]);
    expect(withNode(["greek-quay-host", "pond"])).toHaveLength(1);
  });

  it("makes one seeded move for each faction and replays it", () => {
    const s = pressed();
    const kinds = new Set();
    for (let seed = 0; seed < 24; seed++) {
      const first = dawn(s, seed),
        again = dawn(s, seed);
      expect(again.made).toEqual(first.made);
      expect(JSON.stringify(again.next)).toBe(JSON.stringify(first.next));
      const mine = first.made.filter((m) => m.faction === thebes);
      expect(mine).toHaveLength(1);
      expect(factionMoves(s, thebes)).toContainEqual(
        Object.fromEntries(Object.entries(mine[0]).filter(([key]) => key !== "faction")),
      );
      kinds.add(`${mine[0].kind}:${mine[0].node ?? mine[0].item}`);
    }
    expect(kinds.size).toBeGreaterThan(1);
  });

  it("replays the same dawn from the same plays", () => {
    const run = () => {
      let s = pressed();
      while (s.turn < 48) s = act(s, wait);
      return s;
    };
    const first = run(),
      again = run();
    expect(first.turn).toBe(48);
    expect(first.factions[thebes]).toBeDefined();
    expect(encodeSave(again)).toBe(encodeSave(first));
    const state = first.factions[thebes];
    expect(Boolean(state.bar) !== Boolean(state.hoard)).toBe(true);
    const line = first.log.filter((e) => e.turn === 48).map((e) => e.text).join(" ");
    expect(line).toContain(pack.factions[thebes].name);
    expect(line).toContain(
      state.bar ? pack.places[state.bar].name : pack.items[state.hoard].name,
    );
    expect(reload(first).factions).toEqual(first.factions);
  });

  it("lifts a bar at the next dawn and never bars one place two days running", () => {
    const s = pressed();
    const { next } = dawnOf(s, thebes, "bar", (m) => m.node === palace);
    expect(next.factions[thebes].bar).toBe(palace);
    expect(factionMoves(next, thebes)).not.toContainEqual({ kind: "bar", node: palace });
    next.items[decree].holder = creon;
    const eased = dawn(next, 3);
    expect(eased.next.factions[thebes].bar).toBeNull();
    expect(eased.lines.map(([text]) => text)).toContain(
      `${pack.factions[thebes].name} opens the ${pack.places[palace].name}.`,
    );
  });

  it("claims a contested node where its members stand alone", () => {
    const s = pressed();
    expect(factionMoves(s, thebes).some((m) => m.kind === "claim")).toBe(false);
    s.actors[creon].place = sanctuary;
    expect(s.actors[ismene].place).toBe(sanctuary);
    expect(factionMoves(s, thebes).some((m) => m.kind === "claim")).toBe(false);
    s.actors[ismene].place = "greek-courtyard";
    expect(factionMoves(s, thebes)).toContainEqual({ kind: "claim", node: sanctuary, from: house });
    const { next, lines } = dawnOf(s, thebes, "claim");
    expect(holderOf(next, sanctuary)).toBe(thebes);
    expect(factionState(next, house).holds).toEqual(["greek-polynices-hollow"]);
    expect(lines.map(([text]) => text)).toContain(
      `${pack.factions[thebes].name} claims ${the(pack.places[sanctuary].name)} from the House of Oedipus.`,
    );
    expect(placeText(next, sanctuary)).toContain(`${pack.factions[thebes].name} holds`);
    const claimed = pressed();
    claimed.factions = next.factions;
    const loaded = reload(claimed);
    expect(loaded.factions).toEqual({
      [thebes]: { holds: [gate, guard, palace, sanctuary], bar: null, hoard: null },
      [house]: { holds: ["greek-polynices-hollow"], bar: null, hoard: null },
    });
    expect(holderOf(loaded, sanctuary)).toBe(thebes);
    loaded.items["greek-household-token"].holder = "greek-courtyard";
    loaded.actors[ismene].place = sanctuary;
    loaded.actors[creon].place = palace;
    expect(factionMoves(loaded, house)).toContainEqual({ kind: "claim", node: sanctuary, from: thebes });
  });
});

describe("a barred place", () => {
  function barred() {
    const s = pressed();
    s.actors.vale.place = well;
    s.factions = { [thebes]: { holds: [gate, guard, palace], bar: palace, hoard: null } };
    return reload(s);
  }

  it("shuts its roads and shows the lock as the faction's want", () => {
    const s = barred();
    expect(exits(s, well, "vale")).not.toContain(palace);
    expect(legalActions(s, "vale").some((a) => a.kind === "move" && a.target === palace)).toBe(false);
    expect(barredWay(s, well, palace, "vale")).toBe(thebes);
    expect(barredWay(s, palace, well, "vale")).toBeNull();
    expect(exits(s, well, "vale")).toContain("greek-courtyard");
    expect(placeText(s, palace)).toContain(
      `${pack.factions[thebes].name} bars the ${pack.places[palace].name}.`,
    );
    expect(factionTable(s)[0]).toMatchObject({ bars: palace, atEase: false });
    expect(shutBoxesAt(s, well, "vale")).toContainEqual({
      id: palace,
      kind: "way",
      at: well,
      open: false,
      want: { kind: "item", target: decree },
      goals: [{ kind: "item", target: decree }],
    });
    expect(sealedWays(s, "vale")).toContainEqual({
      from: well,
      to: palace,
      sealed: {},
      barredBy: thebes,
    });
  });

  it("serves a traveller with standing, a member, and whoever brings the want", () => {
    const s = barred();
    expect(barredWay(s, well, palace, creon)).toBeNull();
    expect(barredWay(s, well, palace, "greek-elder")).toBeNull();
    expect(barredWay(s, well, palace, "greek-shipmaster")).toBe(thebes);
    expect(barredWay(s, well, palace, "greek-baker")).toBeNull();
    s.actors[guard].trust.vale = 1;
    expect(exits(s, well, "vale")).toContain(palace);
    expect(shutBoxesAt(s, well, "vale").some((box) => box.id === palace)).toBe(false);
    const inside = act(s, { kind: "move", target: palace });
    expect(inside.actors.vale.place).toBe(palace);
    s.items[shovel].holder = "vale";
    expect(exits(s, well, "vale")).not.toContain(palace);
    expect(barGoal(s, well, palace, "vale")).toEqual({
      kind: "place",
      target: well,
      step: { verb: "lay", items: [shovel] },
    });
    s.items[shovel].holder = gate;
    s.actors[guard].trust.vale = 0;
    expect(exits(s, well, "vale")).not.toContain(palace);
    s.items[decree].holder = "vale";
    expect(exits(s, well, "vale")).toContain(palace);
  });

  it("agrees with the Theban gate instead of standing in for it", () => {
    const shut = world("decree"),
      open = world("opened");
    expect(factionMoves(shut, thebes)).toEqual([]);
    expect(exits(shut, gate, "vale")).not.toContain("greek-battlefield");
    expect(shutBoxesAt(shut, gate, "vale")[0].want).toEqual({
      kind: "item",
      target: "greek-creon-writ",
      step: { verb: "give", to: guard },
    });
    expect(open.items[decree].holder).toBe(creon);
    expect(wantMet(open, thebes)).toBe(true);
    expect(exits(open, gate, "vale")).toContain("greek-battlefield");
    shut.actors[guard].trust.vale = 3;
    shut.actors[creon].trust.vale = 3;
    expect(exits(shut, gate, "vale")).not.toContain("greek-battlefield");
    const s = pressed();
    s.factions = { [thebes]: { holds: [gate, guard, palace], bar: gate, hoard: null } };
    const loaded = reload(s);
    expect(barredWay(loaded, "greek-courtyard", gate, "vale")).toBe(thebes);
    expect(barredWay(loaded, gate, "greek-battlefield", "vale")).toBeNull();
  });
});

describe("a hoarded good", () => {
  function hoarded() {
    const s = pressed();
    s.items[shovel].holder = guard;
    s.factions = { [thebes]: { holds: [gate, guard, palace], bar: null, hoard: shovel } };
    return reload(s);
  }

  it("is custody: the keeper holds it and the table says so", () => {
    const { next, lines } = dawnOf(pressed(), thebes, "hoard", (m) => m.item === shovel);
    const text = `${pack.avatars[guard].name} keeps the ${pack.items[shovel].name} for ${pack.factions[thebes].name}.`;
    expect(lines).toEqual([[text, gate]]);
    expect(next.items[shovel].history.at(-1)).toBe(`Turn 48: ${text}`);
    const s = hoarded();
    expect(next.items[shovel].holder).toBe(guard);
    expect(next.factions).toEqual(s.factions);
    expect(factionTable(s)[0].keeps).toBe(shovel);
    expect(placeText(s, gate)).toContain(
      `${pack.factions[thebes].name} keeps the ${pack.items[shovel].name}.`,
    );
    expect(factionMoves(s, thebes).some((m) => m.kind === "hoard")).toBe(false);
  });

  it("is handed to a traveller with standing and kept from the rest", () => {
    const s = hoarded();
    expect(willingToGive(s, guard, shovel, "vale")).toBe(false);
    const refused = act(s, { kind: "ask", item: shovel });
    expect(refused.items[shovel].holder).toBe(guard);
    s.actors[creon].trust.vale = 1;
    expect(willingToGive(s, guard, shovel, "vale")).toBe(true);
    const served = act(s, { kind: "ask", item: shovel });
    expect(served.items[shovel].holder).toBe("vale");
    expect(factionTable(served)[0].keeps).toBeNull();
    s.items[wine].holder = guard;
    s.factions[thebes].hoard = wine;
    s.items[shovel].holder = "vale";
    expect(willingToGive(s, guard, wine, "vale")).toBe(false);
  });

  it("is traded for the faction's want and set out again at ease", () => {
    const s = hoarded();
    s.items[decree].holder = "vale";
    expect(canTrade(s, "vale", decree, shovel)).toBe(true);
    const traded = act(s, { kind: "trade", item: decree, receive: shovel });
    expect(traded.items[shovel].holder).toBe("vale");
    expect(traded.items[decree].holder).toBe(guard);
    expect(wantMet(traded, thebes)).toBe(true);
    const kept = hoarded();
    kept.items[decree].holder = creon;
    expect(factionMoves(kept, thebes)).toEqual([{ kind: "release", item: shovel, keeper: guard }]);
    const { next, lines } = dawn(kept, 5);
    expect(next.items[shovel].holder).toBe(gate);
    expect(next.factions[thebes].hoard).toBeNull();
    expect(lines.map(([text]) => text)).toContain(
      `${pack.avatars[guard].name} sets out the ${pack.items[shovel].name} for ${pack.factions[thebes].name}.`,
    );
  });
});

describe("saves", () => {
  const base = "e09e06ff456166638085538e1cb266b6909aec21";
  async function releasedRules() {
    const git = promisify(execFile);
    const prior = (name) =>
      git("git", ["show", `${base}:v2/orchestrator-rust/src/card_shared/${name}`], {
        encoding: "utf8",
        maxBuffer: 64 << 20,
      }).then(({ stdout }) => stdout);
    const [content, source] = await Promise.all([prior("content.json"), prior("engine-v236.js")]);
    const runtime = vm.createContext({ cardContent: JSON.parse(content) });
    vm.runInContext(
      source.replace(
        "globalThis.cardShared = (json) => {",
        "globalThis.local = { createWorld, validateWorld }; globalThis.cardShared = (json) => {",
      ),
      runtime,
    );
    return {
      ...runtime.local,
      shared: (request) => JSON.parse(runtime.cardShared(JSON.stringify(request))),
    };
  }

  it("loads a save written before factions and plays it through a dawn", async () => {
    const prior = await releasedRules();
    for (const opening of [false, true]) {
      const old = prior.createWorld({ opening });
      prior.validateWorld(old);
      expect(old.factions).toBeUndefined();
      const save = JSON.stringify(old);
      let s = decodeSave(save);
      expect(s.factions).toBeUndefined();
      expect(factionTable(s).map((f) => f.holds)).toEqual([
        [gate, guard, palace],
        ["greek-polynices-hollow", sanctuary],
        ["greek-quay-host"],
      ]);
      const imported = dispatchShared({ op: "create", seed: 4141, save });
      expect(imported.ok, imported.error).toBe(true);
      expect(imported.world.factions).toBeUndefined();
      if (opening) continue;
      while (s.turn < 48) s = act(s, wait);
      expect(reload(s).turn).toBe(48);
    }
  });

  it("upgrades a shared world written before factions", async () => {
    const prior = await releasedRules();
    const { ok, world: old } = prior.shared({ op: "create", seed: 4141 });
    expect(ok).toBe(true);
    const upgraded = dispatchShared({ op: "upgrade", world: old, from: "full-card-world/236" });
    expect(upgraded.ok, upgraded.error).toBe(true);
    expect(upgraded.world.factions).toBeUndefined();
    expect(factionTable(upgraded.world)).toHaveLength(3);
  });

  it("refuses faction state the packs do not allow", () => {
    const bad = (factions) => {
      const s = world();
      s.factions = factions;
      return () => decodeSave(JSON.stringify(s));
    };
    const start = { holds: [gate, guard, palace], bar: null, hoard: null };
    expect(bad({ [thebes]: start })).not.toThrow();
    expect(bad({ nobody: start })).toThrow();
    expect(bad({ [thebes]: { ...start, bar: well } })).toThrow();
    expect(bad({ [thebes]: { ...start, bar: guard } })).toThrow();
    expect(bad({ [thebes]: { ...start, holds: [gate, well] } })).toThrow();
    expect(bad({ [thebes]: { ...start, holds: [palace, gate] } })).toThrow();
    expect(bad({ [thebes]: { ...start, hoard: "nothing" } })).toThrow();
    expect(bad({ [thebes]: { ...start, standing: 2 } })).toThrow();
    expect(bad({ [thebes]: { ...start, holds: [gate, guard, palace, sanctuary] } })).toThrow();
  });
});
