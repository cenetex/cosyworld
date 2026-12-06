import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, exits } from "../v2/card-game/world.mjs";
import { lockWords } from "../v2/card-game/cards.mjs";
import { entityActive, packPlaces } from "../v2/card-game/pack-registry.mjs";
import { worldLife, hops } from "../v2/card-game/resident-home.mjs";
import { gateGuard } from "../v2/card-game/gate-presence.mjs";
import { rivalData, rivalries } from "../v2/card-game/world/office.mjs";
import { guardAuthority, guardReady, guardShieldData, guardShields, settleGuardShields, shieldEmbeddedProp } from "../v2/card-game/guard-shields.mjs";
import { act } from "./helpers/play.mjs";

const royal = "greek-guard", house = "greek-oedipus-guard", generic = "greek-shieldless-guard";
const writ = "greek-creon-writ", token = "greek-household-token", keeper = "greek-colonus-keeper";
const records = structuredClone(guardShields());
const shieldOf = (id) => records.find((f) => f.guard === id);
const wait = (s) => act(s, { kind: "wait", sleep: undefined });
function crownedWorld() {
  const s = createWorld({ seed: 7, packScopes: { "greek-drama": "full" } });
  s.items[token].holder = keeper;
  s.crossings["pond-greek-harbor"].discovered = true;
  settleGuardShields(s);
  s.packs["greek-drama"].met["greek-creon"] = 0;
  return s;
}
beforeEach(() => {
  worldLife.on = false;
  guardShieldData.override = records.map((f) => f.guard === "greek-argive-guard" ? { ...f, leader: "greek-creon" } : f);
});
afterEach(() => { worldLife.on = true; guardShieldData.override = null; rivalData.override = null; });

describe("physical faction shields", () => {
  it("starts existing crowned rulers without a coronation scatter and preserves enabled guard movement", () => {
    const s = crownedWorld(), f = shieldOf(royal);
    expect(s.guardCrowns).toBeUndefined();
    expect(guardReady(s, generic)).toBe(false);
    s.actors[royal].place = "greek-harbor";
    s.items["greek-wine-skin"].holder = royal;
    const next = decodeSave(encodeSave(s));
    expect(next.actors[royal].place).toBe("greek-harbor");
    expect(next.items[f.shield].holder).toBe(royal);
    expect(next.items["greek-wine-skin"].holder).toBe(royal);
  });

  it("seals a guard without its shield and reclaims only a shield laid at its own home", () => {
    let s = crownedWorld(); const f = shieldOf(royal);
    s.items[f.shield].holder = "vale";
    s = wait(s);
    expect(entityActive(s, royal)).toBe(false);
    expect(entityActive(s, generic)).toBe(true);
    s.actors.vale.place = f.home;
    expect(lockWords(s, royal, () => true)).toBe("Lay Royal Shield in Theban Palace Forecourt");
    s.actors[royal].place = "greek-gate";
    expect(gateGuard(s, "greek-gate", "greek-battlefield")).not.toBe(royal);
    s.actors.vale.place = "greek-courtyard";
    s = act(s, { kind: "drop", item: f.shield });
    expect(s.items[f.shield].holder).toBe("greek-courtyard");
    expect(entityActive(s, royal)).toBe(false);
    s.items[f.shield].holder = "vale";
    s.actors.vale.place = f.home;
    s = act(s, { kind: "drop", item: f.shield });
    expect(s.items[f.shield].holder).toBe(royal);
    expect(entityActive(s, royal)).toBe(true);
    expect(entityActive(s, generic)).toBe(false);
    expect(s.actors[generic].place).toBe("greek-eleusis-lower-precinct");
    expect(decodeSave(encodeSave(s)).items[f.shield].holder).toBe(royal);
  });

  it("deposits a missing ruler's carried shield without repossessing third-party custody", () => {
    let s = crownedWorld(), f = shieldOf(royal);
    s.items[writ].holder = "greek-palace";
    s = wait(s);
    expect(s.items[f.shield].holder).toBe(f.home);
    expect(s.items["greek-guards-spear"].holder).toBe(f.home);
    expect(entityActive(s, royal)).toBe(false);
    s.actors.vale.place = f.home;
    expect(lockWords(s, royal, () => true)).toBe("Give Creon's Writ to Creon");
    s.items[f.shield].holder = "vale";
    s = wait(s);
    expect(s.items[f.shield].holder).toBe("vale");
    expect(decodeSave(encodeSave(s)).items[f.shield].holder).toBe("vale");
  });

  it("collapses two missing offices to one roaming generic and seals it after both shields return", () => {
    let s = crownedWorld();
    s.items[writ].holder = "vale"; s.items[token].holder = "vale";
    s = wait(s);
    expect([royal, house].map((id) => entityActive(s, id))).toEqual([false, false]);
    expect(Object.keys(s.actors).filter((id) => id === generic && entityActive(s, id))).toHaveLength(1);
    s.actors[generic].place = "greek-courtyard";
    s = decodeSave(encodeSave(s));
    expect(s.actors[generic].place).toBe("greek-courtyard");
    s.items[writ].holder = "greek-creon"; s.items[token].holder = keeper;
    settleGuardShields(s);
    expect(entityActive(s, generic)).toBe(false);
    expect(s.actors[generic].place).toBe("greek-eleusis-lower-precinct");
  });

  it("scatters on a legal first crowning before a home-deposited shield can restore the guard", () => {
    let s = crownedWorld(); const f = shieldOf(royal);
    s.items[writ].holder = "vale"; settleGuardShields(s);
    expect(s.items[f.shield].holder).toBe(f.home);
    s.actors.vale.place = s.actors["greek-creon"].place;
    s = act(s, { kind: "give", item: writ, target: "greek-creon" });
    expect(guardAuthority(s, royal)).toBe("greek-creon");
    const landing = s.items[f.shield].holder;
    expect([f.home, royal]).not.toContain(landing);
    expect(packPlaces[landing]).toBeTruthy(); expect(Number.isFinite(hops(f.home, landing))).toBe(true);
    expect(exits(s, f.home, "vale")).toContain(landing);
    expect(exits(s, landing, "vale", f.home)).toContain(f.home);
    expect(s.guardCrowns[f.shield]).toEqual({ ruler: "greek-creon", turn: s.turn });
    expect(entityActive(s, royal)).toBe(false);
    const loaded = decodeSave(encodeSave(s));
    expect(loaded.items[f.shield].holder).toBe(landing);
    expect(wait(loaded).items[f.shield].holder).toBe(landing);
    loaded.items[f.shield].holder = "vale"; loaded.actors.vale.place = f.home;
    const restored = act(loaded, { kind: "drop", item: f.shield });
    expect(entityActive(restored, royal)).toBe(true);
  });

  it("scatters for a replacement claimant even from third-party shield custody, once per coronation", () => {
    const r = rivalries().find((r) => r.guard === royal);
    rivalData.override = [...rivalries().filter((r) => r.guard !== royal), { ...r, rivals: [["vale"], ["greek-creon"]] }];
    let s = crownedWorld(); const f = shieldOf(royal);
    s.items[writ].holder = "vale"; s.items[f.shield].holder = "mara";
    expect(guardAuthority(s, royal)).toBe("vale");
    s.actors.vale.place = s.actors["greek-creon"].place;
    const before = structuredClone(s);
    s = act(s, { kind: "give", item: writ, target: "greek-creon" });
    const landing = s.items[f.shield].holder, history = [...s.items[f.shield].history];
    expect(landing).not.toBe("mara");
    settleGuardShields(s, before, { actor: "vale", exits });
    expect(s.items[f.shield].holder).toBe(landing);
    expect(s.items[f.shield].history).toEqual(history);
    expect(decodeSave(encodeSave(s)).items[f.shield].holder).toBe(landing);
  });

  it("uses the effective non-office leader without requiring co-location", () => {
    const s = crownedWorld(), f = shieldOf("greek-attic-guard");
    s.actors[f.leader].place = "pond";
    expect(guardReady(s, f.guard)).toBe(true);
    s.actors[f.leader].fate = { state: "shade", place: "pond", turn: s.turn };
    settleGuardShields(s);
    expect(guardReady(s, f.guard)).toBe(false);
    expect(s.items[f.shield].holder).toBe(f.home);
  });

  it("recognizes an authored seeded heir even when the heir is the guard", () => {
    const s = createWorld({ seed: 152, packScopes: { "greek-drama": "full" } });
    for (const id of ["greek-creon", "greek-polynices-shade"])
      s.actors[id].fate = { state: "grave", place: s.actors[id].place, turn: 0 };
    s.items[writ].holder = royal;
    expect(guardAuthority(s, royal)).toBe(royal);
  });

  it("preserves a met guard's record and closes its fight when another player removes the ruler", () => {
    let s = crownedWorld();
    s.sharedVersion = 1;
    s.controlledActors = s.presentActors = s.heldActors = ["vale", "mara"];
    s.actors.vale.place = s.actors[royal].place;
    s.actors.mara.place = s.actors["greek-creon"].place;
    s.actors["greek-creon"].trust.mara = 3;
    s = act(s, { kind: "threaten", target: royal });
    const met = s.packs["greek-drama"].met[royal];
    expect(met).toBeTypeOf("number");
    expect(s.standoffs.some((c) => Object.hasOwn(c.resolve, royal))).toBe(true);
    s = act(s, { kind: "ask", target: "greek-creon", item: writ }, "mara");
    expect(s.packs["greek-drama"].met[royal]).toBe(met);
    expect(entityActive(s, royal)).toBe(false);
    expect(s.standoffs.some((c) => Object.hasOwn(c.resolve, royal))).toBe(false);
    expect(decodeSave(encodeSave(s)).packs["greek-drama"].met[royal]).toBe(met);
  });

  it("keeps loose shields on generic art and rejects forged coronation state", () => {
    expect(shieldEmbeddedProp("assets/greek-drama/guard-royal-spear.webp", "greek-royal-shield")).toBe(true);
    expect(shieldEmbeddedProp("assets/greek-drama/guard-shieldless.webp", "greek-royal-shield")).toBe(false);
    const s = crownedWorld(); s.guardCrowns = { "greek-royal-shield": { ruler: "greek-creon", turn: -1 } };
    expect(() => decodeSave(JSON.stringify(s))).toThrow();
  });
});
