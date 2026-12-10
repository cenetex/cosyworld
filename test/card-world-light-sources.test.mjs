import { describe, expect, it } from "vitest";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import { settleLamp } from "../v2/card-game/lamp-state.mjs";
import { lampNeeded, placeLightSource } from "../v2/card-game/world/trail-light.mjs";
import { daylightBackdrop, nightLightDescription, sceneLightPhase, sceneLightTurn } from "../v2/card-game/daylight.mjs";
import { gradeStrength, lightAt, placeLight } from "../v2/card-game/stage-light.mjs";

describe("maintained light at night", () => {
  it("walks the school by its own fixtures while the sky crosses midnight", () => {
    let w = createWorld({ seed: 23 });
    w.turn = w.revision = 32;
    w.actors.vale.place = "ruby-high-courtyard";
    w.crossings["station-ruby-high-courtyard"].discovered = true;
    w.items.lamp.holder = "vale";
    w.actors.vale.heldItem = "lamp";
    settleLamp(w);
    for (const room of ["cafeteria", "homeroom", "library", "homeroom", "science-lab", "greenhouse", "courtyard"]) {
      const place = "ruby-high-" + room;
      const action = legalActions(w).find(a => a.kind === "move" && a.target === place);
      const next = play(w, action);
      expect(next.ok, place).toBe(true);
      w = next.state;
      const source = placeLightSource(w, place);
      expect(nightLightDescription(w, place)).toContain(source.bearing);
      expect(w.items.lamp).toMatchObject({ lit: false, fuelRooms: 3 });
      expect(sceneLightTurn(place, w.turn)).toBe(w.turn);
      expect(placeLight(place).lights.length).toBeGreaterThan(0);
      const brightness = lightAt(0, gradeStrength({ night: true, interior: source.interior })).light;
      if (room === "courtyard") expect(brightness).toBeLessThan(0.7);
      else expect(brightness).toBeGreaterThan(0.9);
    }
  });

  it("shows the actual ship lights only when they illuminate the landing", () => {
    const w = createWorld({ seed: 23 });
    const scylla = w.transports["greek-scylla"];
    w.turn = 36;
    Object.assign(scylla, { phase: "docked", dock: "greek-ajax-landing" });
    expect(nightLightDescription(w, "greek-ajax-landing")).toContain("Scylla");
    Object.assign(scylla, { phase: "sea", dock: null });
    expect(placeLightSource(w, "greek-ajax-landing")).toBeNull();
    expect(lampNeeded(w, "greek-ajax-landing")).toBe(true);
    const ship = w.transports["greek-ship"];
    Object.assign(ship, { phase: "docked", dock: "pond" });
    for (const [turn, lit] of [[120, true], [132, false]]) {
      w.turn = turn;
      expect(Boolean(placeLightSource(w, "willows-landing"))).toBe(lit);
      expect(lampNeeded(w, "willows-landing")).toBe(!lit);
      expect(daylightBackdrop(w, "willows-landing", "").includes("landing-ship-night")).toBe(lit);
    }
  });

  it("keeps portable darkness and the Solar Temple's noon distinct from room lights", () => {
    const w = createWorld();
    w.turn = 36;
    for (const place of ["attic", "pond", "greek-lemnos", "greek-battlefield", "greek-polynices-hollow"]) {
      expect(lampNeeded(w, place), place).toBe(true);
      expect(nightLightDescription(w, place), place).toBe("");
      expect(sceneLightPhase(place, w.turn), place).toBe("night");
    }
    expect(sceneLightTurn("solar-practice-court", w.turn)).toBe(12);
    expect(sceneLightPhase("solar-practice-court", w.turn)).toBe("day");
    expect(nightLightDescription(w, "solar-practice-court")).toContain("full sunlight");
    for (const place of ["forest-cottage", "ratiradio-listening-room", "greek-academy-workshop", "willows-camp"])
      expect(nightLightDescription(w, place), place).toContain(placeLightSource(w, place).bearing);
    expect(nightLightDescription({ turn: 12 }, "ruby-high-library")).toBe("");
  });
});
