// The 2026-11-11 audit fixes, on the real Greek pack in a new world:
// nothing opens the Open Door, and a Hoppy Cat thing does not open the harbor
// lane to Piraeus. (Finishing the Open Door without Marathon is checked in
// card-open-door.test.mjs.)
import { describe, expect, it } from "vitest";
import {
  createWorld,
  decodeSave,
  encodeSave,
  legalActions,
} from "../v2/card-game/world.mjs";
import { visibleExits } from "../v2/card-game/world/geography.mjs";
import { conditionMet } from "../v2/card-game/pack-rules.mjs";
import { bindSoul } from "../v2/card-game/world/astrology.mjs";
import { settleForms } from "../v2/card-game/world/forms.mjs";
import {
  entityActive,
  entityShown,
  packDefinition,
} from "../v2/card-game/pack-registry.mjs";
import { knownRoute, rememberRoutes } from "../v2/card-game/roaming-routes.mjs";
import { clearGreekGates } from "./helpers/greek-gate.mjs";
import { seaRoad, traveler } from "./helpers/open-door.mjs";

const blindOedipus = (t) => {
  t.s.items["greek-household-token"].holder = "greek-colonus-keeper";
  const shade = "greek-story-euripides-phoenician-women-first";
  t.s.actors[shade].fate = { state: "shade", place: "greek-jocasta-rooms", turn: t.s.turn };
  bindSoul(t.s, shade);
  Object.assign(t.s.actors["greek-colonus-keeper"], { level: 30, place: "greek-colonus", primed: { 0: 0 } });
  Object.assign(t.s.actors["greek-ismene"], { level: 30 });
  settleForms(t.s, () => {});
  return t;
};

const marathon = "greek-marathon";
const marathonRoad = "greek-road-athens-marathon";
const blanket = "greek-shelter-blanket";
const progress = "greek-open-door-marathon";
const escorted = "greek-marathon-captive-escorted";
const disposition = "greek-marathon-captive-disposition";

describe("Attica is simply there", () => {
  it("shows Attica, its residents and its things with Polynices unburied", () => {
    const world = createWorld();
    const flags = world.packs["greek-drama"].flags;
    expect(flags["greek-burial-performed"]).toBeFalsy();
    expect(flags["greek-open-door-open"]).toBeUndefined();
    // These three hosts offer their formal services when their item is present.
    for (const id of ["greek-aethra", "greek-adrastus", "greek-theseus"]) {
      expect(entityShown(world, id), id).toBe(true);
      expect(entityActive(world, id), id).toBe(false);
    }
    for (const id of [
      "greek-colonus",
      "greek-eleusis",
      "greek-cithaeron",
      "greek-road-athens-eleusis",
      marathonRoad,
      marathon,
      "greek-marathon-keeper",
      "greek-quay-host",
    ])
      expect(entityActive(world, id), id).toBe(true);
    for (const id of ["greek-burial-petition", "greek-oil-flask", blanket])
      expect(entityActive(world, id), id).toBe(true);
  });

  it("takes the shelter blanket from Piraeus to shelter the children at Marathon", () => {
    let t = seaRoad();
    const pack = () => t.s.packs["greek-drama"];
    expect(pack().scope).toBe("opening");
    expect(t.s.actors.vale.place).toBe("greek-piraeus");
    t.take(blanket).move("athens", marathonRoad, marathon);
    expect(visibleExits(t.s, marathon, "vale")).toEqual([marathonRoad]);

    const old = structuredClone(t.s);
    old.packs["greek-drama"].revision = 46;
    const former = ["greek-eleusis", "greek-colonus", "greek-attic-farm"]
      .flatMap((place) => [[place, marathon], [marathon, place]]);
    old.routeKnowledge.vale = [former[0]];
    t = traveler(decodeSave(JSON.stringify(old)));
    expect(t.s.actors.vale.place).toBe(marathon);
    expect(t.s.items[blanket]).toEqual(old.items[blanket]);
    expect(t.s.routeKnowledge.vale).toEqual([]);

    const ordinaryAid = t.fork().give(blanket, "marathon-keeper");
    expect(ordinaryAid.s.items[blanket].holder).toBe(ordinaryAid.s.actors.vale.place);
    expect(ordinaryAid.s.actors["greek-marathon-keeper"].trust.vale).toBe(1);
    const aidState = ordinaryAid.s.packs["greek-drama"];
    expect(aidState.receipts[`${progress}-blanket`]).toBe(ordinaryAid.s.turn);
    for (const step of ["enter", "daughter", "battle", "captive"])
      expect(aidState.receipts[`${progress}-${step}`]).toBeUndefined();
    expect(aidState.flags[escorted]).toBeUndefined();

    t.talk("marathon-keeper").talk("marathon-keeper");
    expect(pack().flags[`${progress}-entered`]).toBe(true);
    expect(pack().flags[`${progress}-daughter-heard`]).toBeUndefined();
    t.give(blanket, "marathon-keeper");
    expect(t.s.items[blanket].holder).toBe(t.s.actors.vale.place);
    t = traveler(decodeSave(encodeSave(t.s)));
    for (const step of ["daughter", "battle", "captive"]) {
      t.talk("marathon-keeper");
      expect(pack().receipts[`${progress}-${step}`]).toBe(t.s.turn);
    }
    expect(pack().flags[`${progress}-done`]).toBe(true);
    const publicCase = t.fork();
    const publicState = () => publicCase.s.packs["greek-drama"];
    publicCase.talk("marathon-keeper");
    expect(publicState().choices[disposition]).toBeUndefined();
    publicCase.move(marathonRoad).act("wait");
    expect(publicState().flags[escorted]).toBe(true);
    expect(publicState().choices[disposition]).toBeUndefined();
    publicCase.move(marathon).talk("marathon-keeper");
    expect(publicState().choices[disposition]).toBe("public");
    expect(decodeSave(encodeSave(publicCase.s))).toEqual(publicCase.s);

    t.move(marathonRoad).act("wait").move(marathon).talk("marathon-alcmene");
    expect(pack().choices[disposition]).toBe("household");
    expect(decodeSave(encodeSave(t.s))).toEqual(t.s);
    clearGreekGates(t.s);
    t.move(marathonRoad, "athens", "piraeus");
    expect(t.s.actors.vale.place).toBe("greek-piraeus");
  });

  it("does not start the Colonus refuge tale before Tiresias exists", () => {
    const t = seaRoad();
    t.s.actors["greek-colonus-keeper"].place = "greek-colonus";
    t.move("athens", "eleusis", "colonus").talk("colonus-keeper");
    expect(t.s.packs["greek-drama"].receipts["greek-open-door-colonus-enter"]).toBeUndefined();
  });

  it("helps Oedipus’s family find refuge at Colonus", () => {
    let t = blindOedipus(seaRoad());
    const story = "greek-open-door-colonus";
    const receipts = () => t.s.packs["greek-drama"].receipts;
    t.move("athens", "eleusis", "colonus");
    t.talk("colonus-keeper").talk("colonus-keeper");
    expect(receipts()[`${story}-enter`]).toBeDefined();
    expect(receipts()[`${story}-water`]).toBeUndefined();
    t.drop("oil-flask");
    t = traveler(decodeSave(encodeSave(t.s)));
    for (const step of ["water", "daughters", "farewell", "custom"]) {
      t.talk(
        ["water", "daughters"].includes(step)
          ? "colonus-keeper"
          : "colonus-theseus",
      );
      expect(receipts()[`${story}-${step}`]).toBeDefined();
    }
    expect(t.s.items["greek-oil-flask"].holder).toBe("greek-colonus");
    expect(t.s.packs["greek-drama"].flags[`${story}-done`]).toBe(true);
    t.talk("colonus-theseus");
    expect(receipts()["greek-colonus-welcome-at-watch"]).toBe(t.s.turn);
    expect(t.s.actors["greek-colonus-theseus"].trust.vale).toBe(2);
    expect(t.s.items["greek-colonus-public-welcome-cup"]).toBeUndefined();
    expect(decodeSave(encodeSave(t.s))).toEqual(t.s);
  });

  it("lets Theseus take the traveler into his own house after a private welcome", () => {
    const t = blindOedipus(seaRoad());
    const receipts = () => t.s.packs["greek-drama"].receipts;
    t.move("athens", "eleusis", "colonus");
    t.talk("colonus-keeper").drop("oil-flask");
    t.talk("colonus-keeper").talk("colonus-keeper").talk("colonus-theseus");
    t.take("oil-flask").give("oil-flask", "colonus-keeper");
    expect(receipts()["greek-colonus-household-shelter"]).toBeDefined();
    expect(t.s.items["greek-colonus-private-household-seal"]).toBeUndefined();
    t.talk("colonus-theseus");
    expect(receipts()["greek-colonus-welcome-in-house"]).toBe(t.s.turn);
    expect(receipts()["greek-colonus-welcome-at-watch"]).toBeUndefined();
    expect(t.s.actors["greek-colonus-theseus"].trust.vale).toBe(2);
    expect(decodeSave(encodeSave(t.s))).toEqual(t.s);
  });

  it("no pack data reads or writes the burial's old flag", () => {
    const text = JSON.stringify(packDefinition("greek-drama"));
    expect(text).not.toContain("greek-open-door-open");
  });
});

describe("harbor to Piraeus needs the provisions on deck", () => {
  it("is not opened by a Hoppy Cat thing aboard", () => {
    const lane = packDefinition("greek-drama").transports[
      "greek-ship"
    ].lanes.find((l) => l.from === "greek-harbor" && l.to === "greek-piraeus");
    expect(JSON.stringify(lane.opensWith)).not.toContain("hoppycat");
    const world = createWorld();
    world.items["hoppycat-halfway-cup"].holder = "greek-ship";
    world.actors.vale.place = "greek-ship";
    world.transports["greek-ship"].dock = "greek-harbor";
    expect(
      conditionMet(world, {
        kind: "pack_item_present",
        pack: "hoppycat-archive",
        place: "greek-ship",
      }),
    ).toBe(true);
    const courses = legalActions(world, "vale")
      .filter((a) => a.kind === "course")
      .map((a) => a.target);
    expect(courses).not.toContain("greek-piraeus");
    world.items["greek-provisions"].holder = "greek-ship";
    world.usedUp = [];
    expect(
      legalActions(world, "vale")
        .filter((a) => a.kind === "course")
        .map((a) => a.target),
    ).toContain("greek-piraeus");
  });
});
