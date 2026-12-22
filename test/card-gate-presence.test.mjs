import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, exits, holdChoice, legalActions, play } from "../v2/card-game/world.mjs";
import { seatActors } from "../v2/card-game/human-cast.mjs";
import { life, homeOf } from "../v2/card-game/resident-home.mjs";
import { movesTo, routeBetween, toward } from "../v2/card-game/world/routing.mjs";
import { visibleExits } from "../v2/card-game/world/geography.mjs";
import { gateGuardIds } from "../v2/card-game/gate-presence.mjs";
import { guardShields, settleGuardShields, shieldlessGuardId } from "../v2/card-game/guard-shields.mjs";
import { guardOf, settleGuards } from "../v2/card-game/resident-guard.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { tableHolder } from "../v2/card-game/mystery-view.mjs";
import { watchDelivery } from "../v2/card-game/world/watch.mjs";
import { packDefinition, packPlaces } from "../v2/card-game/pack-registry.mjs";
import { availableCards, cardActions, cardPlay, gateBoxLabel } from "../v2/card-game/cards.mjs";
import { act, lifeFor } from "./helpers/play.mjs";
import { argosPaintingWorld } from "./helpers/b-painted.mjs";

const ROYAL = "greek-guard", WRIT = "greek-creon-writ", GATE = "greek-gate";
const FIELD = "greek-battlefield", COURTYARD = "greek-courtyard", CREON = "greek-creon", WINE = "greek-wine-skin";
const wait = (s) => act(s, (a) => a.kind === "wait" && !a.sleep && !a.guards);
function fixture(place = GATE) {
  const s = place === "greek-mycenae-palace"
    ? argosPaintingWorld(place, "sophocles", false)
    : createWorld({ seed: 13, packScopes: { "greek-drama": "full" } });
  s.packs["greek-drama"].met["greek-adrastus"] = 0;
  s.items["greek-household-token"].holder = "greek-colonus-keeper";
  for (const f of guardShields()) s.items[f.shield].holder = f.guard;
  settleGuardShields(s);
  for (const id of gateGuardIds()) {
    s.actors[id].place = "greek-courtyard";
    delete s.actors[id].guarding;
    s.packs["greek-drama"].met[id] = 0;
  }
  s.actors.vale.place = place;
  delete s.mythic;
  return s;
}

describe("physical gate presence", () => {
  it("plans a trusted passage from the far side, then talks before crossing", () => {
    lifeFor(false);
    let s = fixture(FIELD);
    s.actors[ROYAL].place = GATE;
    s.actors[CREON].trust.vale = 1;
    expect(routeBetween(s, FIELD, COURTYARD, "vale")).toEqual([FIELD, GATE, COURTYARD]);
    expect(movesTo(s, "vale", COURTYARD)).toBe(2);
    expect(s.gateOpen).toBeUndefined();
    const advance = () => toward(s, "vale", COURTYARD, legalActions);
    s = act(s, { key: advance().key });
    expect(advance()).toMatchObject({ kind: "talk", target: ROYAL });
    expect(exits(s, GATE, "vale")).not.toContain(COURTYARD);
    expect(s.gateOpen).toBeUndefined();
    s = act(s, { key: advance().key });
    expect(advance()).toMatchObject({ kind: "move", target: COURTYARD });
  });

  it("plans around an occupied gate from its far side without moving the traveler", () => {
    const from = "greek-eleusis", via = "greek-road-athens-eleusis", to = "greek-athens";
    const s = fixture(from);
    expect(routeBetween(s, from, to, "vale")).toEqual([from, via, to]);
    s.actors["greek-theban-guard"].place = via;
    const path = routeBetween(s, from, to, "vale");
    expect(path).not.toContain(via);
    expect(path.at(-1)).toBe(to);
    expect(movesTo(s, "vale", to)).toBe(path.length - 1);
    expect(toward(s, "vale", to, legalActions)).toMatchObject({ kind: "move", target: path[1] });
    expect(s.actors.vale.place).toBe(from);
    expect(s.actors.vale.cameFrom).toBeUndefined();
  });

  it("can approach a guarded gate but cannot plan a walk through it to the Assembly", () => {
    const from = "greek-city-road-fork", gate = "greek-north-gate";
    const s = fixture(from);
    s.actors["greek-theban-guard"].place = gate;
    expect(routeBetween(s, from, gate, "vale")).toEqual([from, gate]);
    expect(routeBetween(s, from, "greek-assembly", "vale")).toBeUndefined();
    s.actors["greek-theban-guard"].place = COURTYARD;
    expect(routeBetween(s, from, "greek-assembly", "vale")).toEqual([from, gate, "greek-road-assembly-stair", "greek-assembly"]);
  });

  it.each(life.guardable)("locks $from in either direction for every guard role", ({ from, to }) => {
    lifeFor(false);
    for (const id of gateGuardIds()) {
      const s = fixture(from);
      if (id === shieldlessGuardId) {
        const { shield } = guardShields().find((f) => f.guard === ROYAL);
        s.items[shield].holder = "greek-harbor";
      }
      expect(exits(s, from, "vale")).toContain(to);
      for (const turn of [0, 24]) {
        s.turn = turn;
        const open = backdrop(from, s);
        s.actors[id].place = from;
        expect(guardOf(s, from, to)).toBe(id);
        expect(guardOf(s, to, from)).toBeNull();
        expect(visibleExits(s, from, "vale")).not.toContain(to);
        expect(visibleExits(s, to, "vale")).toContain(from);
        expect(visibleExits(s, from, id)).toContain(to);
        expect(backdrop(from, s)).not.toBe(open);
        if (!turn) expect(backdrop(from, s)).toBe(`./${packPlaces[from].backdrop}`);
        else expect(backdrop(from, s)).toContain("night.webp");
        s.actors[id].place = "greek-courtyard";
        expect(backdrop(from, s)).toBe(open);
      }
    }
  });

  const step = (s, pick) => {
    const action = legalActions(s).find((a) => Object.entries(pick).every(([k, v]) => a[k] === v));
    expect(action, JSON.stringify(pick)).toBeTruthy();
    const done = play(s, action, s.revision);
    expect(done.ok, done.error).toBe(true);
    return done.state;
  };
  it.each(life.guardable)("lets a traveller reach $from from every side, then only back the way they came", ({ from }) => {
    lifeFor(false);
    const sides = exits(fixture(from), from, "vale");
    expect(sides.length).toBeGreaterThan(0);
    for (const side of sides) {
      let s = fixture(side);
      if (!exits(s, side, "vale").includes(from)) continue;
      s.actors["greek-theban-guard"].place = from;
      s = step(s, { kind: "move", target: from });
      expect(s.actors.vale.cameFrom).toBe(side);
      expect(exits(s, from, "vale").filter((to) => sides.includes(to))).toEqual([side]);
      expect(exits(s, from, "greek-theban-guard")).toEqual(expect.arrayContaining(sides));
    }
  });

  it.each([[FIELD, COURTYARD], [COURTYARD, FIELD]])(
    "labels the blocked destination from %s and lets the traveler return",
    (approach, destination) => {
      lifeFor(false);
      let s = fixture(approach);
      s.actors[ROYAL].place = GATE;
      s = step(s, { kind: "move", target: GATE });
      expect(availableCards(s)).toEqual(expect.arrayContaining([approach, destination]));
      expect(gateBoxLabel(s, destination)).toBe("Defeat the guard");
      expect(tableHolder(s, destination)).toBeNull();
      expect(cardPlay(s, [destination]).action).toBeFalsy();
      expect(gateBoxLabel(s, approach)).toBeNull();
      expect(cardPlay(s, [approach]).action).toMatchObject({ kind: "move", target: approach });
      expect(legalActions(s).some((action) => action.kind === "move" && action.target === destination)).toBe(false);
      s.actors[ROYAL].place = COURTYARD;
      expect(gateBoxLabel(s, destination)).toBeNull();
      expect(cardPlay(s, [destination]).action).toMatchObject({ kind: "move", target: destination });
    },
  );

  it("knocks a beaten guard off the Long Walls in the dark", () => {
    lifeFor(false);
    const walls = "greek-road-athens-piraeus", guard = shieldlessGuardId;
    let s = fixture(walls);
    s.turn = s.revision = 24;
    s.items["greek-royal-shield"].holder = "greek-harbor";
    s.actors[guard].place = walls;
    s.actors.vale.cameFrom = "greek-city-road-fork";
    s = step(s, { kind: "threaten", target: guard });
    s.standoffs.find(c => c.location === walls).resolve[guard] = 1;
    s = step(s, { kind: "attack", target: guard });
    expect(s.actors[guard].place).not.toBe(walls);
    expect(visibleExits(s, walls, "vale")).toContain("greek-piraeus");
    expect(exits(s, walls, "vale")).not.toContain("greek-piraeus");
    s.items.lamp.holder = "vale";
    holdChoice(s, "vale", { item: "lamp", revision: s.revision });
    expect(exits(s, walls, "vale")).toContain("greek-piraeus");
  });

  it("opens every way at the gate when Wine sends the guard off", () => {
    lifeFor(true);
    let s = fixture(FIELD);
    for (const id of gateGuardIds()) s.actors[id].place = homeOf(id, s);
    s.actors[ROYAL].place = GATE;
    s.items[WINE].holder = "vale";
    s = step(s, { kind: "move", target: GATE });
    expect(exits(s, GATE, "vale")).not.toContain("greek-courtyard");
    s = step(s, { kind: "give", item: WINE, target: ROYAL });
    for (let i = 0; i < 12 && s.actors[ROYAL].place === GATE; i++) s = wait(s);
    expect(s.actors[ROYAL].place).not.toBe(GATE);
    expect(exits(s, GATE, "vale")).toEqual(expect.arrayContaining(["greek-courtyard", FIELD]));
  });

  it("knocks a beaten guard onward into the way the winner wanted, with a grudge", () => {
    lifeFor(false);
    let s = fixture(FIELD);
    s.actors[ROYAL].place = GATE;
    s = step(s, { kind: "move", target: GATE });
    s = step(s, { kind: "threaten", target: ROYAL });
    for (let i = 0; i < 24 && s.actors[ROYAL].place === GATE; i++) {
      const strike = legalActions(s).find((a) => a.kind === "attack" && a.target === ROYAL);
      const done = play(s, strike || legalActions(s)[0], s.revision);
      expect(done.ok, done.error).toBe(true);
      s = done.state;
    }
    expect(s.actors[ROYAL].place).toBe("greek-palace");
    expect(s.items["greek-royal-shield"].holder).toBe("greek-palace");
    expect(s.motives.grievances[ROYAL].some((g) => g.other === "vale")).toBe(true);
    expect(exits(s, GATE, "vale")).toContain("greek-courtyard");
  });

  it("stays shut until the last guard leaves, including a sleeping guard", () => {
    const s = fixture(), other = "greek-theban-guard";
    s.actors[ROYAL].place = GATE;
    s.actors[other].place = GATE;
    s.actors[other].sleeping = { since: s.turn, place: GATE, until: s.turn + 24 };
    s.items[WRIT].holder = ROYAL;
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    s.actors[ROYAL].place = "greek-courtyard";
    expect(guardOf(s, GATE, FIELD)).toBe(other);
    s.actors[other].place = "greek-courtyard";
    expect(exits(s, GATE, "vale")).toContain(FIELD);
  });

  it.each(["shade", "grave"])("does not let a guard's %s bar a gate", (state) => {
    const s = fixture();
    s.actors[ROYAL].place = GATE;
    s.actors[ROYAL].fate = { state, place: GATE, turn: s.turn };
    expect(guardOf(s, GATE, FIELD)).toBeNull();
  });

  it("removes the player gate action and marker while retaining combat Brace", () => {
    lifeFor(false);
    let s = fixture();
    s.actors.vale.guarding = FIELD;
    settleGuards(s);
    expect(s.actors.vale.guarding).toBeUndefined();
    expect(legalActions(s).some((a) => a.guards)).toBe(false);
    expect(cardActions(s, ["vale", FIELD]).actions[0].kind).toBe("move");
    s.actors[ROYAL].place = GATE;
    s = act(s, { kind: "threaten", target: ROYAL });
    expect(legalActions(s).some((a) => a.kind === "guard")).toBe(true);
    expect(guardOf(s, GATE, FIELD)).toBe(ROYAL);
  });

  it.each([false, true])("returns the Writ to a moving Creon, then guards Thebes (Wine=%s)", (wine) => {
    lifeFor(true);
    let s = fixture();
    s.actors[ROYAL].place = GATE;
    s.actors[CREON].place = "greek-attic-farm";
    s.items["greek-shovel"].holder = CREON;
    s.items[WRIT].holder = "vale";
    const granted = packDefinition("greek-drama").choices.find((c) => c.id === "greek-creon-grants-writ");
    s.turn = s.revision = 1;
    s.packs["greek-drama"].receipts[granted.id] = 1;
    s.items[WRIT].history = [granted.text];
    settleGuardShields(s);
    if (wine) s.items[WINE].holder = ROYAL;
    s = act(s, { kind: "give", item: WRIT, target: ROYAL });
    let saved = false, left = false, delivered = false, returned = false;
    for (let i = 0; i < 160; i++) {
      left ||= s.actors[ROYAL].place !== GATE;
      delivered ||= s.items[WRIT].holder === CREON;
      if (delivered && s.actors[ROYAL].place === GATE) { returned = true; break; }
      if (left && !delivered && !saved) {
        expect(homeOf(ROYAL, s)).toBe(s.actors[CREON].place);
        s = decodeSave(encodeSave(s));
        saved = true;
      }
      s = wait(s);
    }
    expect({ left, saved, delivered, returned }).toEqual({ left: true, saved: true, delivered: true, returned: true });
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    expect(s.actors[ROYAL].place).toBe(GATE);
    if (!wine) expect(homeOf(ROYAL, s)).toBe(GATE);
  }, 30000);

  it("upgrades a current-main save and preserves Writ custody, history and trust", () => {
    const s = fixture();
    s.packs["greek-drama"].revision = 66;
    s.actors[ROYAL].place = GATE;
    s.actors[ROYAL].want = { kind: "item", target: WRIT, since: 0, refusals: 0 };
    s.actors.vale.guarding = FIELD;
    s.actors[ROYAL].trust.vale = 2;
    s.items[WRIT].holder = ROYAL;
    const history = structuredClone(s.log);
    const next = decodeSave(JSON.stringify(s));
    expect(next.packs["greek-drama"].revision).toBe(packDefinition("greek-drama").revision);
    expect(next.items[WRIT].holder).toBe(ROYAL);
    expect(next.actors[ROYAL].want.target).toBe(WINE);
    expect(watchDelivery(next, ROYAL)?.step).toEqual({ verb: "give", to: CREON });
    expect(next.actors.vale.guarding).toBeUndefined();
    expect(next.actors[ROYAL].trust.vale).toBe(2);
    expect(next.log).toEqual(history);
  });

  it("opens a guarded gate for everyone when the guard talks with someone his king trusts, and closes when they leave", () => {
    lifeFor(false);
    let s = fixture(COURTYARD);
    s.sharedVersion = 1;
    seatActors(s, ["vale", "mara"], ["vale", "mara"]);
    s.actors[ROYAL].place = GATE;
    s.actors.mara.place = GATE;
    s.actors.mara.cameFrom = COURTYARD;
    s = step(s, { kind: "move", target: GATE });
    const closedArt = backdrop(GATE, s);
    expect(closedArt).toContain("city-gate-closed");
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    expect(exits(s, GATE, "mara")).not.toContain(FIELD);
    s = step(s, { kind: "talk", target: ROYAL });
    expect(s.gateOpen).toBeUndefined();
    expect(backdrop(GATE, s)).toBe(closedArt);
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    s.actors[CREON].trust.vale = 1;
    s.turn += 1;
    s.revision += 1;
    expect(backdrop(GATE, s)).toBe(closedArt);
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    s = step(s, { kind: "talk", target: ROYAL });
    expect(s.gateOpen?.[GATE]).toEqual(["vale"]);
    expect(backdrop(GATE, s)).toBe("./assets/greek-drama/city-gate-day.webp");
    expect(backdrop(GATE, { ...s, turn: 24 })).toBe("./assets/greek-drama/city-gate-night.webp");
    expect(gateBoxLabel(s, FIELD)).toBeNull();
    expect(exits(s, GATE, "vale")).toContain(FIELD);
    expect(exits(s, GATE, "mara")).toContain(FIELD);
    s = decodeSave(encodeSave(s));
    expect(s.gateOpen?.[GATE]).toEqual(["vale"]);
    expect(backdrop(GATE, s)).toBe("./assets/greek-drama/city-gate-day.webp");
    s = act(s, { kind: "move", target: FIELD }, "mara");
    expect(s.actors.mara.place).toBe(FIELD);
    expect(s.gateOpen?.[GATE]).toEqual(["vale"]);
    expect(backdrop(GATE, s)).toBe("./assets/greek-drama/city-gate-day.webp");
    s = act(s, { kind: "move", target: FIELD }, "vale");
    expect(s.gateOpen).toBeUndefined();
    expect(backdrop(GATE, s)).toBe(closedArt);
    expect(exits(s, GATE, "ash")).not.toContain(FIELD);
  });

  it("opens for a non-human resident trusted by the king as well", () => {
    lifeFor(true);
    let s = fixture(GATE);
    for (const id of gateGuardIds()) s.actors[id].place = homeOf(id, s);
    s.actors[ROYAL].place = GATE;
    s.actors["greek-baker"].place = GATE;
    s.packs["greek-drama"].met["greek-baker"] = 0;
    s.actors["greek-baker"].lastTalk = -10;
    s.actors["greek-baker"].want = { kind: "person", target: ROYAL, since: 0, refusals: 0 };
    s.actors[CREON].trust["greek-baker"] = 1;
    for (let i = 0; i < 6 && !s.gateOpen?.[GATE]; i++) s = wait(s);
    expect(s.gateOpen?.[GATE]).toContain("greek-baker");
    expect(backdrop(GATE, s)).toBe("./assets/greek-drama/city-gate-day.webp");
    expect(exits(s, GATE, "vale")).toContain(FIELD);
    s.actors["greek-baker"].place = COURTYARD;
    settleGuards(s);
    expect(s.gateOpen).toBeUndefined();
    expect(backdrop(GATE, s)).toBe("./assets/greek-drama/city-gate-closed-day.webp");
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
  });

  it("never guards non-gate places and strips stale guarding or cameFrom on settle and load", () => {
    lifeFor(false);
    const s = fixture("greek-road-sacred-way");
    s.actors["greek-argive-guard"].place = "greek-road-sacred-way";
    s.actors["greek-argive-guard"].guarding = "greek-delphi";
    s.actors.vale.cameFrom = "greek-delphi";
    expect(guardOf(s, "greek-road-sacred-way", "greek-delphi", "vale")).toBeNull();
    expect(exits(s, "greek-road-sacred-way", "vale")).toContain("greek-delphi");

    const loaded = decodeSave(JSON.stringify(s));
    expect(loaded.actors["greek-argive-guard"].guarding).toBeUndefined();
    expect(loaded.actors.vale.cameFrom).toBeUndefined();
    expect(exits(loaded, "greek-road-sacred-way", "vale")).toContain("greek-delphi");
  });

  it("agrees between guardOf and gateHeld in both directions at a gate and avoids false lets-through when turning back", () => {
    lifeFor(false);
    let s = fixture(FIELD);
    s.actors[ROYAL].place = GATE;
    s = step(s, { kind: "move", target: GATE });
    expect(guardOf(s, GATE, COURTYARD, "vale")).toBe(ROYAL);
    expect(guardOf(s, GATE, FIELD, "vale")).toBeNull();
    const returned = step(s, { kind: "move", target: FIELD });
    expect(returned.actors.vale.place).toBe(FIELD);
    expect(returned.actors.vale.cameFrom).toBeUndefined();
    expect(returned.log.at(-1).text).not.toMatch(/lets .* through/u);
  });

  it("does not let two guards talking to each other unlock a gate for strangers", () => {
    lifeFor(false);
    let s = fixture(GATE);
    const other = "greek-theban-guard";
    s.actors[ROYAL].place = GATE;
    s.actors[other].place = GATE;
    s.actors[CREON].trust[other] = 3;
    s.actors["greek-story-euripides-phoenician-women-first"].trust[ROYAL] = 3;
    s.actors[ROYAL].lastTalk = -10;
    s.actors[ROYAL].want = { kind: "person", target: other, since: 0, refusals: 0 };
    s = wait(s);
    expect(s.gateOpen).toBeUndefined();
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
  });

  it("clears cameFrom when a beaten guard is knocked onward out of a gate", () => {
    lifeFor(false);
    let s = fixture(FIELD);
    s.actors[ROYAL].place = GATE;
    s.actors[ROYAL].cameFrom = COURTYARD;
    s = step(s, { kind: "move", target: GATE });
    s = step(s, { kind: "threaten", target: ROYAL });
    for (let i = 0; i < 24 && s.actors[ROYAL].place === GATE; i++) {
      const strike = legalActions(s).find((a) => a.kind === "attack" && a.target === ROYAL);
      const done = play(s, strike || legalActions(s)[0], s.revision);
      expect(done.ok, done.error).toBe(true);
      s = done.state;
    }
    expect(s.actors[ROYAL].place).toBe("greek-palace");
    expect(s.actors[ROYAL].cameFrom).toBeUndefined();
    expect(s.actors[ROYAL].guarding).toBeUndefined();
  });
});
