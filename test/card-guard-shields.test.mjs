import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions } from "../v2/card-game/world.mjs";
import { lockWords } from "../v2/card-game/cards.mjs";
import { entityActive } from "../v2/card-game/pack-registry.mjs";
import { worldLife } from "../v2/card-game/resident-home.mjs";
import { gateGuard } from "../v2/card-game/gate-presence.mjs";
import { rivalData } from "../v2/card-game/world/office.mjs";
import {
  canLiftGuardShield,
  guardAuthority,
  guardReady,
  guardShieldData,
  guardShields,
  settleGuardShields,
  shieldEmbeddedProp,
  unclaimedShields,
} from "../v2/card-game/guard-shields.mjs";
import { shieldlessWant } from "../v2/card-game/want.mjs";
import { fateAvatarFor } from "./fixtures/fate-stacks.mjs";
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
  for (const f of guardShields()) s.items[f.shield].holder = f.guard;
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

  it("locks a faction shield at its sanctuary until a king is crowned, then lets only the shieldless guard raise the crown guard", () => {
    let s = crownedWorld(); const f = shieldOf(royal);
    s.items[writ].holder = "vale";
    s = wait(s);
    expect(entityActive(s, royal)).toBe(false);
    expect(entityActive(s, generic)).toBe(true);
    expect(s.items[f.shield].holder).toBe(f.home);
    expect(canLiftGuardShield(s, "vale", f.shield)).toBe(false);
    expect(canLiftGuardShield(s, generic, f.shield)).toBe(false);
    s.actors.vale.place = f.home;
    expect(legalActions(s, "vale").some((a) => a.kind === "take" && a.item === f.shield)).toBe(false);
    expect(lockWords(s, royal, () => true)).toBe("Give Creon's Writ to Creon");
    s.actors.vale.place = s.actors["greek-creon"].place;
    s = act(s, { kind: "give", item: writ, target: "greek-creon" });
    expect(guardAuthority(s, royal)).toBe("greek-creon");
    expect(s.items[f.shield].holder).toBe(f.home);
    expect(entityActive(s, royal)).toBe(false);
    expect(canLiftGuardShield(s, "vale", f.shield)).toBe(false);
    expect(canLiftGuardShield(s, generic, f.shield)).toBe(true);
    expect(unclaimedShields(s).map((r) => r.shield)).toContain(f.shield);
    expect(shieldlessWant(s, generic)).toMatchObject({ kind: "item", target: f.shield });
    s.actors.vale.place = f.home;
    expect(lockWords(s, royal, () => true)).toBe("Bring Shieldless Guard to Theban Palace Forecourt");
    s.actors[generic].place = f.home;
    s.items["greek-guards-spear"].holder = generic;
    expect(legalActions(s, generic).some((a) => a.kind === "take" && a.item === f.shield)).toBe(true);
    s = wait(s);
    expect(s.items[f.shield].holder).toBe(royal);
    expect(s.items["greek-guards-spear"].holder).toBe(royal);
    expect(entityActive(s, royal)).toBe(true);
    expect(s.actors[royal].place).toBe(f.home);
    expect(entityActive(s, generic)).toBe(false);
    expect(s.actors[generic].place).toBe("greek-eleusis-lower-precinct");
    expect(decodeSave(encodeSave(s)).items[f.shield].holder).toBe(royal);
  });

  it("enforces with your shield or on it: never drops or trades the shield, and one defeat eliminates the guard and returns the shield to its sanctuary", () => {
    let s = crownedWorld(); const f = shieldOf(royal);
    s.actors.vale.place = s.actors[royal].place;
    const guardPlays = legalActions(s, royal);
    expect(guardPlays.some((a) => ["drop", "give", "trade"].includes(a.kind) && a.item === f.shield)).toBe(false);
    const valePlays = legalActions(s, "vale");
    expect(valePlays.some((a) => a.kind === "ask" && a.item === f.shield)).toBe(false);
    expect(valePlays.some((a) => a.kind === "trade" && a.receive === f.shield)).toBe(false);
    s = act(s, { kind: "threaten", target: royal });
    s.standoffs[0].resolve[royal] = 1;
    s = act(s, { kind: "attack", target: royal });
    expect(entityActive(s, royal)).toBe(false);
    expect(s.items[f.shield].holder).toBe(f.home);
    expect(s.items["greek-guards-spear"].holder).toBe("greek-gate");
    expect(gateGuard(s, "greek-gate", "greek-battlefield")).not.toBe(royal);
    expect(entityActive(s, generic)).toBe(true);
    expect(shieldlessWant(s, generic)).toMatchObject({ kind: "item", target: f.shield });
    s.actors.vale.place = f.home;
    s.actors[generic].place = f.home;
    expect(legalActions(s, generic).some((a) => a.kind === "take" && a.item === f.shield)).toBe(true);
    s = wait(s);
    expect(entityActive(s, royal)).toBe(true);
    expect(s.items[f.shield].holder).toBe(royal);
    expect(entityActive(s, generic)).toBe(false);
  });

  it("marches the shieldless guard off-stage to the sanctuary to raise a fallen guard", () => {
    worldLife.on = true;
    let s = crownedWorld(); const f = shieldOf(royal);
    s.actors.vale.place = "pond";
    s.items[f.shield].holder = f.home;
    settleGuardShields(s);
    expect(entityActive(s, royal)).toBe(false);
    expect(entityActive(s, generic)).toBe(true);
    for (let i = 0; i < 40 && !entityActive(s, royal); i++) s = wait(s);
    expect(entityActive(s, royal)).toBe(true);
    expect(s.items[f.shield].holder).toBe(royal);
    expect(entityActive(s, generic)).toBe(false);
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

  it("collapses two missing offices to one roaming generic and seals it after both shields are reclaimed", () => {
    let s = crownedWorld();
    s.items[writ].holder = "vale"; s.items[token].holder = "vale";
    s = wait(s);
    expect([royal, house].map((id) => entityActive(s, id))).toEqual([false, false]);
    expect(Object.keys(s.actors).filter((id) => id === generic && entityActive(s, id))).toHaveLength(1);
    s.actors[generic].place = "greek-courtyard";
    s = decodeSave(encodeSave(s));
    expect(s.actors[generic].place).toBe("greek-courtyard");
    s.items[writ].holder = "greek-creon"; s.items[token].holder = keeper;
    s.items[shieldOf(royal).shield].holder = generic;
    settleGuardShields(s);
    expect(entityActive(s, royal)).toBe(true);
    expect(entityActive(s, generic)).toBe(true);
    s.items[shieldOf(house).shield].holder = generic;
    settleGuardShields(s);
    expect(entityActive(s, house)).toBe(true);
    expect(entityActive(s, generic)).toBe(false);
    expect(s.actors[generic].place).toBe("greek-eleusis-lower-precinct");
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
    const blind = fateAvatarFor("blind");
    s.actors[blind].place = s.actors["greek-creon"].place;
    s.actors[blind].fateStack = [{ fate: "blind", for: "greek-creon", by: "vale", turn: s.turn }];
    s = act(s, (a) => a.kind === "wait" && !a.sleep && !a.guards, "mara");
    expect(s.items[writ].holder).not.toBe("greek-creon");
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
