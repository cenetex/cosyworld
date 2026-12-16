// Rules 102 and Greek revision 20 (#2284): Dione bakes Bread from the water
// jar and the wheat, and Myrto packs the Charybdis's provisions from bread,
// figs and wine. The guard bars the gate while at his post, then carries
// Creon's Writ back to Creon, or takes Wine down to Myrto
// (Greek revision 57). Eaten or used, a thing goes home: made things locked,
// the rest ready to fetch again.
import { blindLockText, lockText } from "./helpers/lock-text.mjs";
import { describe, expect, it } from "vitest";
import { recalled } from "../v2/card-game/quest-recall.mjs";
import {
  exits,
  legalActions,
  play,
} from "../v2/card-game/world.mjs";
import {
  availableCards,
  cardActions,
  cardPlay,
  sealedReason,
} from "../v2/card-game/cards.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { CONTENT_TURNS, questsOf, setWant } from "../v2/card-game/want.mjs";
import { greekTravelTargets, waitForTrail } from "./helpers/greek-travel.mjs";
import { greekErrands } from "./helpers/greek-opening.mjs";
import { sailTo } from "./helpers/voyage.mjs";
import { courseOptions } from "../v2/card-game/pack-transport.mjs";
import { act as actOn, lifeFor, reload } from "./helpers/play.mjs";

const pack = packDefinition("greek-drama");
const GATE = "greek-gate",
  FIELD = "greek-battlefield",
  GUARD = "greek-guard";
const act = (s, kind, fields = {}) =>
  actOn(
    s,
    (a) =>
      a.kind === kind &&
      !a.guards &&
      (kind !== "wait" || !a.sleep) &&
      Object.entries(fields).every(([k, v]) => a[k] === v),
  );
const walk = (s, ...ids) =>
  ids.reduce(
    (w, id) =>
      greekTravelTargets(w.actors.vale.place, `greek-${id}`).reduce(
        (x, target) => act(waitForTrail(x, target), "move", { target }),
        w,
      ),
    s,
  );
const take = (s, item) => act(s, "take", { item });
const out = (s) => exits(s, GATE, "vale").includes(FIELD);
const locked = (s, id) => s.usedUp.includes(id);
const ids = (s) => Object.keys(s.items).sort();
// Hand a thing to Vale where it lies, as a long errand would have.
const fetched = (s, id) => {
  s = structuredClone(s);
  s.items[id].holder = "vale";
  return reload(s);
};

describe("Dione's bread", () => {
  it("bakes from the returned jar and her own wheat, then sends each home", () => {
    const states = greekErrands();
    let s = states.waterOffer;
    // Locked at her courtyard, the box names who makes it from what.
    expect(locked(s, "greek-bread")).toBe(true);
    expect(availableCards(s)).toContain("greek-bread");
    expect(lockText(s, "greek-bread")).toMatch(/Water/);
    // Dione starts with the wheat; its home is far away at Piraeus.
    expect(s.items["greek-wheat"].holder).toBe("greek-baker");
    expect(pack.items["greek-wheat"].home).toBe("greek-piraeus");
    s = states.water;
    expect(locked(s, "greek-bread")).toBe(false);
    expect(s.items["greek-bread"].holder).toBe("greek-courtyard");
    expect(sealedReason(s, "greek-bread")).toBe(null);
    // The jar is back at the well at once, and the wheat at Piraeus, not
    // with Dione.
    expect(s.items["greek-water-jar"].holder).toBe("greek-well");
    expect(s.items["greek-wheat"].holder).toBe("greek-piraeus");
    expect(ids(s)).toEqual(ids(states.waterOffer));
  });

  it("is eaten by whoever holds it and goes home locked", () => {
    let s = take(
      walk(greekErrands().water, "courtyard"),
      "greek-bread",
    );
    const eat = cardActions(s, ["greek-bread"]).actions[0];
    expect(eat).toMatchObject({ kind: "eat", item: "greek-bread" });
    s = act(s, "eat", { item: "greek-bread", target: null });
    expect(locked(s, "greek-bread")).toBe(true);
    expect(s.items["greek-bread"]).toEqual({
      holder: "greek-courtyard",
      history: [],
    });
    expect(s.log.findLast((e) => e.verb === "eat")).toMatchObject({
      verb: "eat",
      itemId: "greek-bread",
    });
  });
});

describe("the guard and Creon's writ", () => {
  it("opens while the guard delivers Creon's writ, then closes when he returns", () => {
    const states = greekErrands();
    let s = states.decree;
    expect(s.items["greek-creon-writ"].holder).toBe("greek-creon");
    expect(out(s)).toBe(false);
    // The physical gate points to its guard; Talk offers the Wine quest.
    expect(availableCards(s)).toContain(FIELD);
    expect(lockText(s, FIELD)).toBe("Give Wine to the Gate Guard");
    expect(legalActions(s).some((a) => a.kind === "accept" && a.target === FIELD)).toBe(false);
    const talked = act(s, "talk", { target: GUARD });
    expect(legalActions(talked).some((a) => a.kind === "accept")).toBe(false);
    expect(questsOf(talked, "vale")).toEqual([]);
    expect(recalled(talked, "vale")[0]).toMatch(`quest:${GUARD}:greek-wine-skin`);
    // Ismene holds her token; Creon still holds his writ, and he guards on.
    s = states.traded;
    expect(s.items["greek-household-token"].holder).toBe("greek-ismene");
    expect(s.items["greek-creon-writ"].holder).toBe("greek-creon");
    expect(out(s)).toBe(false);
    s = act(walk(states.writ, "gate"), "give", { item: "greek-creon-writ", target: GUARD });
    expect(s.items["greek-creon-writ"].holder).toBe(GUARD);
    expect(out(s)).toBe(false);
    lifeFor(true);
    for (let turn = 0; turn < 24 && s.actors[GUARD].place === GATE; turn++)
      s = act(s, "wait");
    expect(s.actors[GUARD].place).not.toBe(GATE);
    expect(out(s)).toBe(true);
    expect(sealedReason(s, FIELD)).toBe(null);
    s = reload(s);
    for (let turn = 0; turn < 160 &&
      (s.items["greek-creon-writ"].holder !== "greek-creon" || s.actors[GUARD].place !== GATE);
      turn++) s = act(s, "wait");
    expect(s.items["greek-creon-writ"].holder).toBe("greek-creon");
    expect(s.actors[GUARD].place).toBe(GATE);
    expect(out(s)).toBe(false);
    const field = structuredClone(s);
    field.actors.vale.place = FIELD;
    expect(exits(reload(field), FIELD, "vale")).toContain(GATE);
  });

  it("yields the gate to a fight when the bread is gone", () => {
    // Vale eats the bread; the wheat is at Piraeus. Beating the guard at
    // his post is the way out (rules 100), and the road falls to the
    // winner's reach.
    let s = take(
      walk(greekErrands().water, "courtyard"),
      "greek-bread",
    );
    s = walk(act(s, "eat", { item: "greek-bread", target: null }), "gate");
    expect(locked(s, "greek-bread")).toBe(true);
    expect(s.items["greek-wheat"].holder).toBe("greek-piraeus");
    expect(out(s)).toBe(false);
    s = act(s, "threaten", { target: GUARD });
    for (let i = 0; i < 24 && s.actors[GUARD].place === GATE; i++) {
      const strike = legalActions(s).find(
        (a) => a.kind === "attack" && a.target === GUARD,
      );
      const done = play(s, strike || legalActions(s)[0], s.revision);
      expect(done.ok, done.error).toBe(true);
      s = done.state;
    }
    for (let i = 0; i < 6 && s.standoffs.length; i++) s = act(s, "wait");
    expect(s.actors[GUARD].place).not.toBe(GATE);
    expect(out(s)).toBe(true);
    // With the wheat fetched home, the loop starts again.
    s = act(walk(s, "courtyard"), "drop", {
      item: "lamp",
      target: "greek-courtyard",
    });
    s = fetched(fetched(s, "greek-water-jar"), "greek-wheat");
    s = act(s, "give", { item: "greek-water-jar", target: "greek-baker" });
    s = act(s, "give", { item: "greek-wheat", target: "greek-baker" });
    expect(locked(s, "greek-bread")).toBe(false);
  });

  it("joins the regular want system once fed", () => {
    let s = greekErrands().traded;
    for (let i = 0; i <= CONTENT_TURNS && !s.actors[GUARD].want; i++)
      s = act(s, "wait");
    const want = s.actors[GUARD].want;
    expect(want).toBeTruthy();
    expect(want.step?.verb).not.toBe("eat");
  });

  it("bakes a second bread from wheat brought home", () => {
    let s = take(walk(greekErrands().traded, "courtyard"), "greek-bread");
    s = act(s, "eat", { item: "greek-bread", target: null });
    s = fetched(fetched(s, "greek-water-jar"), "greek-wheat");
    s = act(s, "give", { item: "greek-water-jar", target: "greek-baker" });
    expect(locked(s, "greek-bread")).toBe(true);
    s = act(s, "give", { item: "greek-wheat", target: "greek-baker" });
    expect(locked(s, "greek-bread")).toBe(false);
    expect(s.items["greek-bread"].holder).toBe("greek-courtyard");
    expect(s.items["greek-water-jar"].holder).toBe("greek-well");
    expect(s.items["greek-wheat"].holder).toBe("greek-piraeus");
  });
});

describe("eat and drink quests", () => {
  // The Wine lies in the courtyard; Antigone waits at the gate.
  const atGate = () =>
    walk(take(walk(greekErrands().decree, "courtyard"), "greek-wine-skin"), "gate");

  it("reads Drink for a drink and shares only with a willing companion", () => {
    let s = atGate();
    const alone = legalActions(s).find(
      (a) => a.kind === "eat" && a.item === "greek-wine-skin" && !a.target,
    );
    expect(cardActions(s, ["greek-wine-skin"]).actions[0].key).toBe(alone.key);
    const pair = ["greek-wine-skin", "greek-antigone"];
    expect(cardActions(s, pair).actions.map((a) => a.kind)).toEqual(["give"]);
    // A meal is eaten from its own card, never from three.
    expect(cardActions(s, ["vale", ...pair]).actions.map((a) => a.kind)).not.toContain("eat");
    // A stranger declines; nothing is drunk.
    s = act(s, "eat", { item: "greek-wine-skin", target: "greek-antigone" });
    expect(s.items["greek-wine-skin"].holder).toBe("vale");
    expect(s.log.findLast((e) => e.verb === "eat")).toMatchObject({ actorId: "vale", accepted: false });
    // Trusted, she shares it.
    s = structuredClone(s);
    s.actors["greek-antigone"].trust.vale = 1;
    s = act(reload(s), "eat", {
      item: "greek-wine-skin",
      target: "greek-antigone",
    });
    expect(locked(s, "greek-wine-skin")).toBe(Boolean(pack.items["greek-wine-skin"].locked));
  });

  it("meets an eat quest only with the named companion at the named place", () => {
    const quest = (s, step) =>
      setWant(s.actors.vale, {
        kind: "item",
        target: "greek-wine-skin",
        since: s.turn,
        refusals: 0,
        story: true,
        step: { verb: "eat", ...step },
      });
    const met = (s) => !questsOf(s, "vale").some((w) => w.step?.verb === "eat");
    // With Antigone: drinking while she will not share does not meet it.
    let s = structuredClone(atGate());
    s.actors["greek-antigone"].trust.vale = 0;
    quest(s, { with: "greek-antigone" });
    s = reload(s);
    expect(met(act(s, "eat", { item: "greek-wine-skin", target: null }))).toBe(
      false,
    );
    // Trusted, she shares a drink taken from its own card.
    s = structuredClone(atGate());
    s.actors["greek-antigone"].trust.vale = 1;
    quest(s, { with: "greek-antigone" });
    s = reload(s);
    expect(met(act(s, "eat", { item: "greek-wine-skin", target: null }))).toBe(
      true,
    );
    expect(
      met(act(s, "eat", { item: "greek-wine-skin", target: "greek-antigone" })),
    ).toBe(true);
    // At the well: drinking at the gate does not meet it.
    s = structuredClone(atGate());
    quest(s, { at: "greek-well" });
    s = reload(s);
    expect(met(act(s, "eat", { item: "greek-wine-skin", target: null }))).toBe(
      false,
    );
    s = act(walk(s, "well"), "eat", {
      item: "greek-wine-skin",
      target: null,
    });
    expect(met(s)).toBe(true);
    // Absent, a companion is not offered.
    s = walk(atGate(), "courtyard");
    expect(
      legalActions(s).some(
        (a) => a.kind === "eat" && a.target === "greek-antigone",
      ),
    ).toBe(false);
    // The step shape the owner asked for: wine with Pip (the moth) aboard
    // the ship.
    s = structuredClone(atGate());
    quest(s, { with: "moth", at: "greek-ship" });
    expect(questsOf(reload(s), "vale").find((w) => w.step?.verb === "eat").step).toEqual({
      verb: "eat",
      with: "moth",
      at: "greek-ship",
    });
  });
});

describe("the Charybdis's provisions", () => {
  // Bread, figs and wine laid on the quay become the provisions.
  // A world from the fixture has its provisions stowed; lock them again.
  const relock = (s) => {
    s = structuredClone(s);
    s.items["greek-provisions"] = { holder: "greek-harbor", history: [] };
    s.usedUp = [...new Set([...s.usedUp, "greek-provisions"])].sort();
    return reload(s);
  };
  function pack3(s) {
    for (const id of ["greek-bread", "greek-figs", "greek-wine-skin"])
      s = act(fetched(s, id), "drop", { item: id, target: "greek-harbor" });
    return s;
  }
  it("are made at the harbour, sail, stay aboard and go home locked when eaten", () => {
    let s = walk(relock(greekErrands().water), "harbor");
    s.actors["greek-shipmaster"].want = null;
    expect(locked(s, "greek-provisions")).toBe(true);
    expect(lockText(s, "greek-provisions")).toMatch(/Bread/);
    s = pack3(s);
    expect(locked(s, "greek-provisions")).toBe(false);
    expect(s.items["greek-provisions"].holder).toBe("greek-harbor");
    expect(locked(s, "greek-bread")).toBe(true);
    expect(s.items["greek-figs"].holder).toBe("greek-sanctuary");
    expect(locked(s, "greek-wine-skin")).toBe(Boolean(pack.items["greek-wine-skin"].locked));
    // Carried aboard they are not enough; laid on deck they open the voyage
    // out, and sailing uses nothing.
    s = act(take(s, "greek-provisions"), "move", { target: "greek-ship" });
    expect(courseOptions(s, "greek-ship", "vale")).not.toContain(
      "greek-piraeus",
    );
    // Piraeus lies in the hand as a locked card; the context button says why.
    expect(availableCards(s)).toContain("greek-piraeus");
    expect(lockText(s, "greek-piraeus")).toMatch(/Travel Provisions/);
    expect(cardPlay(s, ["greek-piraeus"]).action).toBeFalsy();
    // The hint names nothing the traveler has not discovered.
    expect(cardPlay(s, ["greek-piraeus"]).hint).toBe(
      blindLockText(s, "greek-piraeus"),
    );
    s = act(s, "drop", { item: "greek-provisions", target: "greek-ship" });
    expect(courseOptions(s, "greek-ship", "vale")).toContain("greek-piraeus");
    expect(sealedReason(s, "greek-piraeus")).toBe(null);
    s = sailTo(s, "greek-piraeus");
    s = act(s, "move", { target: "greek-ship" });
    // Docked at Piraeus they still lie on deck; eaten there, they go home
    // locked, and the ship still sails home.
    expect(s.items["greek-provisions"].holder).toBe("greek-ship");
    s = take(s, "greek-provisions");
    s = act(s, "eat", { item: "greek-provisions", target: null });
    expect(locked(s, "greek-provisions")).toBe(true);
    expect(s.items["greek-provisions"].holder).toBe("greek-harbor");
    s = sailTo(s, "greek-harbor");
    expect(s.actors.vale.place).toBe("greek-harbor");
  });
  it("keep the bread for the provisions while the gate opens: land first, then sea", () => {
    // Land: Ismene's token wins Creon's writ, and the writ opens the gate;
    // Dione's first bread waits in the courtyard.
    let s = greekErrands().opened;
    expect(out(s)).toBe(true);
    expect(locked(s, "greek-bread")).toBe(false);
    // Sea: the bread goes into the provisions.
    s = pack3(walk(relock(s), "harbor"));
    expect(locked(s, "greek-provisions")).toBe(false);
    expect(locked(s, "greek-bread")).toBe(true);
    expect(out(s)).toBe(true);
  });

  it("keep the bread for the provisions while the gate opens: sea first, then land", () => {
    let s = pack3(walk(relock(greekErrands().water), "harbor"));
    expect(locked(s, "greek-bread")).toBe(true);
    expect(out(s)).toBe(false);
    // Land: Dione hands over the token, Ismene walks to Creon with it, and
    // his writ opens the gate.
    s = act(walk(s, "courtyard"), "ask", { item: "greek-household-token" });
    s = act(walk(s, "sanctuary"), "give", {
      item: "greek-household-token",
      target: "greek-ismene",
    });
    s = act(s, "accompany", { target: "greek-ismene", destination: "greek-palace" });
    s = act(s, "talk", { target: "greek-creon" });
    s = act(walk(s, "gate"), "give", {
      item: "greek-creon-writ",
      target: GUARD,
    });
    expect(out(s)).toBe(false);
    lifeFor(true);
    for (let turn = 0; turn < 24 && s.actors[GUARD].place === GATE; turn++)
      s = act(s, "wait");
    expect(out(s)).toBe(true);
  });
});
