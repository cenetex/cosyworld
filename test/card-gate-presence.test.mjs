import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, exits, legalActions } from "../v2/card-game/world.mjs";
import { life, homeOf } from "../v2/card-game/resident-home.mjs";
import { gateGuardIds } from "../v2/card-game/gate-presence.mjs";
import { guardOf, settleGuards } from "../v2/card-game/resident-guard.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { packDefinition, packPlaces } from "../v2/card-game/pack-registry.mjs";
import { cardActions } from "../v2/card-game/cards.mjs";
import { act, lifeFor } from "./helpers/play.mjs";
import { argosPaintingWorld } from "./helpers/b-painted.mjs";

const ROYAL = "greek-guard", WRIT = "greek-creon-writ", GATE = "greek-gate";
const FIELD = "greek-battlefield", CREON = "greek-creon", WINE = "greek-wine-skin";
const wait = (s) => act(s, (a) => a.kind === "wait" && !a.sleep && !a.guards);
function fixture(place = GATE) {
  const s = place === "greek-mycenae-palace"
    ? argosPaintingWorld(place, "sophocles", false)
    : createWorld({ seed: 13, packScopes: { "greek-drama": "full" } });
  for (const id of gateGuardIds()) {
    s.actors[id].place = "greek-courtyard";
    delete s.actors[id].guarding;
    s.packs["greek-drama"].met[id] = 0;
  }
  s.actors.vale.place = place;
  return s;
}

describe("physical gate presence", () => {
  it.each(life.guardable)("locks $from in either direction for every guard role", ({ from, to }) => {
    lifeFor(false);
    const s = fixture(from);
    for (const id of gateGuardIds()) {
      expect(exits(s, from, "vale")).toContain(to);
      for (const turn of [0, 24]) {
        s.turn = turn;
        const open = backdrop(from, s);
        s.actors[id].place = from;
        expect(guardOf(s, from, to)).toBe(id);
        expect(guardOf(s, to, from)).toBe(id);
        expect(exits(s, from, "vale")).not.toContain(to);
        expect(exits(s, to, "vale")).not.toContain(from);
        expect(exits(s, from, id)).toContain(to);
        expect(backdrop(from, s)).not.toBe(open);
        if (!turn) expect(backdrop(from, s)).toBe(`./${packPlaces[from].backdrop}`);
        else expect(backdrop(from, s)).toContain("night.webp");
        s.actors[id].place = "greek-courtyard";
        expect(backdrop(from, s)).toBe(open);
      }
    }
  });

  it.each([[GATE, FIELD], ["greek-north-gate", "greek-city-road-fork"], ["greek-seven-gates", "greek-cadmea-street"]])(
    "bars a stranger walking into Thebes at %s and back out", (post, beyond) => {
      for (const [at, to] of [[beyond, post], [post, beyond]]) {
        const s = fixture(at);
        s.actors["greek-theban-guard"].place = post;
        expect(legalActions(s).some((a) => a.kind === "move" && a.target === to)).toBe(false);
        s.actors["greek-theban-guard"].place = "greek-courtyard";
        expect(legalActions(s).some((a) => a.kind === "move" && a.target === to)).toBe(true);
      }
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
    expect(next.actors[ROYAL].want.step).toEqual({ verb: "give", to: CREON });
    expect(next.actors.vale.guarding).toBeUndefined();
    expect(next.actors[ROYAL].trust.vale).toBe(2);
    expect(next.log).toEqual(history);
  });
});
