import { beforeAll, describe, expect, it } from "vitest";
import { exits, validateWorld } from "../v2/card-game/world.mjs";
import { entityActive } from "../v2/card-game/pack-registry.mjs";
import { THEBES_ARGOS, endWar } from "./helpers/greek-wars.mjs";
import { openGreekGate } from "./helpers/greek-gate.mjs";
import { findPerson } from "./helpers/find-person.mjs";
import { handOver } from "./helpers/greek-objects.mjs";
import {
  burial,
  g,
  holds,
  landRoad,
  satisfied,
  seaRoad,
  traveler,
  whereIs,
} from "./helpers/open-door.mjs";

const valid = (s) => expect(() => validateWorld(s)).not.toThrow();
const urnMade = (s) => !s.usedUp.includes("greek-ash-urn");
const gateOpen = (s) => exits(s, "greek-gate", "vale").includes("greek-battlefield");

let atEleusis;
beforeAll(() => {
  const t = landRoad();
  t.move("gate").drop("shovel");
  t.move("battlefield", "cithaeron", "eleusis");
  atEleusis = t.s;
});
const fromEleusis = () => traveler(structuredClone(atEleusis));
const atPeace = (s) => s.packs["greek-drama"].peace.includes(THEBES_ARGOS);
const BOUGH = "war-thebes-argos-bough";
const peace = (t) => {
  t.s = endWar(t.s, THEBES_ARGOS);
  return t;
};
const urnReady = (t) => {
  t.give("oil-flask", "aethra");
  return peace(t).take(BOUGH).atHome("aethra").give(BOUGH, "aethra");
};

describe("5. three hands, one loaf: the first crossing", () => {
  it("(a) by land: the guard takes the Wine to Myrto, and the gate opens while he is away", () => {
    const t = landRoad();
    expect(gateOpen(t.s)).toBe(true);
    expect(t.hands()).toEqual(["cloth", "greek-oil-flask", "greek-shovel"]);
    expect(whereIs(t.s, "greek-wine-skin")).toBe("greek-guard");
    expect(t.s.actors["greek-guard"].place).not.toBe("greek-gate");
    expect(t.s.usedUp).toContain("greek-bread");
    expect(whereIs(t.s, "greek-wheat")).toBe("greek-baker");
    t.move("battlefield", "cithaeron", "eleusis");
    expect(entityActive(t.s, "greek-aethra")).toBe(true);
    valid(t.s);
  });

  it("(b) by sea: the loaf goes into the provisions and the gate stays shut", () => {
    const t = seaRoad();
    expect(t.s.actors.vale.place).toBe("greek-piraeus");
    expect(t.hands()).toEqual(["greek-oil-flask"]);
    expect(t.s.usedUp).toContain("greek-bread");
    expect(gateOpen(t.s)).toBe(false);
    t.move("athens", "eleusis");
    expect(entityActive(t.s, "greek-aethra")).toBe(true);
    valid(t.s);
  });
});

describe("1. the king and the bough", () => {
  it("(a) Theseus stays shut in the Agora while Thebes and Argos are at war", () => {
    const t = fromEleusis();
    t.give("oil-flask", "aethra").move("road-athens-eleusis", "athens");
    expect(atPeace(t.s)).toBe(false);
    expect(entityActive(t.s, "greek-theseus")).toBe(false);
    valid(t.s);
  });

  it("(b) Jocasta's bough given to Adrastus ends the war and lies on the altar for Aethra", () => {
    const t = fromEleusis();
    t.give("oil-flask", "aethra");
    peace(t);
    expect(atPeace(t.s)).toBe(true);
    expect(satisfied(t.s, "adrastus")).toBe(true);
    expect(whereIs(t.s, g(BOUGH))).toBe("greek-eleusis");
    t.take(BOUGH).atHome("aethra").give(BOUGH, "aethra");
    expect(urnMade(t.s)).toBe(true);
    expect(whereIs(t.s, g(BOUGH))).toBe("greek-jocasta-rooms");
    t.move("road-athens-eleusis", "athens").waitFor("theseus");
    expect(entityActive(t.s, "greek-theseus")).toBe(true);
    valid(t.s);
  });
});

describe("2. two dead, one kit", () => {
  it("(a) buries first: the rites send the kit home and open Aethra and the keeper", () => {
    const t = burial(landRoad());
    expect(t.s.packs["greek-drama"].flags["greek-burial-performed"]).toBe(true);
    expect(t.s.gone).toContain("cloth");
    expect(whereIs(t.s, "greek-oil-flask")).toBe("greek-courtyard");
    expect(t.s.usedUp).toContain("greek-oil-flask");
    expect(entityActive(t.s, "greek-aethra")).toBe(false);
    expect(entityActive(t.s, "greek-colonus-keeper")).toBe(true);
    t.move("battlefield", "cithaeron", "eleusis", "colonus").talk("colonus-keeper");
    expect(satisfied(t.s, "colonus-keeper")).toBe(true);
    valid(t.s);
  });

  it("(b) makes the urn first, then presses replacement Oil for the Hollow", () => {
    const t = urnReady(fromEleusis());
    expect(urnMade(t.s)).toBe(true);
    expect(whereIs(t.s, "greek-oil-flask")).toBe("greek-courtyard");
    expect(t.s.usedUp).toContain("greek-oil-flask");
    expect(whereIs(t.s, g(BOUGH))).toBe("greek-jocasta-rooms");
    t.move("athens").take("agora-olives").move("olive-press").drop("agora-olives");
    expect(t.s.usedUp).not.toContain("greek-oil-flask");
    expect(whereIs(t.s, "greek-oil-flask")).toBe("greek-olive-press");
    t.take("oil-flask");
    t.act("ask", { target: "greek-theseus", item: "greek-olive-branch" });
    openGreekGate(t.s);
    t.move("gate").give("olive-branch", "guard").move("gate").take("shovel");
    t.s = handOver(findPerson(t.s, "greek-guard"), "greek-wine-skin");
    t.give("wine-skin", "guard");
    burial(t);
    expect(t.s.packs["greek-drama"].flags["greek-burial-performed"]).toBe(true);
    expect(whereIs(t.s, "greek-oil-flask")).toBe("greek-courtyard");
    expect(t.s.usedUp).toContain("greek-oil-flask");
    valid(t.s);
  }, 120_000);
});

describe("3. one bough, three hands", () => {
  const withBough = () => {
    const t = seaRoad();
    t.move("athens");
    t.move("eleusis").give("oil-flask", "aethra");
    return peace(t).take(BOUGH);
  };
  it("(a) gate first: giving Jocasta's bough keeps the gate locked and Aethra waiting", () => {
    const t = withBough();
    t.move("piraeus", "harbor", "courtyard", "gate").waitFor("guard").give(BOUGH, "guard");
    expect(gateOpen(t.s)).toBe(false);
    expect(urnMade(t.s)).toBe(false);
    valid(t.s);
  });

  it("(b) urn first: Aethra burns Jocasta's bough; Theseus's bough does not draw the guard away", () => {
    const t = withBough().atHome("aethra").give(BOUGH, "aethra");
    expect(urnMade(t.s)).toBe(true);
    t.move("road-athens-eleusis", "athens").waitFor("theseus");
    t.act("ask", { target: "greek-theseus", item: "greek-olive-branch" });
    t.move("piraeus", "harbor", "courtyard", "gate").waitFor("guard").give("olive-branch", "guard");
    expect(gateOpen(t.s)).toBe(false);
    valid(t.s);
  });
});

describe("4. one urn, two mourners", () => {
  const withUrn = () => {
    return urnReady(fromEleusis()).take("ash-urn");
  };
  it("(a) gives the urn to the Argive Mother: Eleusis settles, Iphis waits", () => {
    const t = withUrn().give("ash-urn", "argive-mother");
    expect(satisfied(t.s, "argive-mother")).toBe(true);
    t.talk("iphis");
    expect(satisfied(t.s, "iphis")).toBe(false);
    valid(t.s);
  });

  it("(b) lays the urn on the Piraeus quay for Iphis: the Mother goes without", () => {
    const t = withUrn();
    t.s.actors["greek-adrastus"].trust["greek-household-witness"] = 1;
    t.move("road-athens-eleusis", "athens", "road-athens-piraeus", "piraeus").drop("ash-urn");
    for (const id of ["greek-iphis", "greek-household-witness"]) {
      t.s.actors[id].place = "greek-piraeus";
      t.s.packs["greek-drama"].met[id] = t.s.turn;
    }
    t.waitFor("iphis").talk("iphis");
    expect(satisfied(t.s, "iphis")).toBe(true);
    expect(satisfied(t.s, "argive-mother")).toBe(false);
    for (let i = 0; i < 96 && !satisfied(t.s, "household-witness"); i++) t.act("wait");
    expect(satisfied(t.s, "household-witness")).toBe(true);
    valid(t.s);
  });
});
