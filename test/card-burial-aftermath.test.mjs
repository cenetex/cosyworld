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
const buried = funeralJourney().buried;
const flags = (world) => world.packs[pack].flags;
const said = (world) => world.log.slice(-4).map((entry) => entry.text || "").join(" ");
const secret = () => {
  const world = decodeSave(encodeSave(buried));
  delete world.packs[pack].receipts["greek-creon-grants-writ"];
  delete world.packs[pack].flags["greek-writ-carried"];
  delete world.packs[pack].receipts["greek-writ-carried"];
  return world;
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
    if (!result.ok) throw new Error(result.error);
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
  it("lets Creon honour a burial done under his writ, and nobody is taken", () => {
    const life = worldLife.on;
    worldLife.on = false;
    try {
      const w = walker(decodeSave(encodeSave(buried)));
      w.move("greek-gate");
      w.act("talk", { target: "greek-guard" });
      expect(flags(w.world)["greek-burial-seen"]).toBeFalsy();
      w.move("greek-palace");
      w.act("talk", { target: "greek-creon" });
      expect(flags(w.world)["greek-burial-sanctioned"]).toBe(true);
      expect(w.world.actors["greek-creon"].trust.vale).toBeGreaterThanOrEqual(2);
      expect(flags(w.world)["greek-antigone-taken"]).toBeFalsy();
    } finally {
      worldLife.on = life;
    }
  });

  it("sends Antigone to the rock when the guard sees someone come back from a secret burial", () => {
    const life = worldLife.on;
    worldLife.on = false;
    try {
      const w = walker(secret());
      w.move("greek-gate");
      w.act("talk", { target: "greek-guard" });
      expect(flags(w.world)["greek-burial-seen"]).toBe(true);
      w.move("greek-palace");
      w.act("talk", { target: "greek-creon" });
      expect(flags(w.world)["greek-antigone-taken"]).toBe(true);
      expect(flags(w.world)["greek-burial-sanctioned"]).toBeFalsy();
      expect(entityActive(w.world, "greek-antigone")).toBe(false);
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
      expect(flags(w.world)["greek-burial-seen"]).toBeFalsy();
      w.move("greek-well");
      w.act("talk", { target: "greek-elder" });
      expect(flags(w.world)["greek-burial-rumoured"]).toBe(true);
      w.move("greek-palace");
      expect(legalActions(w.world).some((a) => a.kind === "talk" && a.target === "greek-creon" &&
        flags(w.world)["greek-antigone-taken"])).toBe(false);
      expect(flags(w.world)["greek-antigone-taken"]).toBeFalsy();
      expect(entityActive(w.world, "greek-antigone")).toBe(true);
    } finally {
      worldLife.on = life;
    }
  });
});
