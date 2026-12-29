import "./helpers/no-dwell.mjs";
import { describe, expect, it } from "vitest";
import { funeralJourney } from "./helpers/greek-funeral.mjs";
import { greekTravelTargets, waitForTrail } from "./helpers/greek-travel.mjs";
import { endStandoff } from "./helpers/standoff.mjs";
import { findPerson } from "./helpers/find-person.mjs";
import { decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { entityActive } from "../v2/card-game/pack-registry.mjs";
import { worldLife } from "../v2/card-game/resident-home.mjs";
const pack = "greek-drama";
const journey = funeralJourney(), buried = journey.buried;
const flags = (world) => world.packs[pack].flags;
const law = (world) => world.burialLaw?.cases?.[0] ?? {};
const said = (world) => world.log.slice(-4).map((entry) => entry.text || "").join(" ");
const unlawful = (world) => {
  delete world.packs[pack].receipts["greek-creon-grants-writ"];
  delete world.packs[pack].flags["greek-writ-carried"];
  delete world.packs[pack].receipts["greek-writ-carried"];
  return world;
};
const secret = () => {
  const w = walker(unlawful(decodeSave(encodeSave(journey.beforeAnoint))));
  for (const item of ["greek-oil-flask", "cloth", "greek-shovel"]) w.act("give", { item, target: "greek-antigone" });
  return w.world;
};
function walker(start) {
  let world = start;
  const act = (kind, fields = {}) => {
    world = endStandoff(world);
    if (world.actors[fields.target] && kind === "talk") world = findPerson(world, fields.target);
    const action = legalActions(world).find((a) => a.kind === kind &&
      Object.entries(fields).every(([key, value]) => a[key] === value));
    if (!action) throw new Error(`Missing ${kind} ${JSON.stringify(fields)} at ${world.actors.vale.place}, turn ${world.turn}`);
    const result = play(world, action);
    if (!result.ok) throw new Error(result.error + (result.check ?? ""));
    world = result.state;
  };
  const move = (place) => {
    for (const target of greekTravelTargets(world.actors.vale.place, place)) {
      world = waitForTrail(world, target);
      act("move", { target });
    }
  };
  return { act, move, get world() { return world; } };
}

describe("the burial's aftermath", () => {
  it("lets the writ's bearer back in after the burial, and nobody is taken", () => {
    const life = worldLife.on;
    worldLife.on = false;
    try {
      const w = walker(decodeSave(encodeSave(buried)));
      w.move("greek-gate");
      w.act("talk", { target: "greek-guard" });
      expect(flags(w.world)["greek-burial-seen"]).toBeFalsy();
      w.move("greek-palace");
      expect(w.world.actors["greek-creon"].trust.vale).toBeGreaterThanOrEqual(1);
      expect(flags(w.world)["greek-antigone-taken"]).toBeFalsy();
      expect(entityActive(w.world, "greek-antigone")).toBe(true);
      w.act("talk", { target: "greek-creon" });
      expect(said(w.world)).toMatch(/under my writ, and the city watched/);
      w.move("greek-sanctuary");
      w.act("talk", { target: "greek-ismene" });
      expect(said(w.world)).toMatch(/kneel to him for our own brother/);
    } finally {
      worldLife.on = life;
    }
  });

  it("has Ismene name both ways out before the burial, once", () => {
    const life = worldLife.on;
    worldLife.on = false;
    try {
      const w = walker(decodeSave(encodeSave(journey.supplied)));
      w.move("greek-sanctuary");
      w.act("talk", { target: "greek-ismene" });
      expect(said(w.world)).toMatch(/two ways out to the field/);
      expect(flags(w.world)["greek-gate-warned"]).toBe(true);
    } finally {
      worldLife.on = life;
    }
  });

  it("names everyone at a burial without the writ, and the guard sees whoever comes back", () => {
    const life = worldLife.on;
    worldLife.on = false;
    try {
      const w = walker(secret());
      expect(law(w.world).by).toEqual(["vale", "greek-antigone"]);
      w.move("greek-gate");
      expect(Object.keys(law(w.world).seen)).toEqual(["vale"]);
      expect(said(w.world)).toMatch(/sees fresh earth on Vale's hands/);
      expect(w.world.knowledge.known["greek-creon"]).toBeDefined();
      w.world.actors["greek-creon"].place = "greek-palace";
      w.move("greek-palace");
      expect(Object.keys(law(w.world).judged)).toEqual(["vale"]);
      expect(said(w.world)).toMatch(/You will not pass my gate again/);
      w.move("greek-gate");
      expect(legalActions(w.world).some((a) => a.kind === "move" && a.target === "greek-battlefield")).toBe(false);
    } finally {
      worldLife.on = life;
    }
  });

  it("sends Antigone to the rock once the king knows she buried him, and Ismene has only rumours", () => {
    const life = worldLife.on;
    worldLife.on = false;
    try {
      const w = walker(secret());
      const antigone = w.world.actors["greek-antigone"];
      Object.assign(antigone, { place: "greek-gate", cameFrom: "greek-battlefield" });
      w.act("wait");
      expect(Object.keys(law(w.world).seen)).toContain("greek-antigone");
      w.world.actors["greek-creon"].place = "greek-palace";
      w.world.actors["greek-antigone"].place = "greek-palace";
      delete w.world.actors["greek-antigone"].cameFrom;
      w.act("wait");
      expect(Object.keys(law(w.world).judged)).toContain("greek-antigone");
      expect(entityActive(w.world, "greek-antigone")).toBe(false);
      const verdict = w.world.log.findLast((e) => /Take Antigone to the rock/.test(e.text));
      expect(verdict.cast).not.toContain("vale");
      const told = Object.keys(w.world.knowledge.known["greek-creon"]).map((id) => w.world.knowledge.facts[id]?.text);
      expect(told).toContain("Creon judged Antigone for the burial and sent Antigone to the rock.");
      w.move("greek-sanctuary");
      w.act("talk", { target: "greek-ismene" });
      expect(said(w.world)).toMatch(/Some say the king sent her north.*nobody will tell me if she is alive/);
    } finally {
      worldLife.on = life;
    }
  });

  it("leaves only a rumour when the secret burial goes unseen", () => {
    const life = worldLife.on;
    worldLife.on = false;
    try {
      const w = walker(secret());
      w.world.items["greek-wine-skin"].holder = "greek-guard";
      w.world.actors["greek-guard"].place = "greek-harbor";
      w.move("greek-gate");
      expect(law(w.world).seen).toBeUndefined();
      w.move("greek-well");
      w.act("talk", { target: "greek-elder" });
      expect(flags(w.world)["greek-burial-rumoured"]).toBe(true);
      w.world.actors["greek-creon"].place = "greek-palace";
      w.move("greek-palace");
      expect(law(w.world).judged).toBeUndefined();
      expect(entityActive(w.world, "greek-antigone")).toBe(true);
    } finally {
      worldLife.on = life;
    }
  });
});
